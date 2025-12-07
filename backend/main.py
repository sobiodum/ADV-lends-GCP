"""
Research Lens Playground - FastAPI Backend

This is the main entry point for the backend API. It exposes the
/explain-investment endpoint that the React frontend calls.

IMPORTANT: Run from the PROJECT ROOT directory (not from backend/):

    cd C:\\Users\\FlorianKockler\\Documents\\GitHub\\investment-insight-generator
    python -m backend.main

Or with uvicorn directly (always specify port to override defaults):

    cd C:\\Users\\FlorianKockler\\Documents\\GitHub\\investment-insight-generator
    uvicorn backend.main:app --reload --host 0.0.0.0 --port 5174
"""

import logging
from contextlib import asynccontextmanager
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.config import settings, AVAILABLE_LOCAL_MODELS
from backend.llm import CloudLLMClient, LLMClient
from backend.llm.base import LLMError
from backend.llm.local import LocalLLMClient
from backend.llm.openai_client import OpenAIClient
from backend.api.rag_routes import router as rag_router
from backend.rag.orchestrator import RAGOrchestrator

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


# ============================================================================
# Pydantic Models (Request/Response schemas)
# ============================================================================


class ExplanationRequest(BaseModel):
    """Request body for /explain-investment endpoint."""

    description: str = Field(
        ...,
        min_length=1,
        description="The investment description to explain",
        json_schema_extra={
            "example": "European bank ETF focused on large-cap core holdings benefiting from higher rates and capital returns."
        },
    )
    tags: str = Field(
        default="",
        description="Comma-separated tags (sector, region, theme)",
        json_schema_extra={"example": "Banks, Europe, Financials, Core"},
    )
    model_source: Literal["cloud", "local"] = Field(
        default="cloud",
        description="Which LLM to use: 'cloud' (Claude) or 'local' (Ollama)",
    )
    model: Optional[str] = Field(
        default=None,
        description="Specific model to use (e.g., 'llama3.1:8b'). If not provided, uses default.",
    )
    temperature: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=1.0,
        description="Temperature for generation (0-1). Lower = more deterministic.",
    )
    bullet_count: Optional[int] = Field(
        default=None,
        ge=1,
        le=10,
        description="Number of bullet points to generate (default: 3-5)",
    )
    use_custom_prompt: bool = Field(
        default=False,
        description="If true, bypasses investment analyst system prompt and uses raw description as prompt",
    )
    corpus_paths: Optional[list[str]] = Field(
        default=None,
        description="Paths to corpus folders (Stage 2 RAG feature)",
    )


class ExplanationResponse(BaseModel):
    """Response body for /explain-investment endpoint."""

    explanation: str = Field(
        ...,
        description="Generated bullet points explaining the investment",
        json_schema_extra={
            "example": "• European banks benefit from higher interest rates...\n• Large-cap financials offer stability..."
        },
    )
    model: str = Field(
        ...,
        description="The model that generated the response",
    )
    generation_time_ms: int = Field(
        ...,
        description="Time taken to generate the response in milliseconds",
    )
    tokens_used: Optional[int] = Field(
        default=None,
        description="Number of tokens used (if available)",
    )


class ModelInfo(BaseModel):
    """Information about an available model."""

    id: str = Field(..., description="Model identifier")
    name: str = Field(..., description="Human-readable name")
    source: Literal["cloud", "local"] = Field(..., description="Model source")
    size: Optional[str] = Field(default=None, description="Model size")
    recommended: Optional[str] = Field(default=None, description="Recommendation category (general/quality/finance/speed)")


class ModelsResponse(BaseModel):
    """Response for /models endpoint."""

    models: list[ModelInfo] = Field(default_factory=list)


class HealthResponse(BaseModel):
    """Response for health check endpoint."""

    status: str
    cloud_llm_available: bool
    local_llm_available: bool
    local_llm_model: Optional[str] = None
    local_llm_status: Optional[str] = None
    retrieval_available: bool  # For Stage 2


# ============================================================================
# Application Setup
# ============================================================================


# LLM clients (initialised at startup)
cloud_client: Optional[CloudLLMClient] = None
local_client: Optional[LocalLLMClient] = None
openai_client: Optional[OpenAIClient] = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan handler.

    - On startup: Initialise LLM clients, validate configuration
    - On shutdown: Clean up resources
    """
    global cloud_client, local_client, openai_client

    logger.info("Starting Research Lens Playground backend...")

    # Initialise cloud LLM client
    cloud_client = CloudLLMClient()
    if cloud_client.is_available():
        logger.info(f"Cloud LLM ready (model: {cloud_client.model})")
    else:
        logger.warning(
            "Cloud LLM not available - ANTHROPIC_API_KEY not set. "
            "Set it in backend/.env to enable cloud LLM."
        )

    # Initialise OpenAI client
    openai_client = OpenAIClient()
    if openai_client.is_available():
        logger.info(f"OpenAI LLM ready (model: {openai_client.model})")
    else:
        logger.info(
            "OpenAI LLM not available - OPENAI_API_KEY not set. "
            "Set it in backend/.env to enable OpenAI integration."
        )

    # Initialise local LLM client (Ollama)
    local_client = LocalLLMClient()
    if local_client.is_available():
        logger.info(f"Local LLM configured (model: {local_client.model})")
        # Do async health check
        health = await local_client.check_health()
        if health["ollama_running"]:
            if health["model_available"]:
                logger.info(f"Ollama ready with model: {local_client.model}")
            else:
                logger.warning(
                    f"Ollama running but model '{local_client.model}' not found. "
                    f"Available models: {health['available_models']}. "
                    f"Run: ollama pull {local_client.model}"
                )
        else:
            logger.info(
                "Ollama not running. Start it to enable local LLM. "
                "Download from: https://ollama.ai/download"
            )
    else:
        logger.info("Local LLM not configured")

    # Ensure NLTK data is available at startup (triggers download if needed)
    # This is handled by importing the chunking module which runs _ensure_nltk_data()
    try:
        from backend.rag import chunking
        logger.info("NLTK data verified for text chunking")
    except RuntimeError as e:
        logger.error(f"Failed to initialize NLTK data: {e}")
        logger.error("RAG indexing will not work until NLTK data is available")

    # Initialize RAG orchestrator with optional OpenAI and Claude clients
    rag_orchestrator = RAGOrchestrator(
        openai_client=openai_client,
        cloud_client=cloud_client
    )
    app.state.rag = rag_orchestrator
    logger.info("RAG orchestrator initialized")

    # Store clients in app state
    app.state.cloud_llm = cloud_client
    app.state.local_llm = local_client
    app.state.openai_llm = openai_client

    yield  # Application runs here

    # Cleanup on shutdown
    logger.info("Shutting down Research Lens Playground backend...")


app = FastAPI(
    title="Research Lens Playground",
    description="Backend API for generating client-friendly investment explanations using LLMs",
    version="0.1.0",
    lifespan=lifespan,
)

# Configure CORS to allow the React frontend to call the API
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include RAG routes
app.include_router(rag_router, prefix="/api", tags=["rag"])


# ============================================================================
# API Endpoints
# ============================================================================


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """
    Health check endpoint.

    Returns the status of the API and availability of various components.
    """
    # Check local LLM status
    local_available = False
    local_model = None
    local_status = None

    if local_client and local_client.is_available():
        local_model = local_client.model
        health = await local_client.check_health()
        if health.get("ollama_running"):
            if health.get("model_available"):
                local_available = True
                local_status = "ready"
            else:
                local_status = f"model not found - run: ollama pull {local_client.model}"
        else:
            local_status = "ollama not running"

    return HealthResponse(
        status="healthy",
        cloud_llm_available=cloud_client.is_available() if cloud_client else False,
        local_llm_available=local_available,
        local_llm_model=local_model,
        local_llm_status=local_status,
        retrieval_available=True,  # RAG available via /api/rag endpoints
    )


@app.get("/models", response_model=ModelsResponse)
async def list_models():
    """
    List available models for both cloud and local LLMs.
    
    Uses AVAILABLE_LOCAL_MODELS registry as the single source of truth.
    Only returns models that are both registered AND actually available in Ollama.
    """
    models: list[ModelInfo] = []

    # Add cloud models
    if cloud_client and cloud_client.is_available():
        models.append(
            ModelInfo(
                id="claude-3-5-sonnet-20241022",
                name="Claude 3.5 Sonnet",
                source="cloud",
                size=None,
                recommended=None,
            )
        )

    # Add local models using registry
    if local_client and local_client.is_available():
        try:
            # Get all models from Ollama for size information
            ollama_models = await local_client.list_models()
            ollama_models_dict = {m["name"]: m for m in ollama_models}
            
            # Check each registered model
            for registered_model in AVAILABLE_LOCAL_MODELS:
                model_id = registered_model["id"]
                
                # Check if this registered model is actually available in Ollama
                is_available = await local_client.check_model_available(model_id)
                
                if is_available:
                    # Get size info if available
                    size_str = None
                    if model_id in ollama_models_dict:
                        size_bytes = ollama_models_dict[model_id].get("size")
                        if size_bytes:
                            size_gb = size_bytes / (1024 ** 3)
                            size_str = f"{size_gb:.1f}GB"
                    
                    models.append(
                        ModelInfo(
                            id=model_id,
                            name=registered_model["name"],
                            source="local",
                            size=size_str,
                            recommended=registered_model["recommended"],
                        )
                    )
                else:
                    logger.debug(f"Registered model '{model_id}' not found in Ollama")
                    
        except Exception as e:
            logger.warning(f"Failed to list local models: {e}")

    return ModelsResponse(models=models)


@app.post("/explain-investment", response_model=ExplanationResponse)
async def explain_investment(request: ExplanationRequest):
    """
    Generate a client-friendly explanation of an investment.

    Takes an investment description and optional tags, calls the selected
    LLM (cloud or local), and returns bullet points suitable for
    client communication.

    Stage 1: Uses only the description and tags.
    Stage 2: Will also retrieve relevant context from the research corpus.
    """
    import time
    start_time = time.time()

    logger.info(
        f"Received explanation request: model_source={request.model_source}, "
        f"model={request.model}, temperature={request.temperature}, "
        f"bullet_count={request.bullet_count}, use_custom_prompt={request.use_custom_prompt}, "
        f"description_length={len(request.description)}, tags={request.tags}"
    )

    # Select the appropriate LLM client
    if request.model_source == "cloud":
        client = cloud_client
        if not client or not client.is_available():
            raise HTTPException(
                status_code=503,
                detail="Cloud LLM not available. Please configure ANTHROPIC_API_KEY.",
            )
    else:  # local
        client = local_client
        if not client or not client.is_available():
            raise HTTPException(
                status_code=503,
                detail="Local LLM not available. This feature is coming soon.",
            )

    # Note: RAG context retrieval is handled via /api/rag/query endpoint
    # This endpoint generates explanations without RAG context injection
    context_chunks = None

    # Determine bullet count for the prompt
    bullet_count = request.bullet_count or 5
    bullet_instruction = f"Provide exactly {bullet_count} bullet points."

    # Generate the explanation
    try:
        response = await client.generate_explanation(
            description=request.description,
            tags=request.tags if request.tags else None,
            context_chunks=context_chunks,
            model=request.model,
            temperature=request.temperature,
            bullet_count=bullet_count,
            use_custom_prompt=request.use_custom_prompt,
        )

        elapsed_ms = int((time.time() - start_time) * 1000)

        logger.info(
            f"Generated explanation using {response.model}, "
            f"tokens_used={response.tokens_used}, elapsed_ms={elapsed_ms}"
        )

        return ExplanationResponse(
            explanation=response.content,
            model=response.model,
            generation_time_ms=elapsed_ms,
            tokens_used=response.tokens_used,
        )

    except LLMError as e:
        logger.error(f"LLM error: {e}")
        raise HTTPException(status_code=502, detail=str(e))

    except Exception as e:
        logger.exception(f"Unexpected error: {e}")
        raise HTTPException(
            status_code=500,
            detail="An unexpected error occurred. Please try again.",
        )


# ============================================================================
# Development Server
# ============================================================================

if __name__ == "__main__":
    import uvicorn

    logger.info(f"Starting Research Lens Playground backend on http://{settings.HOST}:{settings.PORT}")
    logger.info(f"RESEARCH_CORPUS_PATHS configured: {len(settings.RESEARCH_CORPUS_PATHS)} directories")
    if settings.RESEARCH_CORPUS_PATHS:
        for i, path in enumerate(settings.RESEARCH_CORPUS_PATHS, 1):
            logger.info(f"  {i}. {path}")

    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=True,
    )
