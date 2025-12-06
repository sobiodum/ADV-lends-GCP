"""RAG configuration constants."""

# Chunking
CHUNK_SIZE = 800              # characters per chunk
CHUNK_OVERLAP = 100           # character overlap between chunks
MAX_CONTEXT_LENGTH = 4000     # max chars to send to LLM

# Embedding
from backend.config import settings
EMBEDDING_MODEL = settings.EMBEDDING_MODEL
EMBEDDING_BATCH_SIZE = settings.EMBEDDING_BATCH_SIZE  # Default 128, safe for large indexing

# Retrieval
DEFAULT_TOP_K = 10            # number of chunks to retrieve
RELEVANCE_WEIGHT = 0.7        # 70% semantic relevance
RECENCY_WEIGHT = 0.3          # 30% recency boost
MAX_CHUNKS_PER_DOC = 3        # Keep top N chunks per source document

# Vector store
CHROMA_PERSIST_DIR = "./chroma_data"
COLLECTION_NAME = "investment_research"

# Bloomberg email parsing
TOPICS_KEYWORDS = ["Topics:", "TOPICS:", "Subject Tags:"]  # Markers for topics section
