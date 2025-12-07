"""RAG API endpoints."""
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timedelta
import logging
from backend.rag.evaluation import calculate_retrieval_metrics
from backend.rag.trade_ideas_extractor import extract_trade_ideas, TradeIdea
from backend.rag.risk_summarizer import summarize_risks

logger = logging.getLogger(__name__)
router = APIRouter()


# Request/Response models
class IndexRequest(BaseModel):
    paths: Optional[List[str]] = Field(None, description="List of directory paths to index (defaults to RESEARCH_CORPUS_PATHS from config)")
    embedding_model: Optional[str] = Field(
        None,
        description="Embedding model to use (e.g. 'sentence-transformers/all-MiniLM-L6-v2'). If not provided, uses EMBEDDING_MODEL from config."
    )


class IndexResponse(BaseModel):
    status: str
    documents_processed: int
    chunks_created: int
    time_elapsed_seconds: float


class RAGQueryRequest(BaseModel):
    query: str = Field(..., min_length=1)
    model: str
    tags: Optional[str] = None
    top_k: int = Field(default=10, ge=1, le=50)
    relevance_weight: float = Field(default=0.7, ge=0.0, le=1.0)
    recency_weight: float = Field(default=0.3, ge=0.0, le=1.0)
    topics_filter: Optional[List[str]] = None
    llm_source: Optional[str] = Field(default="local", description="LLM source: 'local', 'openai', or 'claude'")


class RAGQueryResponse(BaseModel):
    answer: str
    sources: List[dict]
    retrieval_time_ms: int
    generation_time_ms: int
    context_chunks: List[dict] = []
    avg_relevance_score: Optional[float] = None
    avg_recency_score: Optional[float] = None
    topics_covered: List[str] = []


class RAGStatusResponse(BaseModel):
    indexed_documents: int
    indexed_chunks: int
    embedding_model_configured: str
    embedding_model_indexed: str
    embedding_mismatch: bool
    embedding_mismatch_warning: Optional[str]
    vector_store_size_mb: float


class DebugRetrievalRequest(BaseModel):
    query: str = Field(..., min_length=1)
    top_k: int = Field(default=10, ge=1, le=50)
    tags: Optional[str] = None
    relevance_weight: float = Field(default=0.7, ge=0.0, le=1.0)
    recency_weight: float = Field(default=0.3, ge=0.0, le=1.0)


class DebugRetrievalResponse(BaseModel):
    query: str
    chunks: List[dict]
    retrieval_time_ms: int


class EvaluateRetrievalRequest(BaseModel):
    query: str
    expected_sources: List[str]
    top_k: int = 10


class TradeIdeasRequest(BaseModel):
    topics: Optional[List[str]] = Field(None, description="Optional topic filters (e.g., ['Equities', 'FX'])")
    days_back: int = Field(default=30, ge=1, le=365, description="Filter documents from last N days")
    top_k: int = Field(default=20, ge=5, le=50, description="Number of chunks to analyze")
    llm_source: Optional[str] = Field(default="local", description="LLM source: 'local', 'openai', or 'claude'")


class TradeIdeasResponse(BaseModel):
    trade_ideas: List[TradeIdea]
    total_chunks_analyzed: int
    date_range: str


class RiskSummaryRequest(BaseModel):
    topic: str = Field(..., min_length=1, description="Topic or sector filter (e.g., 'European Banks', 'FX')")
    investment_description: str = Field(..., min_length=1, description="Investment thesis (e.g., 'Long European bank equities')")
    llm_source: Optional[str] = Field(default="local", description="LLM source: 'local', 'openai', or 'claude'")


class RiskSummaryResponse(BaseModel):
    risk_summary: str = Field(..., description="Markdown-formatted risk summary")
    topic: str
    investment_description: str
    chunks_analyzed: int


class EmbeddingMetadataRequest(BaseModel):
    embedding_model: str = Field(..., description="Embedding model ID to mark as indexed")
    

@router.post("/rag/index", response_model=IndexResponse)
async def index_documents(request: IndexRequest, app_request: Request):
    """Trigger document indexing with optional embedding model override."""
    from backend.config import settings, AVAILABLE_EMBEDDING_MODELS
    from backend.rag.orchestrator import RAGOrchestrator
    
    rag = app_request.app.state.rag

    # Use provided paths or fall back to configured RESEARCH_CORPUS_PATHS
    paths = request.paths if request.paths else settings.RESEARCH_CORPUS_PATHS

    if not paths:
        raise HTTPException(
            status_code=400,
            detail="No paths provided and RESEARCH_CORPUS_PATHS not configured in .env"
        )

    try:
        # If embedding_model is provided, validate it and create temporary orchestrator
        if request.embedding_model:
            valid_ids = [m["id"] for m in AVAILABLE_EMBEDDING_MODELS]
            if request.embedding_model not in valid_ids:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid embedding model. Choose from: {valid_ids}"
                )
            
            # Create temporary orchestrator with specified embedding model
            logger.info(f"Using custom embedding model for indexing: {request.embedding_model}")
            rag_temp = RAGOrchestrator(
                embedding_model=request.embedding_model,
                openai_client=rag.openai_client,
                cloud_client=rag.cloud_client
            )
            result = await rag_temp.index_corpus(paths)
        else:
            # Use default orchestrator with configured embedding model
            result = await rag.index_corpus(paths)
        
        return IndexResponse(
            status="success",
            **result
        )
    except HTTPException:
        raise  # Re-raise validation errors
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/rag/query", response_model=RAGQueryResponse)
async def query_rag(request: RAGQueryRequest, app_request: Request):
    """Query RAG system."""
    rag = app_request.app.state.rag

    try:
        result = await rag.query(
            query=request.query,
            model=request.model,
            tags=request.tags,
            top_k=request.top_k,
            relevance_weight=request.relevance_weight,
            recency_weight=request.recency_weight,
            topics_filter=request.topics_filter,
            llm_source=request.llm_source
        )
        return RAGQueryResponse(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rag/status", response_model=RAGStatusResponse)
async def get_rag_status(app_request: Request):
    """Get RAG system status."""
    rag = app_request.app.state.rag

    try:
        status = rag.get_status()
        return RAGStatusResponse(**status)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rag/index-status")
async def get_index_status(app_request: Request):
    """
    Get real-time indexing progress status.
    
    Returns current state of indexing operation including:
    - in_progress: Whether indexing is currently running
    - current_document: Name of document currently being processed
    - processed_documents: Number of documents processed so far
    - total_documents: Total number of documents to process
    - progress_percent: Progress percentage (0-100)
    - phase: Current phase (loading, chunking, embedding, storing)
    - last_run_duration_seconds: Duration of last completed indexing run
    - last_run_completed_at: ISO timestamp of last completion
    - embedding_batches_total: Total number of embedding batches (during embedding phase)
    - embedding_batches_completed: Number of embedding batches completed
    - embedding_last_batch_duration_seconds: Duration of last embedding batch in seconds
    - embedding_total_duration_seconds: Total time spent on embedding so far
    """
    rag = app_request.app.state.rag
    return rag.indexing_state


@router.get("/rag/config")
async def get_rag_config():
    """Get RAG configuration including corpus paths."""
    from backend.config import settings

    return {
        "corpus_paths": settings.RESEARCH_CORPUS_PATHS,
        "embedding_model": settings.EMBEDDING_MODEL,
        "chroma_persist_dir": settings.CHROMA_PERSIST_DIR
    }


@router.get("/rag/embedding-models")
async def get_embedding_models():
    """Get list of available embedding models."""
    from backend.config import AVAILABLE_EMBEDDING_MODELS
    
    return {"models": AVAILABLE_EMBEDDING_MODELS}


@router.post("/rag/set-embedding-model-indexed")
async def set_embedding_model_indexed(request: EmbeddingMetadataRequest, app_request: Request):
    """
    Admin endpoint to manually set the embedding_model metadata in the vector store
    and update the orchestrator's last_indexed_embedding_model.
    This is useful to repair metadata after a long indexing run without re-indexing.
    """
    from backend.config import settings, AVAILABLE_EMBEDDING_MODELS
    
    rag = app_request.app.state.rag

    # Validate that the provided model is in AVAILABLE_EMBEDDING_MODELS
    valid_ids = [m["id"] for m in AVAILABLE_EMBEDDING_MODELS]
    if request.embedding_model not in valid_ids:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid embedding model. Choose from: {valid_ids}",
        )

    # Persist in vector store metadata
    rag.vector_store.set_metadata("embedding_model", request.embedding_model)

    # Update in-memory fallback as well
    rag._last_indexed_embedding_model = request.embedding_model

    return {"status": "ok", "embedding_model_indexed": request.embedding_model}


@router.post("/rag/reset-index")
async def reset_rag_index(app_request: Request):
    """
    Danger: Wipe the current RAG vector store (Chroma collection) and clear indexing state.
    
    Use this before re-indexing when switching embedding models (e.g. from MiniLM to BGE Large).
    This is necessary because a single Chroma collection can only store embeddings of one dimension.
    Changing from 384-dim to 1024-dim requires resetting and rebuilding the index.
    
    Workflow:
    1. Update EMBEDDING_MODEL in backend/.env to the desired model
    2. Call POST /api/rag/reset-index
    3. Restart backend
    4. Run indexing again from /rag/index
    
    Returns:
        Status dict with indexed_chunks=0 and current embedding config
    """
    rag = app_request.app.state.rag
    
    # Reset the vector store
    result = await rag.reset_index()
    
    # Get current status to show empty index
    status = rag.get_status()
    
    return {
        **result,
        "indexed_chunks": status["indexed_chunks"],
        "indexed_documents": status["indexed_documents"],
        "embedding_model_configured": status["embedding_model_configured"],
        "embedding_model_indexed": status["embedding_model_indexed"],
    }


@router.get("/rag/recent-documents")
async def get_recent_documents(limit: int = 20, app_request: Request = None):
    """
    Get list of most recently indexed documents with metadata.
    
    Args:
        limit: Maximum number of documents to return (capped at 100)
        
    Returns:
        JSON with list of recent documents
    """
    rag = app_request.app.state.rag
    
    try:
        # Clamp limit to reasonable max
        clamped_limit = min(limit, 100)
        
        # Get recent documents from vector store
        documents = rag.vector_store.get_recent_documents(limit=clamped_limit)
        
        return {"documents": documents}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/rag/topics")
async def get_available_topics(app_request: Request):
    """
    Get list of all unique topics from indexed documents.
    
    Returns:
        JSON with sorted list of topic strings
    """
    rag = app_request.app.state.rag

    try:
        # Query ChromaDB for all unique topics
        collection = rag.vector_store.collection
        all_data = collection.get()
        
        topics_set = set()
        for metadata in all_data['metadatas']:
            if metadata.get('topics'):
                # Topics are stored as comma-separated string
                topics_str = metadata['topics']
                if topics_str:  # Check not empty
                    topics = [t.strip() for t in topics_str.split(',')]
                    topics_set.update([t for t in topics if t])  # Filter out empty strings

        return {"topics": sorted(list(topics_set))}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/rag/debug-retrieval", response_model=DebugRetrievalResponse)
async def debug_retrieval(request: DebugRetrievalRequest, app_request: Request):
    """
    Debug endpoint to inspect retrieval without LLM generation.
    
    Returns retrieved chunks with scores and metadata for inspection.
    No LLM call is made - only retrieval.
    """
    rag = app_request.app.state.rag

    try:
        import time
        start = time.time()

        # Call retriever directly (no LLM)
        result = rag.retriever.retrieve(
            query=request.query,
            top_k=request.top_k,
            tags=request.tags
        )

        elapsed_ms = int((time.time() - start) * 1000)

        # Format chunks for debug response
        chunks_debug = []
        for rc in result.chunks:
            chunks_debug.append({
                "filename": rc.chunk.filename,
                "text_preview": rc.chunk.text[:200] + "..." if len(rc.chunk.text) > 200 else rc.chunk.text,
                "full_text": rc.chunk.text,
                "relevance_score": round(rc.relevance_score, 3),
                "recency_score": round(rc.recency_score, 3),
                "combined_score": round(rc.combined_score, 3),
                "topics": rc.chunk.topics if rc.chunk.topics else [],
                "created_at": rc.chunk.created_at.isoformat() if rc.chunk.created_at else None,
                "doc_type": rc.chunk.doc_type,
                "chunk_index": rc.chunk.chunk_index
            })

        return DebugRetrievalResponse(
            query=request.query,
            chunks=chunks_debug,
            retrieval_time_ms=elapsed_ms
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/rag/evaluate-retrieval")
async def evaluate_retrieval(request: EvaluateRetrievalRequest, app_request: Request):
    """Evaluate retrieval quality against expected sources."""
    rag = app_request.app.state.rag

    # Run retrieval
    result = rag.retriever.retrieve(query=request.query, top_k=request.top_k)
    retrieved_sources = [rc.chunk.filename for rc in result.chunks]

    # Calculate metrics
    metrics = calculate_retrieval_metrics(retrieved_sources, request.expected_sources)

    return metrics


@router.get("/rag/logs")
async def get_query_logs(limit: int = 50, offset: int = 0):
    """
    Get RAG query logs with pagination.
    
    Returns JSONL entries with query history, chunks retrieved, scores, timings, and answer previews.
    Sorted newest-first.
    
    Args:
        limit: Maximum number of logs to return (default 50, max 100)
        offset: Number of logs to skip for pagination (default 0)
    
    Returns:
        {
            "logs": List[dict],  # Each log entry with timestamp, query, model, chunks, answer_preview, timings
            "total": int,        # Total number of logs available
            "limit": int,
            "offset": int
        }
    """
    from backend.rag.query_logger import read_query_logs
    
    # Enforce max limit
    if limit > 100:
        limit = 100
    if limit < 1:
        limit = 1
    if offset < 0:
        offset = 0
    
    try:
        result = read_query_logs(limit=limit, offset=offset)
        return {
            **result,
            "limit": limit,
            "offset": offset
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read query logs: {str(e)}")


@router.get("/rag/logs/{timestamp}")
async def get_query_log_detail(timestamp: str):
    """
    Get full details of a specific query log entry by timestamp.
    
    This endpoint returns the complete log entry including:
    - Full query and answer text
    - Complete prompt_details with all context chunks
    - All retrieved sources with scores
    - Token counts and timing metrics
    - Error details (if applicable)
    
    Args:
        timestamp: ISO format timestamp string (e.g. "2025-12-07T10:30:45.123456")
    
    Returns:
        Complete log entry dict with all fields
        
    Raises:
        HTTPException 404: If no log found with this timestamp
        HTTPException 500: If error reading log file
    """
    from backend.rag.query_logger import get_query_log_by_timestamp
    
    try:
        log_entry = get_query_log_by_timestamp(timestamp)
        if log_entry is None:
            raise HTTPException(
                status_code=404,
                detail=f"No query log found with timestamp: {timestamp}"
            )
        return log_entry
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read query log: {str(e)}")


@router.post("/rag/trade-ideas", response_model=TradeIdeasResponse)
async def get_trade_ideas(request: TradeIdeasRequest, app_request: Request):
    """
    Extract trade ideas from recent research documents.
    
    This specialized endpoint filters research by recency and topics, then uses
    LLM analysis to extract actionable trade recommendations.
    
    Args:
        request: TradeIdeasRequest with topics, days_back, top_k filters
        app_request: FastAPI request object for accessing app state
        
    Returns:
        TradeIdeasResponse with list of extracted trade ideas
        
    Raises:
        HTTPException: If retrieval or extraction fails
    """
    rag = app_request.app.state.rag
    
    try:
        # Build a generic query for retrieving recent investment research
        # The retrieval layer will handle recency and topic filtering
        generic_query = "investment opportunities trade ideas recommendations outlook analysis"
        
        if request.topics:
            # Enhance query with topics for better semantic matching
            topics_str = " ".join(request.topics)
            generic_query = f"{generic_query} {topics_str}"
        
        # Use the existing retrieval pipeline with high recency weight
        # to favor recent documents
        result = rag.retriever.retrieve(
            query=generic_query,
            top_k=request.top_k,
            topics_filter=request.topics,
            relevance_weight=0.3,  # Lower relevance weight
            recency_weight=0.7     # Higher recency weight for recent ideas
        )
        
        # Additional recency filtering based on days_back
        cutoff_date = datetime.now() - timedelta(days=request.days_back)
        filtered_chunks = [
            rc for rc in result.chunks
            if rc.chunk.created_at and rc.chunk.created_at >= cutoff_date
        ]
        
        if not filtered_chunks:
            # No recent documents found
            return TradeIdeasResponse(
                trade_ideas=[],
                total_chunks_analyzed=0,
                date_range=f"Last {request.days_back} days"
            )
        
        # Select LLM client based on llm_source
        from backend.llm.base import LLMError
        
        if request.llm_source == "openai":
            if not rag.openai_client or not rag.openai_client.is_available():
                raise HTTPException(
                    status_code=400,
                    detail="OpenAI client not available. Set OPENAI_API_KEY in your .env file."
                )
            llm_client = rag.openai_client
        elif request.llm_source == "claude":
            if not rag.cloud_client or not rag.cloud_client.is_available():
                raise HTTPException(
                    status_code=400,
                    detail="Claude client not available. Set ANTHROPIC_API_KEY in your .env file."
                )
            llm_client = rag.cloud_client
        else:  # Default to local
            llm_client = rag.llm_client
        
        # Extract trade ideas using LLM
        trade_ideas = await extract_trade_ideas(
            chunks=filtered_chunks,
            llm_client=llm_client,
            topics=request.topics,
            days_back=request.days_back,
            top_k=request.top_k
        )
        
        # Build date range string
        if filtered_chunks:
            dates = [rc.chunk.created_at for rc in filtered_chunks if rc.chunk.created_at]
            if dates:
                min_date = min(dates).strftime("%Y-%m-%d")
                max_date = max(dates).strftime("%Y-%m-%d")
                date_range = f"{min_date} to {max_date}"
            else:
                date_range = f"Last {request.days_back} days"
        else:
            date_range = f"Last {request.days_back} days"
        
        return TradeIdeasResponse(
            trade_ideas=trade_ideas,
            total_chunks_analyzed=len(filtered_chunks),
            date_range=date_range
        )
        
    except LLMError as e:
        raise HTTPException(status_code=500, detail=f"LLM error: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to extract trade ideas: {str(e)}")


@router.post("/rag/risk-summary", response_model=RiskSummaryResponse)
async def generate_risk_summary(request: RiskSummaryRequest, app_request: Request):
    """
    Generate a risk summary for an investment thesis filtered by topic/sector.
    
    This endpoint:
    1. Retrieves relevant research chunks filtered by the specified topic
    2. Uses a higher top_k (15) to capture multiple risk dimensions
    3. Calls the LLM to extract and summarize the 5 most important risks
    4. Returns markdown-formatted bullet points with risk names and explanations
    
    Example request:
    {
        "topic": "European Banks",
        "investment_description": "Long European bank equities",
        "llm_source": "local"
    }
    """
    rag = app_request.app.state.rag
    
    try:
        # Build retrieval query combining topic and investment description
        # This helps retrieve relevant risk-related content
        query = f"Risks and challenges for {request.investment_description} in {request.topic}"
        
        # Retrieve chunks with topic filter
        # Use higher top_k (15) to cover multiple risk dimensions as per Stage 5 spec
        result = rag.retriever.retrieve(
            query=query,
            top_k=15,
            topics_filter=[request.topic],  # Single topic filter
            relevance_weight=0.7,
            recency_weight=0.3
        )
        
        if not result.chunks:
            return RiskSummaryResponse(
                risk_summary="**No research documents found for the specified topic.**\n\nTry adjusting your topic or check if documents have been indexed.",
                topic=request.topic,
                investment_description=request.investment_description,
                chunks_analyzed=0
            )
        
        # Select LLM client based on llm_source
        from backend.llm.base import LLMError
        
        if request.llm_source == "openai":
            if not rag.openai_client or not rag.openai_client.is_available():
                raise HTTPException(
                    status_code=400,
                    detail="OpenAI client not available. Set OPENAI_API_KEY in your .env file."
                )
            llm_client = rag.openai_client
        elif request.llm_source == "claude":
            if not rag.cloud_client or not rag.cloud_client.is_available():
                raise HTTPException(
                    status_code=400,
                    detail="Claude client not available. Set ANTHROPIC_API_KEY in your .env file."
                )
            llm_client = rag.cloud_client
        else:  # Default to local
            llm_client = rag.llm_client
        
        # Generate risk summary using LLM
        risk_summary = await summarize_risks(
            chunks=result.chunks,
            llm_client=llm_client,
            topic=request.topic,
            investment_description=request.investment_description
        )
        
        return RiskSummaryResponse(
            risk_summary=risk_summary,
            topic=request.topic,
            investment_description=request.investment_description,
            chunks_analyzed=len(result.chunks)
        )
        
    except LLMError as e:
        raise HTTPException(status_code=500, detail=f"LLM error: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate risk summary: {str(e)}")
