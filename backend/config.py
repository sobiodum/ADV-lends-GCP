"""
Configuration module for the Research Lens Playground backend.

Environment variables are loaded from a .env file in the backend directory,
or can be set directly in the system environment.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from .env file
env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)


class Settings:
    """Application settings loaded from environment variables."""

    # API Keys
    ANTHROPIC_API_KEY: str = os.getenv("ANTHROPIC_API_KEY", "")
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")

    # Cloud LLM Configuration (Anthropic Claude)
    DEFAULT_MODEL: str = os.getenv("DEFAULT_MODEL", "claude-3-5-sonnet-20241022")
    MAX_TOKENS: int = int(os.getenv("MAX_TOKENS", "1024"))
    TEMPERATURE: float = float(os.getenv("TEMPERATURE", "0.3"))

    # OpenAI Configuration
    OPENAI_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-4o")

    # Local LLM Configuration (Ollama)
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "llama3.1:8b")
    OLLAMA_TIMEOUT: int = int(os.getenv("OLLAMA_TIMEOUT", "900"))  # 15 minutes default

    # Research Corpus Paths (for Stage 2 RAG) - supports multiple directories
    RESEARCH_CORPUS_PATHS: list[str] = [
        p.strip()
        for p in os.getenv("RESEARCH_CORPUS_PATHS", "").split(",")
        if p.strip()
    ] if os.getenv("RESEARCH_CORPUS_PATHS") else []

    # RAG Configuration
    CHROMA_PERSIST_DIR: str = os.getenv("CHROMA_PERSIST_DIR", "./chroma_data")
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
    EMBEDDING_BATCH_SIZE: int = int(os.getenv("EMBEDDING_BATCH_SIZE", "128"))
    RAG_TOP_K: int = int(os.getenv("RAG_TOP_K", "10"))
    RELEVANCE_WEIGHT: float = float(os.getenv("RELEVANCE_WEIGHT", "0.7"))
    RECENCY_WEIGHT: float = float(os.getenv("RECENCY_WEIGHT", "0.3"))

    # Server Configuration
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "5174"))

    # CORS Origins (comma-separated list)
    CORS_ORIGINS: list[str] = os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
    ).split(",")

    @classmethod
    def validate(cls) -> None:
        """Validate that required settings are present."""
        if not cls.ANTHROPIC_API_KEY:
            raise ValueError(
                "ANTHROPIC_API_KEY is required. "
                "Set it in backend/.env or as an environment variable."
            )


settings = Settings()


# ============================================================================
# Available Embedding Models Registry
# ============================================================================
# This is the single source of truth for available embedding models.
# These models are exposed via /api/rag/embedding-models endpoint.
# To use a model: (1) ensure it's in this list, (2) set EMBEDDING_MODEL in .env, (3) re-index corpus.

AVAILABLE_EMBEDDING_MODELS = [
    {
        "id": "sentence-transformers/all-MiniLM-L6-v2",
        "name": "all-MiniLM-L6-v2 (Fast, 384d)",
        "dimensions": 384
    },
    {
        "id": "sentence-transformers/all-mpnet-base-v2",
        "name": "all-mpnet-base-v2 (Quality, 768d)",
        "dimensions": 768
    },
    {
        "id": "BAAI/bge-small-en-v1.5",
        "name": "BGE Small (Fast, 384d)",
        "dimensions": 384
    },
    {
        "id": "BAAI/bge-large-en-v1.5",
        "name": "BGE Large (Quality, 1024d)",
        "dimensions": 1024
    },
]


# ============================================================================
# Available Local Models Registry
# ============================================================================
# This is the single source of truth for local Ollama models.
# Only models listed here will be exposed via /models endpoint.
# To add a new model: (1) add entry here, (2) pull model in Ollama, (3) restart backend.

AVAILABLE_LOCAL_MODELS = [
    {
        "id": "llama3.1:8b",
        "name": "Llama 3.1 8B (General)",
        "recommended": "general"
    },
    {
        "id": "llama3.1:70b",
        "name": "Llama 3.1 70B (High Quality)",
        "recommended": "quality"
    },
    {
        "id": "llama3-8b-finance-rag-q4",
        "name": "Llama 3 8B Finance RAG (Q4)",
        "recommended": "finance"
    },
    {
        "id": "llama3-8b-finance-rag-q8",
        "name": "Llama 3 8B Finance RAG (Q8 - High Quality)",
        "recommended": "finance",
    },
    {
        "id": "phi3:medium",
        "name": "Phi-3 Medium (Fast)",
        "recommended": "speed"
    },
]
