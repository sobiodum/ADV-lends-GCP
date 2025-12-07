# Stage 2 RAG Implementation Plan (v1.0 - Implementation-Ready)

**Status**: Refined from previous v0 plan, now mechanically executable
**Target**: Local-first RAG with Ollama, extensible to Cloud LLMs
**Last Updated**: 2025-12-05

---

## Executive Summary

This plan refines the previous Stage 2 RAG design into a **granular, step-by-step implementation specification** suitable for GitHub Copilot execution. The architecture builds on existing scaffolding in `backend/indexing/`, `backend/retrieval/`, and the `context_chunks` parameter already designed into the LLM clients.

**Key Requirements**:
- **Local-first**: ChromaDB + Sentence Transformers (no cloud dependencies)
- **Document types**: `.pdf`, `.msg` (Bloomberg emails), `.txt`, `.md`, `.csv`, `.xls`, `.xlsx`, `.doc`, `.docx`
- **Bloomberg email parsing**: Extract subject, sender, timestamp, body, and **Topics** list from .msg files
- **Manual indexing**: User-triggered via UI button
- **Hybrid search**: 70% semantic relevance / 30% recency weighting
- **Citation format**: `[source, date, report/email name]` in brackets after each bullet
- **Frontend helper**: Static panel listing recommended Ollama models + use cases

---

## 1. Updated High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         USER INTERFACE                              │
│  ┌──────────────────┐  ┌──────────────────────────────────────┐    │
│  │ RAGModelInfoBox  │  │ RAGQueryPanel                         │    │
│  │ (static guide)   │  │ • Query input                         │    │
│  │ • llama3.1:8b    │  │ • Model selector (Ollama models)      │    │
│  │ • phi3:medium    │  │ • Submit button                       │    │
│  │ • Use cases      │  │ • Retrieved sources display           │    │
│  └──────────────────┘  └──────────────────────────────────────┘    │
└────────────────────────────┬────────────────────────────────────────┘
                             │
                             │ POST /api/rag/query
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    BACKEND RAG PIPELINE                             │
│                                                                     │
│  1. Document Ingestion (Manual Trigger)                            │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ DocumentLoader                                            │   │
│     │ • scan_directory(paths) → List[RawDocument]              │   │
│     │ • Supports: PDF, MSG, TXT, MD, CSV, XLS, XLSX, DOC, DOCX│   │
│     │ • Delegates to specialized parsers                        │   │
│     └──────────────┬───────────────────────────────────────────┘   │
│                    ▼                                                │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ EmailParser (MSG-specific)                                │   │
│     │ • extract_msg_content(path) → ParsedEmail                │   │
│     │ • Extracts: subject, sender, timestamp, body, topics     │   │
│     │ • Topics = list at end of Bloomberg emails               │   │
│     └──────────────┬───────────────────────────────────────────┘   │
│                    ▼                                                │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ TextChunker                                               │   │
│     │ • chunk_document(text, metadata) → List[Chunk]           │   │
│     │ • chunk_size=800, overlap=100                            │   │
│     │ • Preserves metadata: filename, doc_type, sent_at, topics│   │
│     └──────────────┬───────────────────────────────────────────┘   │
│                    ▼                                                │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ EmbeddingService                                          │   │
│     │ • generate_embeddings(chunks) → np.ndarray               │   │
│     │ • Model: sentence-transformers/all-MiniLM-L6-v2          │   │
│     │ • Batch processing for efficiency                        │   │
│     └──────────────┬───────────────────────────────────────────┘   │
│                    ▼                                                │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ ChromaVectorStore                                         │   │
│     │ • add_chunks(chunks, embeddings, metadata)               │   │
│     │ • Persistent storage in ./chroma_data/                   │   │
│     └──────────────────────────────────────────────────────────┘   │
│                                                                     │
│  2. Query-Time Retrieval                                           │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ RAGRetriever                                              │   │
│     │ • retrieve(query, top_k=10) → List[RetrievedChunk]       │   │
│     │ • Hybrid scoring: 70% semantic + 30% recency             │   │
│     │ • Deduplication by source document                       │   │
│     │ • Context length management (max 4000 chars)             │   │
│     └──────────────┬───────────────────────────────────────────┘   │
│                    ▼                                                │
│     ┌──────────────────────────────────────────────────────────┐   │
│     │ LLMClient (LocalLLMClient via Ollama)                    │   │
│     │ • generate_explanation(desc, tags, context_chunks)       │   │
│     │ • Already supports context_chunks parameter              │   │
│     │ • Formats context with citations                         │   │
│     └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

**Data Flow**:
1. User clicks "Index Documents" → Backend scans `RESEARCH_CORPUS_PATHS`
2. DocumentLoader → EmailParser/PDFParser → TextChunker → EmbeddingService → ChromaDB
3. User submits RAG query → RAGRetriever searches ChromaDB → formats context with citations
4. Context + query → LLMClient (Ollama) → Generates answer with inline citations
5. Frontend displays answer + source list

---

## 2. Concrete Folder & File Layout

### 2.1 Backend Structure

```
backend/
├── rag/                                    # NEW: RAG-specific modules
│   ├── __init__.py                         # Exports: RAGOrchestrator
│   ├── config.py                           # RAG configuration constants
│   ├── models.py                           # Dataclasses (RawDocument, ParsedEmail, Chunk, etc.)
│   ├── document_loaders.py                 # Multi-format document loading
│   ├── email_parsing.py                    # MSG/Bloomberg-specific parsing
│   ├── chunking.py                         # Text chunking with metadata preservation
│   ├── embeddings.py                       # Sentence transformer wrapper
│   ├── vector_store.py                     # ChromaDB wrapper
│   ├── retrieval.py                        # High-level retriever with hybrid search
│   ├── citation_formatter.py               # Citation generation utilities
│   └── orchestrator.py                     # RAG pipeline orchestrator
│
├── api/                                    # NEW: API route organization
│   ├── __init__.py
│   └── rag_routes.py                       # RAG endpoints: /index, /query, /status
│
├── indexing/                               # LEGACY: Merge into rag/ (optional)
│   ├── document_loader.py                  # → DEPRECATED, use rag/document_loaders.py
│   └── chunker.py                          # → DEPRECATED, use rag/chunking.py
│
├── retrieval/                              # LEGACY: Merge into rag/ (optional)
│   ├── vector_store.py                     # → DEPRECATED, use rag/vector_store.py
│   └── retriever.py                        # → DEPRECATED, use rag/retrieval.py
│
├── llm/                                    # EXISTING: No changes needed
│   ├── base.py
│   ├── cloud.py
│   └── local.py
│
├── main.py                                 # MODIFY: Import rag routes
├── config.py                               # MODIFY: Add RAG settings
└── requirements.txt                        # MODIFY: Uncomment RAG dependencies
```

**Note**: Existing `backend/indexing/` and `backend/retrieval/` folders were scaffolds. We'll create a new `backend/rag/` module with complete implementations, then optionally deprecate the old folders.

---

### 2.2 Backend File Specifications

#### **File**: `backend/rag/config.py`
**Responsibility**: Centralize RAG-specific configuration constants.

**Contents**:
```python
"""RAG configuration constants."""

# Chunking
CHUNK_SIZE = 800              # characters per chunk
CHUNK_OVERLAP = 100           # character overlap between chunks
MAX_CONTEXT_LENGTH = 4000     # max chars to send to LLM

# Embedding
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"  # 384 dimensions
EMBEDDING_BATCH_SIZE = 32

# Retrieval
DEFAULT_TOP_K = 10            # number of chunks to retrieve
RELEVANCE_WEIGHT = 0.7        # 70% semantic relevance
RECENCY_WEIGHT = 0.3          # 30% recency boost

# Vector store
CHROMA_PERSIST_DIR = "./chroma_data"
COLLECTION_NAME = "investment_research"

# Bloomberg email parsing
TOPICS_KEYWORDS = ["Topics:", "TOPICS:", "Subject Tags:"]  # Markers for topics section
```

**Exports**: None (imported as constants).

---

#### **File**: `backend/rag/models.py`
**Responsibility**: Define all RAG dataclasses for type safety.

**Contents**:
```python
"""Dataclasses for RAG pipeline."""
from dataclasses import dataclass, field
from typing import Optional, List
from datetime import datetime

@dataclass
class RawDocument:
    """Represents an unprocessed document."""
    content: str                    # Full text content
    source_path: str                # Original file path
    filename: str                   # Just the filename
    doc_type: str                   # pdf, msg, txt, csv, etc.
    created_at: Optional[datetime] = None
    metadata: dict = field(default_factory=dict)

@dataclass
class ParsedEmail:
    """Parsed .msg email with Bloomberg-specific fields."""
    subject: str
    sender: str
    sent_at: datetime
    body: str                       # Plain text body
    topics: List[str]               # Extracted from "Topics:" section
    raw_text: str                   # Full original text
    source_path: str

@dataclass
class Chunk:
    """Text chunk with embeddings and metadata."""
    text: str
    source_path: str
    filename: str
    doc_type: str
    chunk_index: int                # Position in original document
    created_at: Optional[datetime] = None
    topics: List[str] = field(default_factory=list)  # For emails
    embedding: Optional[List[float]] = None

@dataclass
class RetrievedChunk:
    """Retrieved chunk with relevance score."""
    chunk: Chunk
    relevance_score: float          # 0-1 semantic similarity
    recency_score: float            # 0-1 based on created_at
    combined_score: float           # Hybrid weighted score

@dataclass
class RetrievalResult:
    """Result of retrieval operation."""
    chunks: List[RetrievedChunk]
    total_found: int
    query: str
    formatted_context: str          # Ready for LLM prompt
    citations: List[str]            # Formatted citation strings
```

**Exports**: All dataclasses.

---

#### **File**: `backend/rag/document_loaders.py`
**Responsibility**: Load and parse multiple document formats into `RawDocument` objects.

**Exported Functions**:
```python
def load_documents_from_paths(paths: List[str]) -> List[RawDocument]:
    """
    Scan multiple directories and load all supported documents.

    Args:
        paths: List of directory paths to scan

    Returns:
        List of RawDocument objects

    Raises:
        ValueError: If any path doesn't exist
    """

def load_pdf(path: str) -> RawDocument:
    """Load PDF using PyMuPDF (fitz)."""

def load_txt(path: str) -> RawDocument:
    """Load plain text file."""

def load_md(path: str) -> RawDocument:
    """Load markdown file (treat as text)."""

def load_csv(path: str) -> RawDocument:
    """Load CSV and convert to text representation."""

def load_excel(path: str) -> RawDocument:
    """Load XLS/XLSX using openpyxl or pandas."""

def load_docx(path: str) -> RawDocument:
    """Load DOCX using python-docx."""

def load_doc(path: str) -> RawDocument:
    """Load legacy DOC using antiword or textract fallback."""

def load_msg(path: str) -> RawDocument:
    """
    Load MSG file (delegates to email_parsing.py for Bloomberg-specific logic).
    Returns RawDocument with topics in metadata.
    """
```

**Dependencies**:
- `PyMuPDF` (fitz) for PDF
- `extract-msg` for MSG
- `python-docx` for DOCX
- `openpyxl` or `pandas` for Excel
- `pathlib`, `os` for file iteration

**Implementation Notes**:
- Use `pathlib.Path.rglob("*.pdf")` to recursively find files
- Attach `created_at` from file modification time if not available in metadata
- For MSG, delegate to `email_parsing.parse_bloomberg_msg()`

---

#### **File**: `backend/rag/email_parsing.py`
**Responsibility**: Parse .msg files with Bloomberg-specific logic (extract Topics).

**Exported Functions**:
```python
def parse_bloomberg_msg(path: str) -> ParsedEmail:
    """
    Parse Bloomberg-style .msg email.

    Extracts:
    - subject, sender, sent_at (from email headers)
    - body (plain text, stripped of HTML if present)
    - topics (list of keywords from "Topics:" section at end)

    Args:
        path: Path to .msg file

    Returns:
        ParsedEmail dataclass

    Raises:
        ValueError: If file can't be parsed
    """

def extract_topics_from_body(body: str) -> List[str]:
    """
    Find "Topics:" section in email body and extract list.

    Bloomberg emails typically have:

    Topics:
    • Keyword1
    • Keyword2

    OR

    TOPICS: keyword1, keyword2, keyword3

    Returns:
        List of topic strings (stripped and lowercased)
    """
```

**Dependencies**:
- `extract-msg` library
- `re` for regex pattern matching

**Implementation Notes**:
- Use `extract-msg` to parse MSG structure
- Handle both bullet-list and comma-separated topic formats
- Strip whitespace and normalize to lowercase
- If no topics found, return empty list (don't fail)

---

#### **File**: `backend/rag/chunking.py`
**Responsibility**: Split documents into overlapping chunks while preserving metadata.

**Exported Functions**:
```python
def chunk_document(doc: RawDocument) -> List[Chunk]:
    """
    Split document into overlapping chunks.

    Strategy:
    1. Split on paragraph boundaries (double newline)
    2. If paragraph > CHUNK_SIZE, split on sentence boundaries
    3. Apply sliding window with overlap
    4. Preserve all metadata on each chunk

    Args:
        doc: RawDocument to chunk

    Returns:
        List of Chunk objects with metadata preserved
    """

def chunk_text(
    text: str,
    chunk_size: int = CHUNK_SIZE,
    overlap: int = CHUNK_OVERLAP
) -> List[str]:
    """
    Low-level text chunking with sliding window.

    Args:
        text: Input text
        chunk_size: Max characters per chunk
        overlap: Overlap between chunks

    Returns:
        List of text chunks
    """
```

**Implementation Notes**:
- Use `nltk.sent_tokenize()` or `re.split(r'[.!?]\s+')` for sentence splitting
- Preserve email topics in chunk metadata
- Each chunk should have `chunk_index` for positional tracking

---

#### **File**: `backend/rag/embeddings.py`
**Responsibility**: Generate embeddings using sentence-transformers.

**Exported Functions**:
```python
class EmbeddingService:
    """Wrapper for sentence-transformers embedding model."""

    def __init__(self, model_name: str = EMBEDDING_MODEL):
        """
        Initialize embedding model.

        Args:
            model_name: HuggingFace model identifier
        """

    def encode_batch(self, texts: List[str]) -> np.ndarray:
        """
        Generate embeddings for batch of texts.

        Args:
            texts: List of text chunks

        Returns:
            numpy array of shape (len(texts), embedding_dim)
        """

    def encode_single(self, text: str) -> List[float]:
        """Generate embedding for single text."""
```

**Dependencies**:
- `sentence-transformers`
- `numpy`

**Implementation Notes**:
- Use `SentenceTransformer.encode(texts, batch_size=EMBEDDING_BATCH_SIZE, show_progress_bar=True)`
- Cache model in memory (singleton pattern)
- Normalize embeddings to unit length for cosine similarity

---

#### **File**: `backend/rag/vector_store.py`
**Responsibility**: Manage ChromaDB vector database.

**Exported Functions**:
```python
class ChromaVectorStore:
    """ChromaDB wrapper for vector storage and retrieval."""

    def __init__(self, persist_dir: str = CHROMA_PERSIST_DIR):
        """Initialize ChromaDB client and collection."""

    def add_chunks(self, chunks: List[Chunk]) -> int:
        """
        Add chunks with embeddings to vector store.

        Args:
            chunks: List of Chunk objects (must have embeddings)

        Returns:
            Number of chunks added

        Raises:
            ValueError: If chunks missing embeddings
        """

    def search(
        self,
        query_embedding: List[float],
        top_k: int = DEFAULT_TOP_K,
        filter_metadata: Optional[dict] = None
    ) -> List[Tuple[Chunk, float]]:
        """
        Search for similar chunks.

        Args:
            query_embedding: Query vector
            top_k: Number of results
            filter_metadata: Optional filters (e.g., {"doc_type": "pdf"})

        Returns:
            List of (Chunk, similarity_score) tuples
        """

    def get_stats(self) -> dict:
        """Get database statistics (count, size, etc.)."""

    def clear(self) -> None:
        """Clear all data from collection."""
```

**Dependencies**:
- `chromadb`

**Implementation Notes**:
- Use `chromadb.PersistentClient(path=persist_dir)`
- Store metadata as dict: `{"source_path": ..., "filename": ..., "doc_type": ..., "created_at": ..., "topics": ...}`
- Use `collection.add(embeddings=..., documents=..., metadatas=..., ids=...)`
- Generate unique IDs: `f"{source_path}::{chunk_index}"`

---

#### **File**: `backend/rag/retrieval.py`
**Responsibility**: High-level retrieval with hybrid search and citation formatting.

**Exported Functions**:
```python
class RAGRetriever:
    """High-level retrieval orchestrator."""

    def __init__(
        self,
        vector_store: ChromaVectorStore,
        embedding_service: EmbeddingService
    ):
        """Initialize with vector store and embedding service."""

    def retrieve(
        self,
        query: str,
        top_k: int = DEFAULT_TOP_K,
        tags: Optional[str] = None
    ) -> RetrievalResult:
        """
        Retrieve relevant chunks with hybrid scoring.

        Process:
        1. Generate query embedding
        2. Search vector store (semantic similarity)
        3. Apply recency weighting
        4. Combine scores: 70% relevance + 30% recency
        5. Deduplicate by source document (keep highest-scoring chunk per doc)
        6. Truncate to MAX_CONTEXT_LENGTH
        7. Format citations

        Args:
            query: User query
            top_k: Number of chunks to retrieve
            tags: Optional tags to enhance query

        Returns:
            RetrievalResult with chunks, scores, formatted context, citations
        """

    def format_context_for_llm(self, chunks: List[RetrievedChunk]) -> str:
        """
        Format retrieved chunks into LLM prompt context.

        Format:
        **Research Context:**

        [Source: filename.pdf, Date: 2025-10-15]
        <chunk text>

        [Source: email.msg, Date: 2025-12-04, Topics: Markets, Fed]
        <chunk text>

        Returns:
            Formatted string ready for LLM prompt
        """

    def generate_citations(self, chunks: List[RetrievedChunk]) -> List[str]:
        """
        Generate citation strings for each chunk.

        Format: [filename, 2025-10-15, Goldman Sachs World Portfolio Report]

        Returns:
            List of citation strings
        """
```

**Dependencies**:
- `datetime` for recency calculation
- `backend.rag.citation_formatter` for formatting

**Implementation Notes**:
- Recency score: `1.0 - (days_old / 365)` capped at 0-1
- Hybrid score: `0.7 * semantic_similarity + 0.3 * recency_score`
- Deduplication: Group by `source_path`, keep chunk with max `combined_score`
- Context length check: `len(formatted_context) <= MAX_CONTEXT_LENGTH`

---

#### **File**: `backend/rag/citation_formatter.py`
**Responsibility**: Format citations for inline display.

**Exported Functions**:
```python
def format_citation(chunk: Chunk) -> str:
    """
    Format chunk into citation string.

    Examples:
    - [Goldman_Sachs_Report.pdf, 2025-10-15, Global Strategy Paper]
    - [Bloomberg_Email.msg, 2025-12-04, Dollar Faces Strain]

    Args:
        chunk: Chunk to format

    Returns:
        Formatted citation string
    """

def extract_document_title(chunk: Chunk) -> str:
    """
    Extract human-readable title from chunk metadata.

    For PDF: Use first 50 chars of content or filename
    For MSG: Use email subject
    """
```

---

#### **File**: `backend/rag/orchestrator.py`
**Responsibility**: High-level RAG pipeline orchestrator (indexing + querying).

**Exported Functions**:
```python
class RAGOrchestrator:
    """Main RAG pipeline orchestrator."""

    def __init__(self):
        """Initialize all RAG components."""
        self.embedding_service = EmbeddingService()
        self.vector_store = ChromaVectorStore()
        self.retriever = RAGRetriever(self.vector_store, self.embedding_service)

    async def index_corpus(self, paths: List[str]) -> dict:
        """
        Index all documents from given paths.

        Process:
        1. Load documents from all paths
        2. Chunk each document
        3. Generate embeddings for all chunks
        4. Add to vector store
        5. Return statistics

        Args:
            paths: List of directory paths

        Returns:
            Stats dict: {
                "documents_processed": int,
                "chunks_created": int,
                "time_elapsed_seconds": float
            }
        """

    async def query(
        self,
        query: str,
        model: str,
        tags: Optional[str] = None,
        top_k: int = DEFAULT_TOP_K
    ) -> dict:
        """
        Query RAG system and generate answer.

        Process:
        1. Retrieve relevant chunks
        2. Format context with citations
        3. Call LLM with context
        4. Return answer + sources

        Args:
            query: User question
            model: LLM model to use
            tags: Optional tags
            top_k: Number of chunks to retrieve

        Returns:
            Response dict: {
                "answer": str,
                "sources": List[dict],  # {filename, date, snippet, citation}
                "retrieval_time_ms": int,
                "generation_time_ms": int
            }
        """

    def get_status(self) -> dict:
        """
        Get RAG system status.

        Returns:
            Status dict: {
                "indexed_documents": int,
                "indexed_chunks": int,
                "embedding_model": str,
                "vector_store_size_mb": float
            }
        """
```

**Dependencies**:
- `time` for timing
- `backend.llm.local` for LLM calls

---

#### **File**: `backend/api/rag_routes.py`
**Responsibility**: FastAPI endpoints for RAG operations.

**Exported Routes**:
```python
@router.post("/rag/index")
async def index_documents(request: IndexRequest) -> IndexResponse:
    """
    Trigger document indexing.

    Request:
        {
            "paths": ["/path/to/research1", "/path/to/research2"]
        }

    Response:
        {
            "status": "success",
            "documents_processed": 150,
            "chunks_created": 3420,
            "time_elapsed_seconds": 45.2
        }
    """

@router.post("/rag/query")
async def query_rag(request: RAGQueryRequest) -> RAGQueryResponse:
    """
    Query RAG system.

    Request:
        {
            "query": "What are the top trade ideas for 2025?",
            "model": "llama3.1:8b",
            "tags": "Markets, Equities",
            "top_k": 10
        }

    Response:
        {
            "answer": "Based on research...",
            "sources": [
                {
                    "filename": "Goldman_Report.pdf",
                    "date": "2025-10-15",
                    "snippet": "...",
                    "citation": "[Goldman_Report.pdf, 2025-10-15, Global Strategy]"
                }
            ],
            "retrieval_time_ms": 120,
            "generation_time_ms": 2340
        }
    """

@router.get("/rag/status")
async def get_rag_status() -> RAGStatusResponse:
    """
    Get RAG system status.

    Response:
        {
            "indexed_documents": 150,
            "indexed_chunks": 3420,
            "embedding_model": "all-MiniLM-L6-v2",
            "vector_store_size_mb": 12.3
        }
    """
```

**Pydantic Models**:
```python
class IndexRequest(BaseModel):
    paths: List[str]

class IndexResponse(BaseModel):
    status: str
    documents_processed: int
    chunks_created: int
    time_elapsed_seconds: float

class RAGQueryRequest(BaseModel):
    query: str
    model: str
    tags: Optional[str] = None
    top_k: int = 10

class RAGQueryResponse(BaseModel):
    answer: str
    sources: List[dict]
    retrieval_time_ms: int
    generation_time_ms: int

class RAGStatusResponse(BaseModel):
    indexed_documents: int
    indexed_chunks: int
    embedding_model: str
    vector_store_size_mb: float
```

---

#### **File**: `backend/main.py` (MODIFICATIONS)
**Changes**:
1. Import RAG routes: `from api.rag_routes import router as rag_router`
2. Include router: `app.include_router(rag_router, prefix="/api", tags=["rag"])`
3. Initialize RAG orchestrator in lifespan:
   ```python
   @asynccontextmanager
   async def lifespan(app: FastAPI):
       # Existing LLM client initialization
       cloud_client = CloudLLMClient()
       local_client = LocalLLMClient()

       # NEW: Initialize RAG orchestrator
       rag_orchestrator = RAGOrchestrator()
       app.state.rag = rag_orchestrator

       yield
   ```

---

### 2.3 Frontend Structure

```
src/
├── components/
│   ├── rag/                        # NEW: RAG-specific components
│   │   ├── RAGModelInfoBox.tsx     # Static Ollama model recommendations
│   │   ├── RAGQueryPanel.tsx       # Query input + model selector + results
│   │   └── RAGSourceList.tsx       # Display retrieved sources
│   │
│   ├── InputPanel.tsx              # EXISTING: No changes
│   ├── OutputPanel.tsx             # EXISTING: No changes
│   └── ui/                         # EXISTING: shadcn/ui components
│
├── pages/
│   ├── Index.tsx                   # EXISTING: Investment explanation page
│   └── RAGPage.tsx                 # NEW: RAG query page
│
├── lib/
│   └── api.ts                      # MODIFY: Add RAG endpoints
│
└── hooks/
    └── useRAGQuery.tsx             # NEW: Hook for RAG query logic
```

---

### 2.4 Frontend File Specifications

#### **File**: `src/components/rag/RAGModelInfoBox.tsx`
**Responsibility**: Static panel with Ollama model recommendations.

**Component Signature**:
```typescript
export function RAGModelInfoBox(): JSX.Element
```

**Props**: None (static content)

**Content**:
```typescript
const MODEL_RECOMMENDATIONS = [
  {
    name: "llama3.1:8b",
    useCase: "General research queries, balanced speed/quality",
    recommended: true
  },
  {
    name: "llama3.1:70b",
    useCase: "Complex analysis, best quality (requires GPU)",
    recommended: false
  },
  {
    name: "phi3:medium",
    useCase: "Quick summaries, fast on CPU",
    recommended: false
  }
];
```

**UI**:
- Card layout with border
- List of models with icon badges
- Highlight recommended model
- Tooltip explaining "recommended"

---

#### **File**: `src/components/rag/RAGQueryPanel.tsx`
**Responsibility**: Main RAG query interface.

**Component Signature**:
```typescript
interface RAGQueryPanelProps {
  onQuerySubmit: (query: string, model: string) => void;
  isLoading: boolean;
  answer: string | null;
  sources: RAGSource[] | null;
  error: string | null;
}

export function RAGQueryPanel(props: RAGQueryPanelProps): JSX.Element
```

**State**:
```typescript
const [query, setQuery] = useState('');
const [selectedModel, setSelectedModel] = useState('llama3.1:8b');
```

**UI Elements**:
- Textarea for query input
- Select dropdown for model choice
- Submit button with loading state
- Answer display area
- RAGSourceList component for sources

---

#### **File**: `src/components/rag/RAGSourceList.tsx`
**Responsibility**: Display retrieved sources with metadata.

**Component Signature**:
```typescript
interface RAGSource {
  filename: string;
  date: string;
  snippet: string;
  citation: string;
}

interface RAGSourceListProps {
  sources: RAGSource[];
}

export function RAGSourceList({ sources }: RAGSourceListProps): JSX.Element
```

**UI**:
- Accordion or list of source cards
- Each card shows: filename, date, snippet (truncated), citation
- Copy citation button
- Expand/collapse for long snippets

---

#### **File**: `src/pages/RAGPage.tsx`
**Responsibility**: RAG page layout and state management.

**Component Signature**:
```typescript
export default function RAGPage(): JSX.Element
```

**State**:
```typescript
const [answer, setAnswer] = useState<string | null>(null);
const [sources, setSources] = useState<RAGSource[] | null>(null);
const [isLoading, setIsLoading] = useState(false);
const [error, setError] = useState<string | null>(null);
```

**Handler**:
```typescript
const handleQuerySubmit = async (query: string, model: string) => {
  setIsLoading(true);
  setError(null);

  try {
    const response = await fetchRAGQuery({ query, model });
    setAnswer(response.answer);
    setSources(response.sources);
  } catch (err) {
    setError(err.message);
  } finally {
    setIsLoading(false);
  }
};
```

**Layout**:
```tsx
<div className="min-h-screen bg-background">
  <header>RAG Query Interface</header>
  <main className="container mx-auto px-4 py-8">
    <RAGModelInfoBox />
    <RAGQueryPanel
      onQuerySubmit={handleQuerySubmit}
      isLoading={isLoading}
      answer={answer}
      sources={sources}
      error={error}
    />
  </main>
</div>
```

---

#### **File**: `src/lib/api.ts` (MODIFICATIONS)
**Add Interfaces**:
```typescript
export interface RAGQueryRequest {
  query: string;
  model: string;
  tags?: string;
  top_k?: number;
}

export interface RAGQueryResponse {
  answer: string;
  sources: RAGSource[];
  retrieval_time_ms: number;
  generation_time_ms: number;
}

export interface RAGSource {
  filename: string;
  date: string;
  snippet: string;
  citation: string;
}

export interface IndexRequest {
  paths: string[];
}

export interface IndexResponse {
  status: string;
  documents_processed: number;
  chunks_created: number;
  time_elapsed_seconds: number;
}
```

**Add Functions**:
```typescript
export async function fetchRAGQuery(request: RAGQueryRequest): Promise<RAGQueryResponse> {
  const response = await fetch(`${API_BASE}/api/rag/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'RAG query failed');
  }

  return response.json();
}

export async function fetchIndexDocuments(paths: string[]): Promise<IndexResponse> {
  const response = await fetch(`${API_BASE}/api/rag/index`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Indexing failed');
  }

  return response.json();
}
```

---

#### **File**: `src/hooks/useRAGQuery.tsx`
**Responsibility**: Custom hook for RAG query logic (optional convenience).

**Hook Signature**:
```typescript
interface UseRAGQueryResult {
  query: (q: string, model: string) => Promise<void>;
  answer: string | null;
  sources: RAGSource[] | null;
  isLoading: boolean;
  error: string | null;
}

export function useRAGQuery(): UseRAGQueryResult
```

**Implementation**:
```typescript
export function useRAGQuery() {
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState<RAGSource[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = async (q: string, model: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetchRAGQuery({ query: q, model });
      setAnswer(response.answer);
      setSources(response.sources);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Query failed');
    } finally {
      setIsLoading(false);
    }
  };

  return { query, answer, sources, isLoading, error };
}
```

---

## 3. Step-by-Step Implementation Phases

### **Phase 1: Environment Setup & Dependencies**

**Goal**: Install all required Python libraries and verify they work.

**Files to Modify**:
- `backend/requirements.txt`

**Tasks**:
1. Uncomment/add these dependencies in `requirements.txt`:
   ```
   chromadb>=0.4.22
   sentence-transformers>=2.2.0
   PyMuPDF>=1.23.0
   extract-msg>=0.45.0
   python-docx>=1.0.0
   openpyxl>=3.1.0
   pandas>=2.0.0
   nltk>=3.8.0
   numpy>=1.24.0
   ```

2. Run installation:
   ```bash
   cd backend
   pip install -r requirements.txt
   ```

3. **NLTK data is now auto-downloaded**: The `backend/rag/chunking.py` module automatically downloads required NLTK resources (`punkt` and `punkt_tab`) on first import. If automatic download fails due to network issues or permissions, the backend will log a clear error message with manual installation instructions:
   ```bash
   python -m nltk.downloader punkt punkt_tab
   ```

**Acceptance Criteria**:
- ✅ All dependencies install without errors
- ✅ Can import: `import chromadb`, `from sentence_transformers import SentenceTransformer`
- ✅ Can import: `import fitz` (PyMuPDF), `import extract_msg`, `import docx`
- ✅ NLTK resources are automatically verified and downloaded at backend startup
- ✅ NLTK punkt tokenizer available

---

### **Phase 2: RAG Configuration & Data Models**

**Goal**: Define all configuration constants and dataclasses.

**Files to Create**:
- `backend/rag/__init__.py`
- `backend/rag/config.py`
- `backend/rag/models.py`

**Tasks**:

1. **Create** `backend/rag/__init__.py`:
   ```python
   """RAG pipeline for investment research assistant."""
   from .orchestrator import RAGOrchestrator

   __all__ = ["RAGOrchestrator"]
   ```

2. **Create** `backend/rag/config.py` with all constants from section 2.2.

3. **Create** `backend/rag/models.py` with all dataclasses from section 2.2:
   - `RawDocument`
   - `ParsedEmail`
   - `Chunk`
   - `RetrievedChunk`
   - `RetrievalResult`

**Acceptance Criteria**:
- ✅ Can import: `from backend.rag.config import CHUNK_SIZE, EMBEDDING_MODEL`
- ✅ Can import: `from backend.rag.models import RawDocument, Chunk`
- ✅ Can instantiate: `doc = RawDocument(content="test", source_path="/test.pdf", filename="test.pdf", doc_type="pdf")`

---

### **Phase 3: Bloomberg Email Parsing**

**Goal**: Implement MSG parsing with Topics extraction.

**Files to Create**:
- `backend/rag/email_parsing.py`

**Tasks**:

1. **Create** `backend/rag/email_parsing.py` and implement:

   a. `extract_topics_from_body(body: str) -> List[str]`:
      - Search for markers: "Topics:", "TOPICS:", "Subject Tags:"
      - Extract text after marker until end of email or next section
      - Handle bullet-list format (`• Keyword1`) and comma-separated format
      - Clean and normalize: strip whitespace, lowercase
      - Return empty list if no topics found

   b. `parse_bloomberg_msg(path: str) -> ParsedEmail`:
      - Use `extract_msg.Message(path)` to load MSG
      - Extract: `subject`, `sender`, `date` (convert to datetime)
      - Get body: `msg.body` (plain text)
      - Call `extract_topics_from_body(msg.body)`
      - Return `ParsedEmail` dataclass

**Implementation Example**:
```python
import extract_msg
import re
from datetime import datetime
from typing import List
from .models import ParsedEmail
from .config import TOPICS_KEYWORDS

def extract_topics_from_body(body: str) -> List[str]:
    for marker in TOPICS_KEYWORDS:
        # Case-insensitive search
        pattern = re.compile(rf"{re.escape(marker)}\s*(.*)", re.IGNORECASE | re.DOTALL)
        match = pattern.search(body)
        if match:
            topics_section = match.group(1)
            # Stop at next section header (e.g., "Disclaimer:", "---")
            topics_section = re.split(r'\n\s*\n|Disclaimer:|---', topics_section)[0]

            # Handle bullet format
            if '•' in topics_section or '-' in topics_section:
                topics = re.findall(r'[•\-]\s*([^\n•\-]+)', topics_section)
            else:
                # Comma-separated
                topics = [t.strip() for t in topics_section.split(',')]

            return [t.strip().lower() for t in topics if t.strip()]

    return []

def parse_bloomberg_msg(path: str) -> ParsedEmail:
    msg = extract_msg.Message(path)

    # Extract metadata
    subject = msg.subject or "No Subject"
    sender = msg.sender or "Unknown"
    sent_at = msg.date  # Already datetime object
    body = msg.body or ""

    # Extract topics
    topics = extract_topics_from_body(body)

    return ParsedEmail(
        subject=subject,
        sender=sender,
        sent_at=sent_at,
        body=body,
        topics=topics,
        raw_text=body,
        source_path=path
    )
```

**Acceptance Criteria**:
- ✅ Can parse sample Bloomberg MSG file from `src/research_context/`
- ✅ Topics extracted correctly (verify with print statement)
- ✅ Handles MSG files without topics (returns empty list, no error)

**Test**:
```python
# Run in Python REPL
from backend.rag.email_parsing import parse_bloomberg_msg
email = parse_bloomberg_msg("src/research_context/Dollar Faces Further Strain.msg")
print(email.subject)
print(email.topics)  # Should contain extracted keywords
```

---

### **Phase 4: Document Loading (Multi-Format)**

**Goal**: Load PDFs, TXT, MD, CSV, XLSX, DOCX, DOC, MSG into `RawDocument` objects.

**Files to Create**:
- `backend/rag/document_loaders.py`

**Tasks**:

1. **Create** `backend/rag/document_loaders.py` and implement:

   a. `load_pdf(path: str) -> RawDocument`:
      ```python
      import fitz  # PyMuPDF

      def load_pdf(path: str) -> RawDocument:
          doc = fitz.open(path)
          text = ""
          for page in doc:
              text += page.get_text()

          created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

          return RawDocument(
              content=text,
              source_path=path,
              filename=Path(path).name,
              doc_type="pdf",
              created_at=created_at
          )
      ```

   b. `load_txt(path: str) -> RawDocument`:
      ```python
      def load_txt(path: str) -> RawDocument:
          with open(path, 'r', encoding='utf-8', errors='ignore') as f:
              text = f.read()

          created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

          return RawDocument(
              content=text,
              source_path=path,
              filename=Path(path).name,
              doc_type="txt",
              created_at=created_at
          )
      ```

   c. `load_md(path: str) -> RawDocument`:
      - Same as `load_txt()` but `doc_type="md"`

   d. `load_csv(path: str) -> RawDocument`:
      ```python
      import pandas as pd

      def load_csv(path: str) -> RawDocument:
          df = pd.read_csv(path)
          text = df.to_string()  # Convert to text representation

          created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

          return RawDocument(
              content=text,
              source_path=path,
              filename=Path(path).name,
              doc_type="csv",
              created_at=created_at
          )
      ```

   e. `load_excel(path: str) -> RawDocument`:
      ```python
      def load_excel(path: str) -> RawDocument:
          df = pd.read_excel(path)
          text = df.to_string()

          created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

          return RawDocument(
              content=text,
              source_path=path,
              filename=Path(path).name,
              doc_type="xlsx",
              created_at=created_at
          )
      ```

   f. `load_docx(path: str) -> RawDocument`:
      ```python
      from docx import Document

      def load_docx(path: str) -> RawDocument:
          doc = Document(path)
          text = "\n".join([para.text for para in doc.paragraphs])

          created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

          return RawDocument(
              content=text,
              source_path=path,
              filename=Path(path).name,
              doc_type="docx",
              created_at=created_at
          )
      ```

   g. `load_msg(path: str) -> RawDocument`:
      ```python
      from .email_parsing import parse_bloomberg_msg

      def load_msg(path: str) -> RawDocument:
          parsed_email = parse_bloomberg_msg(path)

          return RawDocument(
              content=parsed_email.body,
              source_path=path,
              filename=Path(path).name,
              doc_type="msg",
              created_at=parsed_email.sent_at,
              metadata={
                  "subject": parsed_email.subject,
                  "sender": parsed_email.sender,
                  "topics": parsed_email.topics
              }
          )
      ```

   h. `load_documents_from_paths(paths: List[str]) -> List[RawDocument]`:
      ```python
      from pathlib import Path

      LOADERS = {
          '.pdf': load_pdf,
          '.txt': load_txt,
          '.md': load_md,
          '.csv': load_csv,
          '.xls': load_excel,
          '.xlsx': load_excel,
          '.docx': load_docx,
          '.msg': load_msg
      }

      def load_documents_from_paths(paths: List[str]) -> List[RawDocument]:
          documents = []

          for dir_path in paths:
              path_obj = Path(dir_path)
              if not path_obj.exists():
                  raise ValueError(f"Path does not exist: {dir_path}")

              # Recursively find all supported files
              for ext, loader in LOADERS.items():
                  for file_path in path_obj.rglob(f"*{ext}"):
                      try:
                          doc = loader(str(file_path))
                          documents.append(doc)
                          print(f"Loaded: {file_path.name}")
                      except Exception as e:
                          print(f"Failed to load {file_path}: {e}")

          return documents
      ```

**Acceptance Criteria**:
- ✅ Can load sample PDF from `src/research_context/GLOBAL STRATEGY PAPER.pdf`
- ✅ Can load sample MSG from `src/research_context/Dollar Faces Further Strain.msg`
- ✅ PDF text extraction works (verify first 100 chars)
- ✅ MSG metadata preserved in `RawDocument.metadata` (topics, subject, sender)
- ✅ `load_documents_from_paths([path])` returns list of documents

**Test**:
```python
from backend.rag.document_loaders import load_documents_from_paths
docs = load_documents_from_paths(["src/research_context"])
print(f"Loaded {len(docs)} documents")
for doc in docs:
    print(f"{doc.filename} ({doc.doc_type}): {len(doc.content)} chars")
```

---

### **Phase 5: Text Chunking with Metadata Preservation**

**Goal**: Split documents into overlapping chunks while preserving all metadata.

**Files to Create**:
- `backend/rag/chunking.py`

**Tasks**:

1. **Create** `backend/rag/chunking.py` and implement:

   a. `chunk_text(text: str, chunk_size: int, overlap: int) -> List[str]`:
      ```python
      import nltk

      def chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> List[str]:
          # Split into sentences
          sentences = nltk.sent_tokenize(text)

          chunks = []
          current_chunk = ""

          for sentence in sentences:
              # If adding this sentence exceeds chunk size, save current chunk
              if len(current_chunk) + len(sentence) > chunk_size and current_chunk:
                  chunks.append(current_chunk.strip())

                  # Start new chunk with overlap
                  # Keep last N characters from previous chunk
                  current_chunk = current_chunk[-overlap:] + " " + sentence
              else:
                  current_chunk += " " + sentence

          # Add final chunk
          if current_chunk:
              chunks.append(current_chunk.strip())

          return chunks
      ```

   b. `chunk_document(doc: RawDocument) -> List[Chunk]`:
      ```python
      from .models import RawDocument, Chunk
      from .config import CHUNK_SIZE, CHUNK_OVERLAP

      def chunk_document(doc: RawDocument) -> List[Chunk]:
          text_chunks = chunk_text(doc.content, CHUNK_SIZE, CHUNK_OVERLAP)

          chunks = []
          for idx, text in enumerate(text_chunks):
              chunk = Chunk(
                  text=text,
                  source_path=doc.source_path,
                  filename=doc.filename,
                  doc_type=doc.doc_type,
                  chunk_index=idx,
                  created_at=doc.created_at,
                  topics=doc.metadata.get("topics", []) if doc.doc_type == "msg" else []
              )
              chunks.append(chunk)

          return chunks
      ```

**Acceptance Criteria**:
- ✅ Can chunk a sample document: `chunks = chunk_document(doc)`
- ✅ Chunks are ~800 chars with 100-char overlap
- ✅ Metadata preserved: `chunks[0].topics` contains email topics (if MSG)
- ✅ `chunk_index` increments correctly (0, 1, 2, ...)

**Test**:
```python
from backend.rag.chunking import chunk_document
from backend.rag.document_loaders import load_msg

doc = load_msg("src/research_context/Dollar Faces Further Strain.msg")
chunks = chunk_document(doc)
print(f"Document split into {len(chunks)} chunks")
print(f"First chunk: {chunks[0].text[:100]}...")
print(f"Topics: {chunks[0].topics}")
```

---

### **Phase 6: Embedding Generation**

**Goal**: Generate embeddings using sentence-transformers.

**Files to Create**:
- `backend/rag/embeddings.py`

**Tasks**:

1. **Create** `backend/rag/embeddings.py` and implement:

   ```python
   from sentence_transformers import SentenceTransformer
   import numpy as np
   from typing import List
   from .config import EMBEDDING_MODEL, EMBEDDING_BATCH_SIZE

   class EmbeddingService:
       """Wrapper for sentence-transformers embedding model."""

       _instance = None  # Singleton

       def __new__(cls):
           if cls._instance is None:
               cls._instance = super().__new__(cls)
               cls._instance.model = SentenceTransformer(EMBEDDING_MODEL)
               print(f"Loaded embedding model: {EMBEDDING_MODEL}")
           return cls._instance

       def encode_batch(self, texts: List[str]) -> np.ndarray:
           """Generate embeddings for batch of texts."""
           embeddings = self.model.encode(
               texts,
               batch_size=EMBEDDING_BATCH_SIZE,
               show_progress_bar=True,
               normalize_embeddings=True  # For cosine similarity
           )
           return embeddings

       def encode_single(self, text: str) -> List[float]:
           """Generate embedding for single text."""
           embedding = self.model.encode(
               [text],
               normalize_embeddings=True
           )[0]
           return embedding.tolist()
   ```

**Acceptance Criteria**:
- ✅ Can instantiate: `service = EmbeddingService()`
- ✅ Model loads successfully (may take 1-2 minutes first time)
- ✅ Can encode sample text: `emb = service.encode_single("test query")`
- ✅ Embedding is 384-dimensional vector: `len(emb) == 384`
- ✅ Singleton pattern works (same model instance reused)

**Test**:
```python
from backend.rag.embeddings import EmbeddingService

service = EmbeddingService()
emb = service.encode_single("What are the top trade ideas for 2025?")
print(f"Embedding dimension: {len(emb)}")
print(f"First 5 values: {emb[:5]}")
```

---

### **Phase 7: ChromaDB Vector Store**

**Goal**: Store and retrieve chunks with embeddings in ChromaDB.

**Files to Create**:
- `backend/rag/vector_store.py`

**Tasks**:

1. **Create** `backend/rag/vector_store.py` and implement:

   ```python
   import chromadb
   from chromadb.config import Settings
   from typing import List, Optional, Tuple
   from .models import Chunk
   from .config import CHROMA_PERSIST_DIR, COLLECTION_NAME

   class ChromaVectorStore:
       """ChromaDB wrapper for vector storage and retrieval."""

       def __init__(self, persist_dir: str = CHROMA_PERSIST_DIR):
           self.client = chromadb.PersistentClient(
               path=persist_dir,
               settings=Settings(anonymized_telemetry=False)
           )
           self.collection = self.client.get_or_create_collection(
               name=COLLECTION_NAME,
               metadata={"hnsw:space": "cosine"}  # Cosine similarity
           )
           print(f"ChromaDB initialized at {persist_dir}")

       def add_chunks(self, chunks: List[Chunk]) -> int:
           """Add chunks with embeddings to vector store."""
           if not chunks:
               return 0

           # Validate embeddings
           if any(c.embedding is None for c in chunks):
               raise ValueError("All chunks must have embeddings")

           # Prepare data
           ids = [f"{c.source_path}::{c.chunk_index}" for c in chunks]
           embeddings = [c.embedding for c in chunks]
           documents = [c.text for c in chunks]
           metadatas = [
               {
                   "source_path": c.source_path,
                   "filename": c.filename,
                   "doc_type": c.doc_type,
                   "chunk_index": c.chunk_index,
                   "created_at": c.created_at.isoformat() if c.created_at else None,
                   "topics": ",".join(c.topics) if c.topics else ""
               }
               for c in chunks
           ]

           # Add to ChromaDB
           self.collection.add(
               ids=ids,
               embeddings=embeddings,
               documents=documents,
               metadatas=metadatas
           )

           return len(chunks)

       def search(
           self,
           query_embedding: List[float],
           top_k: int = 10,
           filter_metadata: Optional[dict] = None
       ) -> List[Tuple[Chunk, float]]:
           """Search for similar chunks."""
           results = self.collection.query(
               query_embeddings=[query_embedding],
               n_results=top_k,
               where=filter_metadata
           )

           # Convert to Chunk objects
           chunks_with_scores = []
           for i in range(len(results['ids'][0])):
               metadata = results['metadatas'][0][i]

               # Parse created_at back to datetime
               from datetime import datetime
               created_at = datetime.fromisoformat(metadata['created_at']) if metadata['created_at'] else None

               chunk = Chunk(
                   text=results['documents'][0][i],
                   source_path=metadata['source_path'],
                   filename=metadata['filename'],
                   doc_type=metadata['doc_type'],
                   chunk_index=metadata['chunk_index'],
                   created_at=created_at,
                   topics=metadata['topics'].split(',') if metadata['topics'] else []
               )

               # Similarity score (ChromaDB returns distance, convert to similarity)
               similarity = 1 - results['distances'][0][i]  # Assuming cosine distance

               chunks_with_scores.append((chunk, similarity))

           return chunks_with_scores

       def get_stats(self) -> dict:
           """Get database statistics."""
           count = self.collection.count()
           return {
               "total_chunks": count,
               "collection_name": COLLECTION_NAME,
               "persist_dir": CHROMA_PERSIST_DIR
           }

       def clear(self) -> None:
           """Clear all data from collection."""
           self.client.delete_collection(COLLECTION_NAME)
           self.collection = self.client.create_collection(
               name=COLLECTION_NAME,
               metadata={"hnsw:space": "cosine"}
           )
   ```

**Acceptance Criteria**:
- ✅ Can initialize: `store = ChromaVectorStore()`
- ✅ ChromaDB creates `./chroma_data/` directory
- ✅ Can add chunks with embeddings
- ✅ Can search with query embedding
- ✅ Results include similarity scores (0-1 range)

**Test**:
```python
from backend.rag.vector_store import ChromaVectorStore
from backend.rag.embeddings import EmbeddingService
from backend.rag.chunking import chunk_document
from backend.rag.document_loaders import load_msg

# Load, chunk, embed
doc = load_msg("src/research_context/Dollar Faces Further Strain.msg")
chunks = chunk_document(doc)

service = EmbeddingService()
embeddings = service.encode_batch([c.text for c in chunks])
for chunk, emb in zip(chunks, embeddings):
    chunk.embedding = emb.tolist()

# Store
store = ChromaVectorStore()
store.add_chunks(chunks)

# Search
query_emb = service.encode_single("dollar weakness")
results = store.search(query_emb, top_k=3)

for chunk, score in results:
    print(f"Score: {score:.3f}, File: {chunk.filename}")
    print(f"Text: {chunk.text[:100]}...")
```

---

### **Phase 8: High-Level Retriever with Hybrid Search**

**Goal**: Implement retrieval with 70% relevance / 30% recency weighting and citation formatting.

**Files to Create**:
- `backend/rag/citation_formatter.py`
- `backend/rag/retrieval.py`

**Tasks**:

1. **Create** `backend/rag/citation_formatter.py`:

   ```python
   from .models import Chunk

   def format_citation(chunk: Chunk) -> str:
       """Format chunk into citation string."""
       date_str = chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown Date"

       # Extract document title
       if chunk.doc_type == "msg":
           # For emails, use subject if available in metadata (not stored in Chunk directly)
           title = chunk.filename.replace(".msg", "")
       else:
           # For PDFs, use filename without extension
           title = chunk.filename.replace(".pdf", "").replace(".txt", "").replace(".md", "")

       return f"[{chunk.filename}, {date_str}, {title}]"

   def extract_document_title(chunk: Chunk) -> str:
       """Extract human-readable title from chunk."""
       if chunk.doc_type == "msg":
           return chunk.filename.replace(".msg", "")
       else:
           # Use first 50 chars of content or filename
           title = chunk.text[:50].strip()
           if len(chunk.text) > 50:
               title += "..."
           return title
   ```

2. **Create** `backend/rag/retrieval.py`:

   ```python
   from typing import List, Optional
   from datetime import datetime, timedelta
   from .models import Chunk, RetrievedChunk, RetrievalResult
   from .vector_store import ChromaVectorStore
   from .embeddings import EmbeddingService
   from .citation_formatter import format_citation
   from .config import DEFAULT_TOP_K, RELEVANCE_WEIGHT, RECENCY_WEIGHT, MAX_CONTEXT_LENGTH

   class RAGRetriever:
       """High-level retrieval orchestrator."""

       def __init__(self, vector_store: ChromaVectorStore, embedding_service: EmbeddingService):
           self.vector_store = vector_store
           self.embedding_service = embedding_service

       def retrieve(
           self,
           query: str,
           top_k: int = DEFAULT_TOP_K,
           tags: Optional[str] = None
       ) -> RetrievalResult:
           """Retrieve relevant chunks with hybrid scoring."""

           # Enhance query with tags
           enhanced_query = query
           if tags:
               enhanced_query = f"{query}. Keywords: {tags}"

           # Generate query embedding
           query_embedding = self.embedding_service.encode_single(enhanced_query)

           # Search vector store (get 2x top_k for reranking)
           results = self.vector_store.search(query_embedding, top_k=top_k * 2)

           # Apply recency weighting
           retrieved_chunks = []
           now = datetime.now()

           for chunk, semantic_score in results:
               # Calculate recency score
               if chunk.created_at:
                   days_old = (now - chunk.created_at).days
                   recency_score = max(0.0, 1.0 - (days_old / 365))  # Decay over 1 year
               else:
                   recency_score = 0.5  # Default for unknown dates

               # Hybrid score: 70% semantic + 30% recency
               combined_score = (RELEVANCE_WEIGHT * semantic_score) + (RECENCY_WEIGHT * recency_score)

               retrieved_chunks.append(RetrievedChunk(
                   chunk=chunk,
                   relevance_score=semantic_score,
                   recency_score=recency_score,
                   combined_score=combined_score
               ))

           # Sort by combined score and take top_k
           retrieved_chunks.sort(key=lambda x: x.combined_score, reverse=True)
           retrieved_chunks = retrieved_chunks[:top_k]

           # Deduplicate by source document (keep highest-scoring chunk per document)
           seen_sources = {}
           deduped_chunks = []
           for rc in retrieved_chunks:
               source = rc.chunk.source_path
               if source not in seen_sources or rc.combined_score > seen_sources[source].combined_score:
                   seen_sources[source] = rc

           deduped_chunks = list(seen_sources.values())
           deduped_chunks.sort(key=lambda x: x.combined_score, reverse=True)

           # Format context for LLM
           formatted_context = self.format_context_for_llm(deduped_chunks)

           # Generate citations
           citations = self.generate_citations(deduped_chunks)

           return RetrievalResult(
               chunks=deduped_chunks,
               total_found=len(results),
               query=query,
               formatted_context=formatted_context,
               citations=citations
           )

       def format_context_for_llm(self, chunks: List[RetrievedChunk]) -> str:
           """Format retrieved chunks into LLM prompt context."""
           context_parts = ["**Research Context:**\n"]

           total_chars = 0
           for rc in chunks:
               chunk = rc.chunk

               # Build chunk header
               date_str = chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown"
               header = f"\n[Source: {chunk.filename}, Date: {date_str}"
               if chunk.topics:
                   header += f", Topics: {', '.join(chunk.topics)}"
               header += "]\n"

               chunk_text = header + chunk.text + "\n"

               # Check context length limit
               if total_chars + len(chunk_text) > MAX_CONTEXT_LENGTH:
                   break

               context_parts.append(chunk_text)
               total_chars += len(chunk_text)

           return "\n".join(context_parts)

       def generate_citations(self, chunks: List[RetrievedChunk]) -> List[str]:
           """Generate citation strings for each chunk."""
           return [format_citation(rc.chunk) for rc in chunks]
   ```

**Acceptance Criteria**:
- ✅ Can retrieve with hybrid scoring: `result = retriever.retrieve("dollar weakness")`
- ✅ Scores include both semantic and recency components
- ✅ Deduplication works (max 1 chunk per source document)
- ✅ Formatted context includes source headers with dates and topics
- ✅ Citations formatted correctly: `[filename.msg, 2025-12-04, Title]`

**Test**:
```python
from backend.rag.retrieval import RAGRetriever
from backend.rag.vector_store import ChromaVectorStore
from backend.rag.embeddings import EmbeddingService

store = ChromaVectorStore()
service = EmbeddingService()
retriever = RAGRetriever(store, service)

result = retriever.retrieve("What are the risks to the dollar?", top_k=5)

print(f"Found {len(result.chunks)} chunks")
print(f"\nFormatted context:\n{result.formatted_context[:500]}...")
print(f"\nCitations:")
for citation in result.citations:
    print(f"  {citation}")
```

---

### **Phase 9: RAG Orchestrator**

**Goal**: Create high-level orchestrator for indexing and querying.

**Files to Create**:
- `backend/rag/orchestrator.py`

**Tasks**:

1. **Create** `backend/rag/orchestrator.py`:

   ```python
   import time
   from typing import List, Optional
   from .models import RetrievalResult
   from .document_loaders import load_documents_from_paths
   from .chunking import chunk_document
   from .embeddings import EmbeddingService
   from .vector_store import ChromaVectorStore
   from .retrieval import RAGRetriever
   from .config import DEFAULT_TOP_K
   from backend.llm.local import LocalLLMClient

   class RAGOrchestrator:
       """Main RAG pipeline orchestrator."""

       def __init__(self):
           print("Initializing RAG components...")
           self.embedding_service = EmbeddingService()
           self.vector_store = ChromaVectorStore()
           self.retriever = RAGRetriever(self.vector_store, self.embedding_service)
           self.llm_client = LocalLLMClient()
           print("RAG orchestrator ready")

       async def index_corpus(self, paths: List[str]) -> dict:
           """Index all documents from given paths."""
           start_time = time.time()

           # Load documents
           print(f"Loading documents from {len(paths)} paths...")
           documents = load_documents_from_paths(paths)
           print(f"Loaded {len(documents)} documents")

           # Chunk documents
           print("Chunking documents...")
           all_chunks = []
           for doc in documents:
               chunks = chunk_document(doc)
               all_chunks.extend(chunks)
           print(f"Created {len(all_chunks)} chunks")

           # Generate embeddings
           print("Generating embeddings...")
           texts = [c.text for c in all_chunks]
           embeddings = self.embedding_service.encode_batch(texts)
           for chunk, emb in zip(all_chunks, embeddings):
               chunk.embedding = emb.tolist()

           # Add to vector store
           print("Adding to vector store...")
           self.vector_store.add_chunks(all_chunks)

           elapsed = time.time() - start_time

           return {
               "documents_processed": len(documents),
               "chunks_created": len(all_chunks),
               "time_elapsed_seconds": round(elapsed, 2)
           }

       async def query(
           self,
           query: str,
           model: str,
           tags: Optional[str] = None,
           top_k: int = DEFAULT_TOP_K
       ) -> dict:
           """Query RAG system and generate answer."""

           # Retrieve relevant chunks
           retrieval_start = time.time()
           result = self.retriever.retrieve(query, top_k=top_k, tags=tags)
           retrieval_time_ms = int((time.time() - retrieval_start) * 1000)

           # Call LLM with context
           generation_start = time.time()

           # Format context chunks for LLM
           context_chunks = [rc.chunk.text for rc in result.chunks]

           llm_response = await self.llm_client.generate_explanation(
               description=query,
               tags=tags,
               context_chunks=context_chunks,
               model=model,
               use_custom_prompt=True  # Use custom prompt mode for RAG queries
           )

           generation_time_ms = int((time.time() - generation_start) * 1000)

           # Format sources
           sources = []
           for rc in result.chunks:
               chunk = rc.chunk
               sources.append({
                   "filename": chunk.filename,
                   "date": chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown",
                   "snippet": chunk.text[:200] + "..." if len(chunk.text) > 200 else chunk.text,
                   "citation": result.citations[result.chunks.index(rc)]
               })

           return {
               "answer": llm_response.content,
               "sources": sources,
               "retrieval_time_ms": retrieval_time_ms,
               "generation_time_ms": generation_time_ms
           }

       def get_status(self) -> dict:
           """Get RAG system status."""
           stats = self.vector_store.get_stats()

           return {
               "indexed_documents": "N/A",  # Would need separate tracking
               "indexed_chunks": stats["total_chunks"],
               "embedding_model": "all-MiniLM-L6-v2",
               "vector_store_size_mb": 0.0  # Placeholder
           }
   ```

**Acceptance Criteria**:
- ✅ Can initialize: `rag = RAGOrchestrator()`
- ✅ Can index corpus: `stats = await rag.index_corpus(["src/research_context"])`
- ✅ Can query: `response = await rag.query("What are dollar risks?", "llama3.1:8b")`
- ✅ Response includes answer, sources, and timing metadata

---

### **Phase 10: Backend API Routes**

**Goal**: Expose RAG functionality via FastAPI endpoints.

**Files to Create**:
- `backend/api/__init__.py`
- `backend/api/rag_routes.py`

**Files to Modify**:
- `backend/main.py`

**Tasks**:

1. **Create** `backend/api/__init__.py`:
   ```python
   """API route modules."""
   ```

2. **Create** `backend/api/rag_routes.py`:

   ```python
   from fastapi import APIRouter, HTTPException, Request
   from pydantic import BaseModel, Field
   from typing import List, Optional

   router = APIRouter()

   # Request/Response models
   class IndexRequest(BaseModel):
       paths: List[str] = Field(..., description="List of directory paths to index")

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

   class RAGQueryResponse(BaseModel):
       answer: str
       sources: List[dict]
       retrieval_time_ms: int
       generation_time_ms: int

   class RAGStatusResponse(BaseModel):
       indexed_documents: str
       indexed_chunks: int
       embedding_model: str
       vector_store_size_mb: float


   @router.post("/rag/index", response_model=IndexResponse)
   async def index_documents(request: IndexRequest, app_request: Request):
       """Trigger document indexing."""
       rag = app_request.app.state.rag

       try:
           result = await rag.index_corpus(request.paths)
           return IndexResponse(
               status="success",
               **result
           )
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
               top_k=request.top_k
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
   ```

3. **Modify** `backend/main.py`:

   Add imports at top:
   ```python
   from api.rag_routes import router as rag_router
   from rag.orchestrator import RAGOrchestrator
   ```

   Modify lifespan to initialize RAG:
   ```python
   @asynccontextmanager
   async def lifespan(app: FastAPI):
       # Existing LLM initialization
       cloud_client = CloudLLMClient()
       local_client = LocalLLMClient()

       # NEW: Initialize RAG orchestrator
       rag_orchestrator = RAGOrchestrator()
       app.state.rag = rag_orchestrator

       logger.info("RAG orchestrator initialized")

       # Store clients in app state
       app.state.cloud_llm = cloud_client
       app.state.local_llm = local_client

       yield
   ```

   Include router:
   ```python
   # After existing routes
   app.include_router(rag_router, prefix="/api", tags=["rag"])
   ```

**Acceptance Criteria**:
- ✅ Backend starts without errors
- ✅ Can access API docs: http://localhost:5174/docs
- ✅ RAG endpoints visible: `/api/rag/index`, `/api/rag/query`, `/api/rag/status`
- ✅ Can test indexing via Swagger UI or curl
- ✅ Can test query via Swagger UI or curl

**Test**:
```bash
# Start backend
cd backend
python main.py

# In another terminal:
# Test status
curl http://localhost:5174/api/rag/status

# Test indexing (adjust paths)
curl -X POST http://localhost:5174/api/rag/index \
  -H "Content-Type: application/json" \
  -d '{"paths": ["C:/Users/FlorianKockler/Documents/GitHub/investment-insight-generator/src/research_context"]}'

# Test query
curl -X POST http://localhost:5174/api/rag/query \
  -H "Content-Type: application/json" \
  -d '{"query": "What are the risks to the dollar?", "model": "llama3.1:8b", "top_k": 5}'
```

---

### **Phase 11: Frontend - API Client Extensions**

**Goal**: Add RAG endpoints to frontend API client.

**Files to Modify**:
- `src/lib/api.ts`

**Tasks**:

1. **Add interfaces** to `src/lib/api.ts`:

   ```typescript
   export interface RAGQueryRequest {
     query: string;
     model: string;
     tags?: string;
     top_k?: number;
   }

   export interface RAGQueryResponse {
     answer: string;
     sources: RAGSource[];
     retrieval_time_ms: number;
     generation_time_ms: number;
   }

   export interface RAGSource {
     filename: string;
     date: string;
     snippet: string;
     citation: string;
   }

   export interface IndexRequest {
     paths: string[];
   }

   export interface IndexResponse {
     status: string;
     documents_processed: number;
     chunks_created: number;
     time_elapsed_seconds: number;
   }

   export interface RAGStatusResponse {
     indexed_documents: string;
     indexed_chunks: number;
     embedding_model: string;
     vector_store_size_mb: number;
   }
   ```

2. **Add functions** to `src/lib/api.ts`:

   ```typescript
   export async function fetchRAGQuery(request: RAGQueryRequest): Promise<RAGQueryResponse> {
     const response = await fetch(`${API_BASE}/api/rag/query`, {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify(request),
     });

     if (!response.ok) {
       const errorData = await response.json().catch(() => ({}));
       throw new Error(errorData.detail || 'RAG query failed');
     }

     return response.json();
   }

   export async function fetchIndexDocuments(paths: string[]): Promise<IndexResponse> {
     const response = await fetch(`${API_BASE}/api/rag/index`, {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({ paths }),
     });

     if (!response.ok) {
       const errorData = await response.json().catch(() => ({}));
       throw new Error(errorData.detail || 'Indexing failed');
     }

     return response.json();
   }

   export async function fetchRAGStatus(): Promise<RAGStatusResponse> {
     const response = await fetch(`${API_BASE}/api/rag/status`);

     if (!response.ok) {
       throw new Error('Failed to fetch RAG status');
     }

     return response.json();
   }
   ```

**Acceptance Criteria**:
- ✅ TypeScript compiles without errors
- ✅ Can import functions: `import { fetchRAGQuery } from '@/lib/api'`

---

### **Phase 12: Frontend - RAG Components**

**Goal**: Build RAG UI components.

**Files to Create**:
- `src/components/rag/RAGModelInfoBox.tsx`
- `src/components/rag/RAGSourceList.tsx`
- `src/components/rag/RAGQueryPanel.tsx`

**Tasks**:

1. **Create** `src/components/rag/RAGModelInfoBox.tsx`:

   ```typescript
   import { Card } from '@/components/ui/card';
   import { Badge } from '@/components/ui/badge';
   import { Cpu } from 'lucide-react';

   const MODEL_RECOMMENDATIONS = [
     {
       name: "llama3.1:8b",
       useCase: "General research queries, balanced speed/quality",
       recommended: true
     },
     {
       name: "llama3.1:70b",
       useCase: "Complex analysis, best quality (requires GPU)",
       recommended: false
     },
     {
       name: "phi3:medium",
       useCase: "Quick summaries, fast on CPU",
       recommended: false
     }
   ];

   export function RAGModelInfoBox() {
     return (
       <Card className="p-4 mb-6 bg-muted/30 border-border">
         <div className="flex items-center gap-2 mb-3">
           <Cpu className="h-5 w-5 text-primary" />
           <h3 className="text-sm font-semibold text-foreground">Recommended Ollama Models</h3>
         </div>
         <div className="space-y-2">
           {MODEL_RECOMMENDATIONS.map((model) => (
             <div key={model.name} className="flex items-start gap-2 text-sm">
               <Badge variant={model.recommended ? "default" : "secondary"} className="mt-0.5">
                 {model.name}
               </Badge>
               <span className="text-muted-foreground">{model.useCase}</span>
             </div>
           ))}
         </div>
       </Card>
     );
   }
   ```

2. **Create** `src/components/rag/RAGSourceList.tsx`:

   ```typescript
   import { Card } from '@/components/ui/card';
   import { Button } from '@/components/ui/button';
   import { FileText, Copy, Check } from 'lucide-react';
   import { RAGSource } from '@/lib/api';
   import { useState } from 'react';

   interface RAGSourceListProps {
     sources: RAGSource[];
   }

   export function RAGSourceList({ sources }: RAGSourceListProps) {
     const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

     const handleCopyCitation = async (citation: string, index: number) => {
       await navigator.clipboard.writeText(citation);
       setCopiedIndex(index);
       setTimeout(() => setCopiedIndex(null), 2000);
     };

     if (!sources || sources.length === 0) {
       return null;
     }

     return (
       <div className="mt-4 space-y-2">
         <h4 className="text-sm font-semibold text-foreground">Sources ({sources.length})</h4>
         {sources.map((source, index) => (
           <Card key={index} className="p-3 bg-muted/30 border-border">
             <div className="flex items-start gap-3">
               <FileText className="h-4 w-4 text-muted-foreground mt-0.5" />
               <div className="flex-1 space-y-1">
                 <div className="flex items-center justify-between">
                   <span className="text-sm font-medium text-foreground">{source.filename}</span>
                   <span className="text-xs text-muted-foreground">{source.date}</span>
                 </div>
                 <p className="text-xs text-muted-foreground line-clamp-2">{source.snippet}</p>
                 <div className="flex items-center gap-2 mt-2">
                   <code className="text-xs bg-background px-2 py-1 rounded border border-border">
                     {source.citation}
                   </code>
                   <Button
                     variant="ghost"
                     size="sm"
                     onClick={() => handleCopyCitation(source.citation, index)}
                     className="h-6 px-2"
                   >
                     {copiedIndex === index ? (
                       <Check className="h-3 w-3 text-green-500" />
                     ) : (
                       <Copy className="h-3 w-3" />
                     )}
                   </Button>
                 </div>
               </div>
             </div>
           </Card>
         ))}
       </div>
     );
   }
   ```

3. **Create** `src/components/rag/RAGQueryPanel.tsx`:

   ```typescript
   import { useState } from 'react';
   import { Card } from '@/components/ui/card';
   import { Button } from '@/components/ui/button';
   import { Textarea } from '@/components/ui/textarea';
   import { Label } from '@/components/ui/label';
   import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
   import { Sparkles, Loader2 } from 'lucide-react';
   import { RAGSource } from '@/lib/api';
   import { RAGSourceList } from './RAGSourceList';

   interface RAGQueryPanelProps {
     onQuerySubmit: (query: string, model: string) => void;
     isLoading: boolean;
     answer: string | null;
     sources: RAGSource[] | null;
     error: string | null;
   }

   export function RAGQueryPanel({ onQuerySubmit, isLoading, answer, sources, error }: RAGQueryPanelProps) {
     const [query, setQuery] = useState('');
     const [selectedModel, setSelectedModel] = useState('llama3.1:8b');

     const handleSubmit = () => {
       if (!query.trim()) return;
       onQuerySubmit(query, selectedModel);
     };

     return (
       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         {/* Left: Query Input */}
         <Card className="p-6 bg-card border-border">
           <h2 className="text-lg font-semibold text-foreground mb-4">Query Research Documents</h2>

           <div className="space-y-4">
             <div className="space-y-2">
               <Label htmlFor="query">Your Question</Label>
               <Textarea
                 id="query"
                 placeholder="E.g., What are the top trade ideas for 2025?"
                 value={query}
                 onChange={(e) => setQuery(e.target.value)}
                 className="min-h-[120px] bg-muted/50"
                 disabled={isLoading}
               />
             </div>

             <div className="space-y-2">
               <Label htmlFor="model">Model</Label>
               <Select value={selectedModel} onValueChange={setSelectedModel} disabled={isLoading}>
                 <SelectTrigger className="bg-muted/50">
                   <SelectValue />
                 </SelectTrigger>
                 <SelectContent>
                   <SelectItem value="llama3.1:8b">llama3.1:8b (recommended)</SelectItem>
                   <SelectItem value="llama3.1:70b">llama3.1:70b (best quality)</SelectItem>
                   <SelectItem value="phi3:medium">phi3:medium (fast)</SelectItem>
                 </SelectContent>
               </Select>
             </div>

             <Button
               onClick={handleSubmit}
               disabled={isLoading || !query.trim()}
               className="w-full gap-2"
             >
               {isLoading ? (
                 <>
                   <Loader2 className="h-4 w-4 animate-spin" />
                   Searching & Generating...
                 </>
               ) : (
                 <>
                   <Sparkles className="h-4 w-4" />
                   Submit Query
                 </>
               )}
             </Button>
           </div>
         </Card>

         {/* Right: Answer Display */}
         <Card className="p-6 bg-card border-border">
           <h2 className="text-lg font-semibold text-foreground mb-4">Answer</h2>

           {error && (
             <div className="p-4 rounded-lg bg-destructive/10 border border-destructive text-destructive">
               {error}
             </div>
           )}

           {isLoading && (
             <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
               <Loader2 className="h-10 w-10 animate-spin mb-4 text-primary" />
               <p className="text-sm">Retrieving context and generating answer...</p>
             </div>
           )}

           {answer && !isLoading && (
             <div className="space-y-4">
               <div className="prose prose-sm max-w-none">
                 <p className="text-foreground whitespace-pre-wrap">{answer}</p>
               </div>

               <RAGSourceList sources={sources || []} />
             </div>
           )}

           {!answer && !isLoading && !error && (
             <div className="text-center py-12 text-muted-foreground">
               <p className="text-sm">Submit a query to see results here.</p>
             </div>
           )}
         </Card>
       </div>
     );
   }
   ```

**Acceptance Criteria**:
- ✅ All components compile without TypeScript errors
- ✅ Can import: `import { RAGModelInfoBox } from '@/components/rag/RAGModelInfoBox'`

---

### **Phase 13: Frontend - RAG Page**

**Goal**: Create dedicated RAG query page.

**Files to Create**:
- `src/pages/RAGPage.tsx`

**Files to Modify**:
- `src/App.tsx` (add route)

**Tasks**:

1. **Create** `src/pages/RAGPage.tsx`:

   ```typescript
   import { useState } from 'react';
   import { RAGModelInfoBox } from '@/components/rag/RAGModelInfoBox';
   import { RAGQueryPanel } from '@/components/rag/RAGQueryPanel';
   import { fetchRAGQuery, RAGSource } from '@/lib/api';
   import { FlaskConical } from 'lucide-react';

   export default function RAGPage() {
     const [answer, setAnswer] = useState<string | null>(null);
     const [sources, setSources] = useState<RAGSource[] | null>(null);
     const [isLoading, setIsLoading] = useState(false);
     const [error, setError] = useState<string | null>(null);

     const handleQuerySubmit = async (query: string, model: string) => {
       setIsLoading(true);
       setError(null);
       setAnswer(null);
       setSources(null);

       try {
         const response = await fetchRAGQuery({ query, model });
         setAnswer(response.answer);
         setSources(response.sources);
       } catch (err) {
         setError(err instanceof Error ? err.message : 'Failed to query RAG system');
       } finally {
         setIsLoading(false);
       }
     };

     return (
       <div className="min-h-screen bg-background">
         {/* Header */}
         <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
           <div className="container mx-auto px-4 py-6 max-w-6xl">
             <div className="flex items-center gap-3 mb-2">
               <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
                 <FlaskConical className="h-5 w-5 text-primary" />
               </div>
               <h1 className="text-2xl font-bold text-foreground tracking-tight">
                 RAG Query Interface
               </h1>
             </div>
             <p className="text-muted-foreground text-sm pl-12">
               Query your research documents using local LLMs with retrieval-augmented generation.
             </p>
           </div>
         </header>

         {/* Main Content */}
         <main className="container mx-auto px-4 py-8 max-w-6xl">
           <RAGModelInfoBox />

           <RAGQueryPanel
             onQuerySubmit={handleQuerySubmit}
             isLoading={isLoading}
             answer={answer}
             sources={sources}
             error={error}
           />
         </main>

         {/* Footer */}
         <footer className="border-t border-border mt-auto">
           <div className="container mx-auto px-4 py-4 max-w-6xl">
             <p className="text-xs text-muted-foreground text-center">
               RAG Query • Local Ollama Models • ChromaDB Vector Store
             </p>
           </div>
         </footer>
       </div>
     );
   }
   ```

2. **Modify** `src/App.tsx` to add route:

   Add import:
   ```typescript
   import RAGPage from './pages/RAGPage';
   ```

   Add route:
   ```typescript
   <Routes>
     <Route path="/" element={<Index />} />
     <Route path="/rag" element={<RAGPage />} />
     <Route path="*" element={<NotFound />} />
   </Routes>
   ```

**Acceptance Criteria**:
- ✅ Can navigate to http://localhost:5173/rag
- ✅ RAGModelInfoBox displays with model recommendations
- ✅ Can type query and select model
- ✅ Submit button works (calls API)
- ✅ Loading state displays correctly
- ✅ Answer and sources display after query completes

**Test**:
1. Start backend: `cd backend && python main.py`
2. Index documents first: Use curl or Swagger UI to call `/api/rag/index`
3. Start frontend: `npm run dev`
4. Navigate to http://localhost:5173/rag
5. Submit query: "What are the risks to the dollar?"
6. Verify answer displays with sources

---

### **Phase 14: Testing & Validation**

**Goal**: End-to-end testing of RAG pipeline.

**Tasks**:

1. **Backend Testing**:

   a. Test indexing:
      ```bash
      curl -X POST http://localhost:5174/api/rag/index \
        -H "Content-Type: application/json" \
        -d '{"paths": ["C:/Users/FlorianKockler/Documents/GitHub/investment-insight-generator/src/research_context"]}'
      ```

      Expected: `{"status": "success", "documents_processed": 2, "chunks_created": ~50}`

   b. Test query:
      ```bash
      curl -X POST http://localhost:5174/api/rag/query \
        -H "Content-Type: application/json" \
        -d '{"query": "What are the risks to the dollar?", "model": "llama3.1:8b", "top_k": 5}'
      ```

      Expected: Answer with citations from Bloomberg email and Goldman report

   c. Test status:
      ```bash
      curl http://localhost:5174/api/rag/status
      ```

      Expected: `{"indexed_chunks": ~50, "embedding_model": "all-MiniLM-L6-v2"}`

2. **Frontend Testing**:

   a. Navigate to http://localhost:5173/rag

   b. Submit queries and verify:
      - Loading state appears
      - Answer is relevant to query
      - Sources include Bloomberg email and Goldman PDF
      - Citations are correctly formatted
      - Copy citation button works

3. **Edge Cases**:

   a. Empty query → Should disable submit button

   b. Query with no relevant documents → Should return answer saying "no relevant context found"

   c. Very long query → Should truncate context to MAX_CONTEXT_LENGTH

4. **Bloomberg Email Validation**:

   a. Verify Topics extraction:
      ```python
      from backend.rag.email_parsing import parse_bloomberg_msg
      email = parse_bloomberg_msg("src/research_context/Dollar Faces Further Strain.msg")
      print(email.topics)  # Should contain actual keywords from email
      ```

**Acceptance Criteria**:
- ✅ Can index 2 sample documents (PDF + MSG)
- ✅ RAG query returns relevant answer with citations
- ✅ Bloomberg email topics extracted and used in retrieval
- ✅ Citations formatted correctly: `[filename, date, title]`
- ✅ Hybrid search works (recent documents weighted higher)
- ✅ Frontend displays sources with metadata

---

### **Phase 15: Documentation & Configuration**

**Goal**: Update configuration and documentation.

**Files to Modify**:
- `backend/.env.example`
- `backend/config.py`
- `CLAUDE.md`

**Tasks**:

1. **Update** `backend/.env.example`:

   Add RAG section:
   ```bash
   # ===================
   # STAGE 2: RAG
   # ===================
   # Directory paths for research corpus (comma-separated)
   RESEARCH_CORPUS_PATHS=C:\Users\YourName\Research\Folder1,C:\Users\YourName\Research\Folder2

   # ChromaDB vector store location
   CHROMA_PERSIST_DIR=./chroma_data

   # Embedding model (sentence-transformers)
   EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2

   # Retrieval configuration
   RAG_TOP_K=10
   RELEVANCE_WEIGHT=0.7
   RECENCY_WEIGHT=0.3
   ```

2. **Update** `backend/config.py`:

   Add RAG settings:
   ```python
   # RAG Configuration
   CHROMA_PERSIST_DIR: str = Field(default="./chroma_data", env="CHROMA_PERSIST_DIR")
   EMBEDDING_MODEL: str = Field(default="sentence-transformers/all-MiniLM-L6-v2", env="EMBEDDING_MODEL")
   RAG_TOP_K: int = Field(default=10, env="RAG_TOP_K")
   RELEVANCE_WEIGHT: float = Field(default=0.7, env="RELEVANCE_WEIGHT")
   RECENCY_WEIGHT: float = Field(default=0.3, env="RECENCY_WEIGHT")
   ```

3. **Update** `CLAUDE.md`:

   Add Stage 2 completion section:
   ```markdown
   ## Stage 2: RAG Implementation (COMPLETED)

   **Status**: ✅ Production-ready

   ### Features
   - Local-first RAG with ChromaDB + Sentence Transformers
   - Multi-format document support: PDF, MSG, TXT, MD, CSV, XLSX, DOCX
   - Bloomberg email parsing with Topics extraction
   - Hybrid search: 70% semantic relevance + 30% recency
   - Inline citations: [filename, date, title]
   - Dedicated RAG query UI at /rag

   ### Architecture
   - **Indexing**: DocumentLoader → EmailParser → TextChunker → EmbeddingService → ChromaDB
   - **Retrieval**: RAGRetriever → Hybrid scoring → Context formatting → LLM generation
   - **API**: POST /api/rag/index, POST /api/rag/query, GET /api/rag/status

   ### Usage
   1. Index documents: `curl -X POST http://localhost:5174/api/rag/index -d '{"paths": ["..."]}'`
   2. Query: Navigate to http://localhost:5173/rag
   3. View status: `curl http://localhost:5174/api/rag/status`
   ```

**Acceptance Criteria**:
- ✅ `.env.example` includes all RAG settings
- ✅ `config.py` loads RAG environment variables
- ✅ `CLAUDE.md` documents Stage 2 completion

---

## 4. LLM/Model Abstraction (Local-First, Future-Extensible)

### Current State

The existing `LLMClient` base class (in `backend/llm/base.py`) already provides:
- Abstract interface: `async generate_explanation(..., context_chunks: Optional[list[str]])`
- Two implementations: `CloudLLMClient` (Anthropic) and `LocalLLMClient` (Ollama)
- Both clients already handle `context_chunks` parameter

### For RAG Integration

**No changes needed** to the LLM abstraction layer. The RAG orchestrator will:
1. Retrieve chunks using `RAGRetriever`
2. Format context with citations
3. Pass `context_chunks=[chunk.text for chunk in retrieved]` to `LocalLLMClient.generate_explanation()`
4. Use `use_custom_prompt=True` to bypass investment analyst system prompt for freeform RAG queries

### Future Extension (OpenAI/Claude)

To add cloud LLM support later:

1. Create `backend/llm/openai_client.py`:
   ```python
   class OpenAIClient(LLMClient):
       async def generate_explanation(self, description, tags, context_chunks, ...):
           # Call OpenAI API
           # Format context_chunks into prompt
   ```

2. Update `backend/rag/orchestrator.py` to accept `llm_source` parameter:
   ```python
   async def query(self, query, model, llm_source='local', ...):
       if llm_source == 'cloud':
           llm_client = CloudLLMClient()  # or OpenAIClient
       else:
           llm_client = LocalLLMClient()
   ```

3. Add `llm_source` to `RAGQueryRequest` in `backend/api/rag_routes.py`

4. Frontend: Add LLM source selector to `RAGQueryPanel`

**No breaking changes** because the interface is already designed for this.

---

## 5. Frontend Integration Including Model Info Box

### API Contract (Already Defined in Phase 10)

**POST** `/api/rag/query`:
- **Request**: `{query, model, tags?, top_k?}`
- **Response**: `{answer, sources[], retrieval_time_ms, generation_time_ms}`

**Sources Format**:
```json
{
  "filename": "Dollar_Email.msg",
  "date": "2025-12-04",
  "snippet": "Dollar weakness persists as labor market...",
  "citation": "[Dollar_Email.msg, 2025-12-04, Dollar Faces Strain]"
}
```

### Components (Already Designed in Phases 12-13)

1. **RAGModelInfoBox** (static panel):
   - Lists Ollama models with recommended use cases
   - Highlights recommended model (llama3.1:8b)
   - No state, just hardcoded recommendations

2. **RAGQueryPanel** (main interface):
   - Textarea for query input
   - Select for model choice
   - Submit button with loading state
   - Answer display with formatted text
   - RAGSourceList component

3. **RAGSourceList** (sources display):
   - Maps over sources array
   - Shows filename, date, snippet, citation
   - Copy citation button per source

### Page Layout

```
┌─────────────────────────────────────────────────────────────┐
│ Header: RAG Query Interface                                 │
└─────────────────────────────────────────────────────────────┘
┌─────────────────────────────────────────────────────────────┐
│ RAGModelInfoBox (static guide)                              │
│ • llama3.1:8b - General research (recommended)              │
│ • llama3.1:70b - Complex analysis (GPU)                     │
│ • phi3:medium - Quick summaries (fast)                      │
└─────────────────────────────────────────────────────────────┘
┌──────────────────────────┬──────────────────────────────────┐
│ Query Input Panel        │ Answer Display Panel             │
│ • Textarea (query)       │ • Answer text                    │
│ • Select (model)         │ • Sources list                   │
│ • Submit button          │ • Citations with copy buttons    │
└──────────────────────────┴──────────────────────────────────┘
```

---

## 6. Logging, Debugging and Evaluation

### Logging Strategy

1. **Backend Logging** (already exists via `logger`):

   Add to each RAG module:
   ```python
   import logging
   logger = logging.getLogger(__name__)

   # Example usage:
   logger.info(f"Loaded {len(documents)} documents from {len(paths)} paths")
   logger.debug(f"Generated embeddings with shape {embeddings.shape}")
   logger.warning(f"Failed to parse {file_path}: {error}")
   ```

2. **RAG Interaction Logging**:

   Add to `RAGOrchestrator.query()`:
   ```python
   logger.info(f"RAG Query: '{query[:50]}...' | Model: {model} | Retrieved: {len(result.chunks)} chunks")
   logger.debug(f"Top chunk: {result.chunks[0].chunk.filename} (score: {result.chunks[0].combined_score:.3f})")
   ```

3. **Persistent Logging** (optional):

   Create `backend/rag/query_log.py`:
   ```python
   import json
   from datetime import datetime

   def log_query(query: str, model: str, chunks: List[RetrievedChunk], answer: str):
       log_entry = {
           "timestamp": datetime.now().isoformat(),
           "query": query,
           "model": model,
           "retrieved_sources": [c.chunk.filename for c in chunks],
           "answer": answer[:200]  # Truncate
       }
       with open("rag_queries.jsonl", "a") as f:
           f.write(json.dumps(log_entry) + "\n")
   ```

### Debug Endpoint

Add to `backend/api/rag_routes.py`:
```python
@router.post("/rag/debug-retrieval")
async def debug_retrieval(query: str, top_k: int = 10, app_request: Request):
    """Debug endpoint to inspect retrieval without LLM generation."""
    rag = app_request.app.state.rag

    result = rag.retriever.retrieve(query, top_k=top_k)

    return {
        "query": query,
        "chunks": [
            {
                "filename": rc.chunk.filename,
                "relevance_score": rc.relevance_score,
                "recency_score": rc.recency_score,
                "combined_score": rc.combined_score,
                "text_preview": rc.chunk.text[:150]
            }
            for rc in result.chunks
        ]
    }
```

**Usage**:
```bash
curl -X POST "http://localhost:5174/api/rag/debug-retrieval?query=dollar%20weakness&top_k=5"
```

### Manual Evaluation Workflow

1. **Create evaluation CSV**:

   File: `backend/rag_evaluation.csv`
   ```csv
   question,expected_sources,rating,notes
   "What are dollar risks?","Bloomberg email",,"To be rated"
   "Top trade ideas for 2025","Goldman report",,"To be rated"
   ```

2. **Evaluation script**:

   File: `backend/evaluate_rag.py`
   ```python
   import csv
   import asyncio
   from rag.orchestrator import RAGOrchestrator

   async def evaluate():
       rag = RAGOrchestrator()

       with open('rag_evaluation.csv', 'r') as f:
           reader = csv.DictReader(f)
           for row in reader:
               question = row['question']

               result = await rag.query(question, model="llama3.1:8b")

               print(f"\nQuestion: {question}")
               print(f"Answer: {result['answer'][:200]}...")
               print(f"Sources: {[s['filename'] for s in result['sources']]}")
               print("Rating (1-5): ", end="")
               rating = input()

               # Update CSV with rating

   if __name__ == "__main__":
       asyncio.run(evaluate())
   ```

3. **Run evaluation**:
   ```bash
   cd backend
   python evaluate_rag.py
   ```

---

## 7. Implementation Checklist

Use this checklist to track progress:

- [ ] **Phase 1**: Environment setup (dependencies installed)
- [ ] **Phase 2**: RAG config & data models created
- [ ] **Phase 3**: Bloomberg email parsing implemented
- [ ] **Phase 4**: Multi-format document loading working
- [ ] **Phase 5**: Text chunking with metadata preservation
- [ ] **Phase 6**: Embedding generation with sentence-transformers
- [ ] **Phase 7**: ChromaDB vector store setup
- [ ] **Phase 8**: Hybrid retrieval with citations
- [ ] **Phase 9**: RAG orchestrator complete
- [ ] **Phase 10**: Backend API routes exposed
- [ ] **Phase 11**: Frontend API client extended
- [ ] **Phase 12**: RAG UI components built
- [ ] **Phase 13**: RAG page integrated
- [ ] **Phase 14**: End-to-end testing passed
- [ ] **Phase 15**: Documentation updated

---

## 8. Critical Files Summary

**Backend Core RAG Files**:
1. `backend/rag/config.py` - Constants
2. `backend/rag/models.py` - Dataclasses
3. `backend/rag/email_parsing.py` - Bloomberg MSG parsing
4. `backend/rag/document_loaders.py` - Multi-format loading
5. `backend/rag/chunking.py` - Text chunking
6. `backend/rag/embeddings.py` - Sentence transformers wrapper
7. `backend/rag/vector_store.py` - ChromaDB wrapper
8. `backend/rag/citation_formatter.py` - Citation utilities
9. `backend/rag/retrieval.py` - Hybrid search retriever
10. `backend/rag/orchestrator.py` - High-level pipeline

**Backend API**:
11. `backend/api/rag_routes.py` - FastAPI endpoints
12. `backend/main.py` - Modified to include RAG router

**Frontend**:
13. `src/lib/api.ts` - RAG API functions
14. `src/components/rag/RAGModelInfoBox.tsx` - Model guide
15. `src/components/rag/RAGSourceList.tsx` - Sources display
16. `src/components/rag/RAGQueryPanel.tsx` - Main query UI
17. `src/pages/RAGPage.tsx` - RAG page

---

## 9. Next Steps After Implementation

Once all phases are complete:

1. **Index your actual research corpus**:
   ```bash
   curl -X POST http://localhost:5174/api/rag/index \
     -d '{"paths": ["C:/path/to/your/research"]}'
   ```

2. **Test with real queries**:
   - Navigate to http://localhost:5173/rag
   - Try queries from your actual workflow

3. **Tune parameters** in `backend/rag/config.py`:
   - Adjust `RELEVANCE_WEIGHT` / `RECENCY_WEIGHT` based on results
   - Experiment with `CHUNK_SIZE` and `CHUNK_OVERLAP`
   - Try different `EMBEDDING_MODEL` (e.g., `bge-small-en-v1.5`)

4. **Extend to cloud LLMs** (optional):
   - Add OpenAI client
   - Add LLM source selector to frontend
   - Compare local vs cloud quality

5. **Add advanced features** (future):
   - Web scraping integration
   - Multi-turn conversation with context memory
   - Custom metadata filters (date ranges, document types)
   - Relevance feedback (thumbs up/down on sources)

---

**End of Implementation Plan v1.0 (Stage 2)**

---
---

# Stage 3 – RAG Quality, Evaluation, and UX Improvements

**Status**: ✅ COMPLETE - All subsections implemented and tested
**Prerequisites**: Stage 2 RAG must be complete and functional ✅
**Goal**: Enhance RAG retrieval quality, add debugging/evaluation tools, improve frontend UX ✅

---

## Overview

Stage 2 delivered a production-ready RAG system with:
- ✅ Document loading (8 formats)
- ✅ Bloomberg email parsing with Topics
- ✅ Hybrid semantic + recency search
- ✅ ChromaDB vector store
- ✅ Full API endpoints
- ✅ Frontend RAG UI

Stage 3 focuses on making the system **more observable, configurable, and user-friendly**.

---

## Implementation Guidelines for Copilot

When implementing Stage 3:

1. **Preserve all Stage 2 code** - Stage 3 is additive, not replacement
2. **Follow file paths exactly** - Use the exact paths specified in each section
3. **Implement subsections independently** - Each subsection is self-contained
4. **Test after each subsection** - Verify acceptance criteria before moving on
5. **Backend before frontend** - Always implement API endpoints before UI components
6. **Keep type safety** - Maintain TypeScript/Python typing throughout

---

## Section 3.1: RAG Quality Tuning ✅ COMPLETE

### 3.1.1 Configurable Retrieval Weights ✅ IMPLEMENTED

**Goal**: Allow users to adjust semantic relevance vs recency weighting per query.

**Current State**: Weights are hardcoded as `RELEVANCE_WEIGHT=0.7`, `RECENCY_WEIGHT=0.3` in `backend/rag/config.py`.

**Implementation Steps**:

1. **Add weight parameters to RAG query request schema**
   **File**: `backend/api/rag_routes.py`
   **Location**: Modify `RAGQueryRequest` class (around line 20)
   **Changes**:
   ```python
   class RAGQueryRequest(BaseModel):
       query: str = Field(..., min_length=1)
       model: str
       tags: Optional[str] = None
       top_k: int = Field(default=10, ge=1, le=50)
       # NEW: Add these fields
       relevance_weight: float = Field(default=0.7, ge=0.0, le=1.0)
       recency_weight: float = Field(default=0.3, ge=0.0, le=1.0)

       @validator('recency_weight')
       def validate_weights_sum_to_one(cls, v, values):
           if 'relevance_weight' in values:
               if abs(values['relevance_weight'] + v - 1.0) > 0.01:
                   raise ValueError('relevance_weight + recency_weight must equal 1.0')
           return v
   ```

2. **Update retriever to accept weight parameters**
   **File**: `backend/rag/retrieval.py`
   **Location**: Modify `RAGRetriever.retrieve()` method signature (around line 18)
   **Changes**:
   ```python
   def retrieve(
       self,
       query: str,
       top_k: int = DEFAULT_TOP_K,
       tags: Optional[str] = None,
       # NEW: Add these parameters
       relevance_weight: float = 0.7,
       recency_weight: float = 0.3
   ) -> RetrievalResult:
   ```

   **Location**: Update scoring logic (around line 45)
   **Changes**:
   ```python
   # OLD: combined_score = (RELEVANCE_WEIGHT * semantic_score) + (RECENCY_WEIGHT * recency_score)
   # NEW:
   combined_score = (relevance_weight * semantic_score) + (recency_weight * recency_score)
   ```

3. **Update orchestrator to pass weights**
   **File**: `backend/rag/orchestrator.py`
   **Location**: Modify `RAGOrchestrator.query()` method (around line 100)
   **Changes**:
   ```python
   async def query(
       self,
       query: str,
       model: str,
       tags: Optional[str] = None,
       top_k: int = DEFAULT_TOP_K,
       # NEW: Add these parameters
       relevance_weight: float = 0.7,
       recency_weight: float = 0.3
   ) -> dict:
       # ...
       result = self.retriever.retrieve(
           query,
           top_k=top_k,
           tags=tags,
           relevance_weight=relevance_weight,  # NEW
           recency_weight=recency_weight       # NEW
       )
   ```

4. **Update RAG query endpoint to pass weights**
   **File**: `backend/api/rag_routes.py`
   **Location**: Modify `query_rag()` endpoint handler (around line 45)
   **Changes**:
   ```python
   result = await rag.query(
       query=request.query,
       model=request.model,
       tags=request.tags,
       top_k=request.top_k,
       relevance_weight=request.relevance_weight,  # NEW
       recency_weight=request.recency_weight       # NEW
   )
   ```

5. **Add weight sliders to frontend**
   **File**: `src/components/rag/RAGQueryPanel.tsx`
   **Location**: Add new state variables (around line 20)
   **Changes**:
   ```typescript
   const [relevanceWeight, setRelevanceWeight] = useState(0.7);
   const [recencyWeight, setRecencyWeight] = useState(0.3);
   ```

   **Location**: Add UI controls in "Advanced Options" section (create if doesn't exist)
   **Changes**:
   ```tsx
   <Collapsible>
     <CollapsibleTrigger>Advanced Options</CollapsibleTrigger>
     <CollapsibleContent>
       <div className="space-y-4 mt-4">
         <div className="space-y-2">
           <Label>Relevance Weight: {(relevanceWeight * 100).toFixed(0)}%</Label>
           <Slider
             value={[relevanceWeight]}
             onValueChange={(value) => {
               setRelevanceWeight(value[0]);
               setRecencyWeight(1.0 - value[0]);
             }}
             min={0}
             max={1}
             step={0.05}
           />
         </div>
         <div className="space-y-2">
           <Label>Recency Weight: {(recencyWeight * 100).toFixed(0)}%</Label>
           <Slider
             value={[recencyWeight]}
             onValueChange={(value) => {
               setRecencyWeight(value[0]);
               setRelevanceWeight(1.0 - value[0]);
             }}
             min={0}
             max={1}
             step={0.05}
           />
         </div>
       </div>
     </CollapsibleContent>
   </Collapsible>
   ```

6. **Update API request type**
   **File**: `src/lib/api.ts`
   **Location**: Modify `RAGQueryRequest` interface
   **Changes**:
   ```typescript
   export interface RAGQueryRequest {
     query: string;
     model: string;
     tags?: string;
     top_k?: number;
     // NEW: Add these fields
     relevance_weight?: number;
     recency_weight?: number;
   }
   ```

7. **Pass weights from UI to API call**
   **File**: `src/pages/RAGPage.tsx`
   **Location**: Modify `handleQuerySubmit` function
   **Changes**: Add weights to `fetchRAGQuery()` call

**Acceptance Criteria**:
- ✅ Can adjust relevance/recency sliders in UI
- ✅ Sliders are linked (sum always equals 100%)
- ✅ Query results change when weights are adjusted
- ✅ Default behavior unchanged (70/30 when not specified)

---

### 3.1.2 Topic-Based Filtering ✅ IMPLEMENTED

**Goal**: Allow filtering retrieval by Bloomberg Topics.

**Current State**: Topics are extracted from emails but not used for filtering.

**Implementation Steps**:

1. **Add topics endpoint to get available topics**
   **File**: `backend/api/rag_routes.py`
   **Location**: Add new endpoint after `/api/rag/status`
   **Changes**:
   ```python
   @router.get("/rag/topics")
   async def get_available_topics(app_request: Request):
       """Get list of all unique topics from indexed documents."""
       rag = app_request.app.state.rag

       try:
           # Query ChromaDB for all unique topics
           collection = rag.vector_store.collection
           all_metadatas = collection.get()['metadatas']

           topics_set = set()
           for metadata in all_metadatas:
               if metadata.get('topics'):
                   # Topics are stored as comma-separated string
                   topics = metadata['topics'].split(',')
                   topics_set.update([t.strip() for t in topics if t.strip()])

           return {"topics": sorted(list(topics_set))}
       except Exception as e:
           raise HTTPException(status_code=500, detail=str(e))
   ```

2. **Add topics_filter parameter to RAGQueryRequest**
   **File**: `backend/api/rag_routes.py`
   **Location**: Modify `RAGQueryRequest` class
   **Changes**:
   ```python
   class RAGQueryRequest(BaseModel):
       # ... existing fields ...
       topics_filter: Optional[List[str]] = None  # NEW
   ```

3. **Implement topic filtering in vector store search**
   **File**: `backend/rag/vector_store.py`
   **Location**: Modify `ChromaVectorStore.search()` method (around line 40)
   **Changes**:
   ```python
   def search(
       self,
       query_embedding: List[float],
       top_k: int = 10,
       filter_metadata: Optional[dict] = None,
       topics_filter: Optional[List[str]] = None  # NEW
   ) -> List[Tuple[Chunk, float]]:
       # Build where clause for ChromaDB
       where_clause = None
       if topics_filter:
           # Filter for documents containing any of the specified topics
           # Note: This requires topics to be searchable in metadata
           where_clause = {
               "$or": [
                   {"topics": {"$contains": topic}}
                   for topic in topics_filter
               ]
           }

       results = self.collection.query(
           query_embeddings=[query_embedding],
           n_results=top_k,
           where=where_clause  # Apply filter
       )
       # ... rest of method unchanged ...
   ```

4. **Update retriever to accept topics_filter**
   **File**: `backend/rag/retrieval.py`
   **Location**: Modify `RAGRetriever.retrieve()` method
   **Changes**:
   ```python
   def retrieve(
       self,
       query: str,
       top_k: int = DEFAULT_TOP_K,
       tags: Optional[str] = None,
       relevance_weight: float = 0.7,
       recency_weight: float = 0.3,
       topics_filter: Optional[List[str]] = None  # NEW
   ) -> RetrievalResult:
       # ...
       results = self.vector_store.search(
           query_embedding,
           top_k=top_k * 2,
           topics_filter=topics_filter  # NEW
       )
   ```

5. **Update orchestrator to pass topics_filter**
   **File**: `backend/rag/orchestrator.py`
   **Location**: Update `query()` method signature and retriever call
   **Changes**: Add `topics_filter` parameter and pass to retriever

6. **Add topics selector to frontend**
   **File**: `src/components/rag/RAGQueryPanel.tsx`
   **Location**: Add multi-select component in UI
   **Changes**:
   ```tsx
   const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
   const [availableTopics, setAvailableTopics] = useState<string[]>([]);

   // Fetch available topics on mount
   useEffect(() => {
     const loadTopics = async () => {
       try {
         const response = await fetch('http://localhost:5174/api/rag/topics');
         const data = await response.json();
         setAvailableTopics(data.topics);
       } catch (err) {
         console.error('Failed to load topics:', err);
       }
     };
     loadTopics();
   }, []);

   // Add multi-select UI component
   <div className="space-y-2">
     <Label>Filter by Topics (optional)</Label>
     <MultiSelect
       options={availableTopics}
       selected={selectedTopics}
       onChange={setSelectedTopics}
       placeholder="Select topics..."
     />
   </div>
   ```

7. **Update API client**
   **File**: `src/lib/api.ts`
   **Location**: Add topics_filter to RAGQueryRequest interface
   **Changes**:
   ```typescript
   export interface RAGQueryRequest {
     // ... existing fields ...
     topics_filter?: string[];  // NEW
   }

   // Add new function
   export async function fetchAvailableTopics(): Promise<string[]> {
     const response = await fetch(`${API_BASE}/api/rag/topics`);
     if (!response.ok) throw new Error('Failed to fetch topics');
     const data = await response.json();
     return data.topics;
   }
   ```

**Acceptance Criteria**:
- ✅ Can fetch list of available topics from backend
- ✅ Topics appear in multi-select dropdown
- ✅ Can select multiple topics to filter by
- ✅ Results only include documents with selected topics
- ✅ Filtering works correctly (empty selection = no filter)

---

## Section 3.2: Debugging & Evaluation Tools ✅ COMPLETE

### 3.2.1 Debug Retrieval Endpoint ✅ IMPLEMENTED

**Goal**: Inspect retrieved chunks and scores without triggering LLM generation.

**Implementation Steps**:

1. **Add debug retrieval endpoint**
   **File**: `backend/api/rag_routes.py`
   **Location**: Add new endpoint after `/rag/query`
   **Changes**:
   ```python
   class DebugRetrievalRequest(BaseModel):
       query: str
       top_k: int = Field(default=10, ge=1, le=50)
       tags: Optional[str] = None
       relevance_weight: float = Field(default=0.7, ge=0.0, le=1.0)
       recency_weight: float = Field(default=0.3, ge=0.0, le=1.0)

   @router.post("/rag/debug-retrieval")
   async def debug_retrieval(request: DebugRetrievalRequest, app_request: Request):
       """Debug endpoint to inspect retrieval without LLM generation."""
       rag = app_request.app.state.rag

       try:
           import time
           start = time.time()

           result = rag.retriever.retrieve(
               query=request.query,
               top_k=request.top_k,
               tags=request.tags,
               relevance_weight=request.relevance_weight,
               recency_weight=request.recency_weight
           )

           elapsed_ms = int((time.time() - start) * 1000)

           chunks_debug = []
           for rc in result.chunks:
               chunks_debug.append({
                   "filename": rc.chunk.filename,
                   "text_preview": rc.chunk.text[:200] + "..." if len(rc.chunk.text) > 200 else rc.chunk.text,
                   "relevance_score": round(rc.relevance_score, 3),
                   "recency_score": round(rc.recency_score, 3),
                   "combined_score": round(rc.combined_score, 3),
                   "topics": rc.chunk.topics,
                   "created_at": rc.chunk.created_at.isoformat() if rc.chunk.created_at else None
               })

           return {
               "query": request.query,
               "chunks": chunks_debug,
               "retrieval_time_ms": elapsed_ms
           }
       except Exception as e:
           raise HTTPException(status_code=500, detail=str(e))
   ```

2. **Create debug page component**
   **File**: `src/pages/RAGDebugPage.tsx` (NEW FILE)
   **Changes**:
   ```tsx
   import { useState } from 'react';
   import { Card } from '@/components/ui/card';
   import { Button } from '@/components/ui/button';
   import { Textarea } from '@/components/ui/textarea';
   import { Label } from '@/components/ui/label';
   import { Slider } from '@/components/ui/slider';

   export default function RAGDebugPage() {
     const [query, setQuery] = useState('');
     const [topK, setTopK] = useState(10);
     const [isLoading, setIsLoading] = useState(false);
     const [results, setResults] = useState<any>(null);

     const handleDebugRetrieval = async () => {
       setIsLoading(true);
       try {
         const response = await fetch('http://localhost:5174/api/rag/debug-retrieval', {
           method: 'POST',
           headers: { 'Content-Type': 'application/json' },
           body: JSON.stringify({ query, top_k: topK }),
         });
         const data = await response.json();
         setResults(data);
       } catch (err) {
         console.error(err);
       } finally {
         setIsLoading(false);
       }
     };

     return (
       <div className="container mx-auto p-8">
         <h1 className="text-2xl font-bold mb-6">RAG Debug: Retrieval Inspector</h1>

         <Card className="p-6 mb-6">
           <div className="space-y-4">
             <div>
               <Label>Query</Label>
               <Textarea value={query} onChange={(e) => setQuery(e.target.value)} />
             </div>
             <div>
               <Label>Top K: {topK}</Label>
               <Slider value={[topK]} onValueChange={(v) => setTopK(v[0])} min={1} max={50} />
             </div>
             <Button onClick={handleDebugRetrieval} disabled={isLoading}>
               {isLoading ? 'Retrieving...' : 'Debug Retrieval'}
             </Button>
           </div>
         </Card>

         {results && (
           <Card className="p-6">
             <h2 className="text-lg font-semibold mb-4">
               Retrieved {results.chunks.length} chunks ({results.retrieval_time_ms}ms)
             </h2>
             <div className="space-y-4">
               {results.chunks.map((chunk: any, idx: number) => (
                 <div key={idx} className="border rounded p-4">
                   <div className="flex justify-between mb-2">
                     <strong>{chunk.filename}</strong>
                     <div className="text-sm space-x-2">
                       <span className="text-green-600">R: {chunk.relevance_score}</span>
                       <span className="text-blue-600">T: {chunk.recency_score}</span>
                       <span className="font-bold">C: {chunk.combined_score}</span>
                     </div>
                   </div>
                   <p className="text-sm text-muted-foreground">{chunk.text_preview}</p>
                   {chunk.topics?.length > 0 && (
                     <div className="mt-2 text-xs">Topics: {chunk.topics.join(', ')}</div>
                   )}
                 </div>
               ))}
             </div>
           </Card>
         )}
       </div>
     );
   }
   ```

3. **Add route for debug page**
   **File**: `src/App.tsx`
   **Location**: Add route in Routes section
   **Changes**:
   ```tsx
   import RAGDebugPage from './pages/RAGDebugPage';

   // In Routes:
   <Route path="/rag/debug" element={<RAGDebugPage />} />
   ```

**Acceptance Criteria**:
- ✅ Can access debug page at `/rag/debug`
- ✅ Can submit query and see retrieved chunks
- ✅ See relevance, recency, and combined scores for each chunk
- ✅ No LLM call is made (fast response)

---

### 3.2.2 Query Logging ✅ IMPLEMENTED

**Goal**: Log all RAG queries to file for audit and analysis.

**Implementation Steps**:

1. **Create query logger module**
   **File**: `backend/rag/query_logger.py` (NEW FILE)
   **Changes**:
   ```python
   """Query logging for RAG interactions."""
   import json
   from datetime import datetime
   from typing import List, Optional
   from pathlib import Path
   from .models import RetrievedChunk

   LOG_FILE = Path("./rag_queries.jsonl")

   def log_query(
       query: str,
       model: str,
       chunks: List[RetrievedChunk],
       answer: str,
       retrieval_time_ms: int,
       generation_time_ms: int,
       tags: Optional[str] = None
   ):
       """Log RAG query to JSONL file."""
       try:
           log_entry = {
               "timestamp": datetime.now().isoformat(),
               "query": query,
               "model": model,
               "tags": tags,
               "retrieved_sources": [rc.chunk.filename for rc in chunks],
               "top_scores": [
                   {
                       "filename": rc.chunk.filename,
                       "combined_score": round(rc.combined_score, 3)
                   }
                   for rc in chunks[:5]  # Top 5 only
               ],
               "answer_preview": answer[:300] + "..." if len(answer) > 300 else answer,
               "retrieval_time_ms": retrieval_time_ms,
               "generation_time_ms": generation_time_ms,
               "total_time_ms": retrieval_time_ms + generation_time_ms
           }

           # Append to JSONL file
           with open(LOG_FILE, "a", encoding="utf-8") as f:
               f.write(json.dumps(log_entry) + "\n")
       except Exception as e:
           # Don't fail query if logging fails
           print(f"Failed to log query: {e}")
   ```

2. **Integrate logging into orchestrator**
   **File**: `backend/rag/orchestrator.py`
   **Location**: Modify `query()` method, add logging after answer generation
   **Changes**:
   ```python
   from .query_logger import log_query

   async def query(self, query, model, tags=None, top_k=10, ...):
       # ... existing retrieval and generation code ...

       # NEW: Log the query
       log_query(
           query=query,
           model=model,
           chunks=result.chunks,
           answer=llm_response.content,
           retrieval_time_ms=retrieval_time_ms,
           generation_time_ms=generation_time_ms,
           tags=tags
       )

       return { ... }  # existing return
   ```

3. **Add log retrieval endpoint**
   **File**: `backend/api/rag_routes.py`
   **Location**: Add new endpoint
   **Changes**:
   ```python
   @router.get("/rag/logs")
   async def get_query_logs(limit: int = 50, offset: int = 0):
       """Retrieve RAG query logs."""
       import json
       from pathlib import Path

       log_file = Path("./rag_queries.jsonl")
       if not log_file.exists():
           return {"logs": [], "total": 0}

       try:
           with open(log_file, "r", encoding="utf-8") as f:
               all_logs = [json.loads(line) for line in f if line.strip()]

           # Reverse to show newest first
           all_logs.reverse()

           # Paginate
           paginated = all_logs[offset:offset + limit]

           return {"logs": paginated, "total": len(all_logs)}
       except Exception as e:
           raise HTTPException(status_code=500, detail=str(e))
   ```

**Acceptance Criteria**:
- ✅ All queries logged to `./rag_queries.jsonl`
- ✅ Log includes query, model, sources, times
- ✅ Logging failure doesn't break queries
- ✅ Can retrieve logs via API endpoint

---

## Section 3.3: Frontend UX Improvements ✅ COMPLETE

### 3.3.1 Show Retrieved Context Chunks ✅ IMPLEMENTED

**Goal**: Display the exact text chunks sent to the LLM for transparency.

**Implementation Steps**:

1. **Return context chunks in query response**
   **File**: `backend/api/rag_routes.py`
   **Location**: Modify `RAGQueryResponse` model
   **Changes**:
   ```python
   class RAGQueryResponse(BaseModel):
       answer: str
       sources: List[dict]
       retrieval_time_ms: int
       generation_time_ms: int
       context_chunks: List[dict] = []  # NEW
   ```

2. **Include chunks in orchestrator response**
   **File**: `backend/rag/orchestrator.py`
   **Location**: Modify return dict in `query()` method
   **Changes**:
   ```python
   return {
       "answer": llm_response.content,
       "sources": sources,
       "retrieval_time_ms": retrieval_time_ms,
       "generation_time_ms": generation_time_ms,
       # NEW: Include context chunks
       "context_chunks": [
           {
               "filename": rc.chunk.filename,
               "text": rc.chunk.text,
               "relevance_score": round(rc.relevance_score, 3),
               "recency_score": round(rc.recency_score, 3),
               "combined_score": round(rc.combined_score, 3),
               "topics": rc.chunk.topics
           }
           for rc in result.chunks
       ]
   }
   ```

3. **Create context viewer component**
   **File**: `src/components/rag/ContextViewer.tsx` (NEW FILE)
   **Changes**:
   ```tsx
   import { Card } from '@/components/ui/card';
   import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
   import { ChevronDown } from 'lucide-react';

   interface ContextChunk {
     filename: string;
     text: string;
     relevance_score: number;
     recency_score: number;
     combined_score: number;
     topics: string[];
   }

   interface ContextViewerProps {
     chunks: ContextChunk[];
   }

   export function ContextViewer({ chunks }: ContextViewerProps) {
     if (!chunks || chunks.length === 0) return null;

     return (
       <Collapsible className="mt-4">
         <CollapsibleTrigger className="flex items-center gap-2 text-sm font-semibold hover:underline">
           <ChevronDown className="h-4 w-4" />
           View Retrieved Context ({chunks.length} chunks)
         </CollapsibleTrigger>
         <CollapsibleContent className="mt-4 space-y-3">
           {chunks.map((chunk, idx) => (
             <Card key={idx} className="p-4 bg-muted/30">
               <div className="flex justify-between items-start mb-2">
                 <span className="font-medium text-sm">{chunk.filename}</span>
                 <div className="text-xs space-x-2">
                   <span className="text-green-600">R: {chunk.relevance_score}</span>
                   <span className="text-blue-600">T: {chunk.recency_score}</span>
                   <span className="font-bold">Score: {chunk.combined_score}</span>
                 </div>
               </div>
               <p className="text-sm text-foreground whitespace-pre-wrap">{chunk.text}</p>
               {chunk.topics?.length > 0 && (
                 <div className="mt-2 text-xs text-muted-foreground">
                   Topics: {chunk.topics.join(', ')}
                 </div>
               )}
             </Card>
           ))}
         </CollapsibleContent>
       </Collapsible>
     );
   }
   ```

4. **Integrate into RAG query panel**
   **File**: `src/components/rag/RAGQueryPanel.tsx`
   **Location**: Add between answer and sources
   **Changes**:
   ```tsx
   import { ContextViewer } from './ContextViewer';

   // In component:
   {answer && !isLoading && (
     <div className="space-y-4">
       <div className="prose prose-sm max-w-none">
         <p className="text-foreground whitespace-pre-wrap">{answer}</p>
       </div>

       {/* NEW: Add context viewer */}
       <ContextViewer chunks={contextChunks || []} />

       <RAGSourceList sources={sources || []} />
     </div>
   )}
   ```

5. **Update API types**
   **File**: `src/lib/api.ts`
   **Location**: Modify `RAGQueryResponse` interface
   **Changes**:
   ```typescript
   export interface RAGQueryResponse {
     answer: string;
     sources: RAGSource[];
     retrieval_time_ms: number;
     generation_time_ms: number;
     context_chunks?: Array<{  // NEW
       filename: string;
       text: string;
       relevance_score: number;
       recency_score: number;
       combined_score: number;
       topics: string[];
     }>;
   }
   ```

6. **Update page to store context chunks**
   **File**: `src/pages/RAGPage.tsx`
   **Location**: Add state and extract from response
   **Changes**:
   ```tsx
   const [contextChunks, setContextChunks] = useState<any[]>([]);

   // In handleQuerySubmit:
   const response = await fetchRAGQuery({ query, model });
   setAnswer(response.answer);
   setSources(response.sources);
   setContextChunks(response.context_chunks || []);  // NEW
   ```

**Acceptance Criteria**:
- ✅ "View Retrieved Context" section appears below answer
- ✅ Can expand to see all chunks sent to LLM
- ✅ Each chunk shows text, scores, and metadata
- ✅ Chunks are ordered by combined score

---

### 3.3.2 Markdown Answer Formatting ✅ IMPLEMENTED

**Goal**: Support markdown formatting in LLM answers (bold, lists, etc.).

**Implementation Steps**:

1. **Install markdown renderer**
   **Command**: Run in project root:
   ```bash
   npm install react-markdown remark-gfm
   ```

2. **Create markdown answer component**
   **File**: `src/components/rag/MarkdownAnswer.tsx` (NEW FILE)
   **Changes**:
   ```tsx
   import ReactMarkdown from 'react-markdown';
   import remarkGfm from 'remark-gfm';

   interface MarkdownAnswerProps {
     content: string;
   }

   export function MarkdownAnswer({ content }: MarkdownAnswerProps) {
     return (
       <div className="prose prose-sm max-w-none dark:prose-invert">
         <ReactMarkdown remarkPlugins={[remarkGfm]}>
           {content}
         </ReactMarkdown>
       </div>
     );
   }
   ```

3. **Replace plain text with markdown renderer**
   **File**: `src/components/rag/RAGQueryPanel.tsx`
   **Location**: Replace answer display
   **Changes**:
   ```tsx
   import { MarkdownAnswer } from './MarkdownAnswer';

   // OLD:
   // <p className="text-foreground whitespace-pre-wrap">{answer}</p>

   // NEW:
   <MarkdownAnswer content={answer} />
   ```

4. **Update LLM prompt to use markdown**
   **File**: `backend/rag/orchestrator.py`
   **Location**: In `query()` method, modify prompt or system message
   **Changes**: Add instruction to description before calling LLM:
   ```python
   # Enhance query with markdown instruction
   enhanced_query = f"{query}\n\nPlease format your answer using markdown for better readability. Use bullet lists, bold for emphasis, and proper structure."

   llm_response = await self.llm_client.generate_explanation(
       description=enhanced_query,  # Use enhanced query
       # ... other params
   )
   ```

**Acceptance Criteria**:
- ✅ LLM answers with markdown are properly rendered
- ✅ Bold, italics, lists display correctly
- ✅ Styling matches app theme (dark/light mode)
- ✅ Code blocks have monospace font

---

## Section 3.4: Optional Cloud LLM Integration ✅ COMPLETE

### 3.4.1 Add OpenAI Client ✅ IMPLEMENTED

**Goal**: Support routing RAG queries to OpenAI for higher quality.

**Implementation Steps**:

1. **Install OpenAI SDK**
   **Command**: Add to `backend/requirements.txt`:
   ```
   openai>=1.0.0
   ```
   Run: `pip install openai`

2. **Create OpenAI client**
   **File**: `backend/llm/openai_client.py` (NEW FILE)
   **Changes**:
   ```python
   """OpenAI LLM client implementation."""
   import os
   from typing import Optional, List
   from openai import AsyncOpenAI
   from .base import LLMClient, LLMResponse, LLMError

   class OpenAIClient(LLMClient):
       """OpenAI GPT client following LLM abstraction."""

       def __init__(self):
           api_key = os.getenv("OPENAI_API_KEY")
           if api_key:
               self.client = AsyncOpenAI(api_key=api_key)
               self.model = os.getenv("OPENAI_MODEL", "gpt-4o")
           else:
               self.client = None

       async def generate_explanation(
           self,
           description: str,
           tags: str = "",
           context_chunks: Optional[List[str]] = None,
           temperature: float = 0.3,
           bullet_count: int = 5,
           model: Optional[str] = None,
           use_custom_prompt: bool = False
       ) -> LLMResponse:
           if not self.client:
               raise LLMError("OpenAI API key not configured")

           try:
               # Build messages
               messages = []

               if not use_custom_prompt:
                   messages.append({
                       "role": "system",
                       "content": "You are an expert investment analyst..."
                   })

               # Build user message with context
               user_content = description
               if context_chunks:
                   context_text = "\n\n---\n\n".join(context_chunks)
                   user_content = f"**Research Context:**\n{context_text}\n\n---\n\n{description}"

               if tags and not use_custom_prompt:
                   user_content += f"\n\n**Tags:** {tags}"

               messages.append({"role": "user", "content": user_content})

               # Call OpenAI
               response = await self.client.chat.completions.create(
                   model=model or self.model,
                   messages=messages,
                   temperature=temperature,
                   max_tokens=1024
               )

               return LLMResponse(
                   content=response.choices[0].message.content,
                   model=response.model,
                   tokens_used=response.usage.total_tokens if response.usage else None
               )
           except Exception as e:
               raise LLMError(f"OpenAI API error: {str(e)}")

       def is_available(self) -> bool:
           return self.client is not None
   ```

3. **Add OpenAI config**
   **File**: `backend/config.py`
   **Location**: Add to Settings class
   **Changes**:
   ```python
   # OpenAI Configuration
   OPENAI_API_KEY: Optional[str] = Field(default=None, env="OPENAI_API_KEY")
   OPENAI_MODEL: str = Field(default="gpt-4o", env="OPENAI_MODEL")
   ```

4. **Initialize OpenAI client in main**
   **File**: `backend/main.py`
   **Location**: Modify lifespan to initialize OpenAI client
   **Changes**:
   ```python
   from llm.openai_client import OpenAIClient

   @asynccontextmanager
   async def lifespan(app: FastAPI):
       # ... existing LLM clients ...

       # NEW: Initialize OpenAI client
       openai_client = OpenAIClient()
       if openai_client.is_available():
           logger.info("OpenAI client initialized")
       else:
           logger.warning("OpenAI API key not set")
       app.state.openai_llm = openai_client

       yield
   ```

5. **Add llm_source parameter to RAG request**
   **File**: `backend/api/rag_routes.py`
   **Location**: Modify `RAGQueryRequest`
   **Changes**:
   ```python
   class RAGQueryRequest(BaseModel):
       # ... existing fields ...
       llm_source: str = Field(default="local")  # "local", "openai", "claude"
   ```

6. **Route LLM calls in orchestrator**
   **File**: `backend/rag/orchestrator.py`
   **Location**: Modify `__init__` and `query()` methods
   **Changes**:
   ```python
   def __init__(self):
       # ... existing initialization ...
       self.openai_client = None  # Will be set from app state

   async def query(
       self,
       query: str,
       model: str,
       llm_source: str = "local",  # NEW
       # ... other params
   ) -> dict:
       # ... retrieval code unchanged ...

       # NEW: Select LLM based on source
       if llm_source == "openai" and self.openai_client and self.openai_client.is_available():
           llm_client = self.openai_client
       elif llm_source == "claude" and self.cloud_client and self.cloud_client.is_available():
           llm_client = self.cloud_client
       else:
           llm_client = self.llm_client  # Default to local

       # Call selected LLM
       llm_response = await llm_client.generate_explanation(...)
   ```

7. **Pass openai_client to orchestrator**
   **File**: `backend/main.py`
   **Location**: After initializing RAG orchestrator
   **Changes**:
   ```python
   rag_orchestrator = RAGOrchestrator()
   rag_orchestrator.openai_client = openai_client  # NEW
   rag_orchestrator.cloud_client = cloud_client    # NEW (if not already set)
   ```

8. **Add LLM source selector to UI**
   **File**: `src/components/rag/RAGQueryPanel.tsx`
   **Location**: Add radio group for LLM selection
   **Changes**:
   ```tsx
   const [llmSource, setLlmSource] = useState<'local' | 'openai' | 'claude'>('local');

   // In UI:
   <div className="space-y-2">
     <Label>LLM Source</Label>
     <RadioGroup value={llmSource} onValueChange={setLlmSource}>
       <div className="flex items-center space-x-2">
         <RadioGroupItem value="local" id="local" />
         <Label htmlFor="local">Local (Ollama) - Free</Label>
       </div>
       <div className="flex items-center space-x-2">
         <RadioGroupItem value="openai" id="openai" />
         <Label htmlFor="openai">OpenAI (GPT-4) - Uses API quota</Label>
       </div>
       <div className="flex items-center space-x-2">
         <RadioGroupItem value="claude" id="claude" />
         <Label htmlFor="claude">Claude (Anthropic) - Uses API quota</Label>
       </div>
     </RadioGroup>
   </div>
   ```

9. **Update API types and pass llm_source**
   **File**: `src/lib/api.ts`
   **Changes**:
   ```typescript
   export interface RAGQueryRequest {
     // ... existing fields ...
     llm_source?: string;  // NEW
   }
   ```

**Acceptance Criteria**:
- ✅ Can select OpenAI as LLM source
- ✅ Query routes to OpenAI when selected
- ✅ OpenAI responses are higher quality
- ✅ Graceful fallback if API key not set
- ✅ Token usage tracked

---

## Implementation Priority Recommendations

### Quick Wins (Implement First - Low Effort, High Value)
1. **3.2.1** - Debug retrieval endpoint
2. **3.3.1** - Show context chunks
3. **3.3.2** - Markdown formatting

### Core Quality Improvements (Essential for Production)
1. **3.1.1** - Configurable weights
2. **3.1.2** - Topic filtering
3. **3.2.2** - Query logging

### Advanced Features (Nice-to-Have)
1. **3.4.1** - OpenAI integration
2. **3.1.3** - Chunk size experimentation (requires more UI work)

---

## Testing Checklist

After implementing each subsection, verify:

- ✅ Backend endpoints return correct schemas
- ✅ Frontend components render without errors
- ✅ Type errors are resolved (TypeScript + Python)
- ✅ Feature works end-to-end (test in browser)
- ✅ Existing Stage 2 functionality still works
- ✅ No console errors or warnings
- ✅ API calls succeed (check Network tab)
- ✅ Error handling works (test failure cases)

---

**End of Stage 3 Implementation Guide**

---
---

# Stage 4 – Refinement, Evaluation & Robustness

**Status**: 🎯 Ready for Implementation
**Prerequisites**: Stage 2 & 3 must be complete
**Goal**: Production-readiness through quality measurement, error handling, and optional retrieval improvements

---

## Overview

Stage 4 focuses on making the RAG system **production-ready** by:
- Adding evaluation tools to measure retrieval quality
- Fixing error handling gaps (empty index, bad files, embedding failures)
- Completing incomplete endpoints (status metadata)
- Optional: Improving retrieval quality (topic boosting, better deduplication)

Each task is small (~20-40 lines per file) and independently implementable.

---

## Task Checklist

### Task 1: Add Retrieval Quality Metrics Endpoint ⭐ (High Value)

**Goal**: Measure retrieval precision/recall against expected sources for test queries.

**Files to modify**:
1. `backend/rag/evaluation.py` (NEW file)
2. `backend/api/rag_routes.py`

**Implementation**:

**File 1**: Create `backend/rag/evaluation.py`:
```python
from typing import List

def calculate_retrieval_metrics(retrieved_sources: List[str], expected_sources: List[str]) -> dict:
    """Calculate precision, recall, F1 for retrieval."""
    retrieved_set = set(retrieved_sources)
    expected_set = set(expected_sources)

    true_positives = len(retrieved_set & expected_set)
    precision = true_positives / len(retrieved_set) if retrieved_set else 0.0
    recall = true_positives / len(expected_set) if expected_set else 0.0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "precision": round(precision, 3),
        "recall": round(recall, 3),
        "f1_score": round(f1, 3),
        "retrieved_sources": list(retrieved_set),
        "expected_sources": list(expected_set),
        "missing_sources": list(expected_set - retrieved_set),
        "extra_sources": list(retrieved_set - expected_set)
    }
```

**File 2**: Add endpoint to `backend/api/rag_routes.py`:
```python
from backend.rag.evaluation import calculate_retrieval_metrics

class EvaluateRetrievalRequest(BaseModel):
    query: str
    expected_sources: List[str]
    top_k: int = 10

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
```

**Acceptance**: Can POST to `/api/rag/evaluate-retrieval` and get precision/recall scores.

---

### Task 2: Fix Empty Index / Error Handling ⚠️ (Must-Have)

**Goal**: Prevent crashes when ChromaDB empty, files fail to parse, or embeddings timeout.

**Files to modify**:
1. `backend/rag/vector_store.py`
2. `backend/rag/document_loaders.py`
3. `backend/rag/orchestrator.py`

**Implementation**:

**File 1**: In `backend/rag/vector_store.py`, modify `search()` method:
```python
def search(self, query_embedding, top_k=10, ...):
    # Add check at start of method
    if self.collection.count() == 0:
        return []  # Return empty list instead of querying empty collection

    # Rest of method unchanged
```

**File 2**: In `backend/rag/document_loaders.py`, wrap file loading:
```python
def load_documents_from_paths(paths: List[str]) -> List[RawDocument]:
    documents = []
    for dir_path in paths:
        # ... existing path iteration code ...
        for file_path in path_obj.rglob(f"*{ext}"):
            try:
                doc = loader(str(file_path))
                documents.append(doc)
                print(f"Loaded: {file_path.name}")
            except Exception as e:
                print(f"WARNING: Failed to load {file_path.name}: {e}")
                # Continue processing other files instead of crashing
                continue
    return documents
```

**File 3**: In `backend/rag/orchestrator.py`, wrap embedding generation:
```python
async def index_corpus(self, paths: List[str]) -> dict:
    # ... existing document loading and chunking ...

    try:
        print("Generating embeddings...")
        embeddings = self.embedding_service.encode_batch(texts)
        for chunk, emb in zip(all_chunks, embeddings):
            chunk.embedding = emb.tolist()
    except Exception as e:
        print(f"ERROR: Embedding generation failed: {e}")
        return {
            "documents_processed": len(documents),
            "chunks_created": 0,
            "time_elapsed_seconds": time.time() - start_time,
            "error": str(e)
        }

    # ... rest of method ...
```

**Acceptance**: System doesn't crash on empty index, bad files, or embedding failures.

---

### Task 3: Complete Status Endpoint Metadata 📊 (Must-Have)

**Goal**: Return real document count and vector store size (not "N/A" and 0.0).

**Files to modify**:
1. `backend/rag/vector_store.py`
2. `backend/rag/orchestrator.py`

**Implementation**:

**File 1**: Add methods to `backend/rag/vector_store.py`:
```python
def get_document_count(self) -> int:
    """Get count of unique documents."""
    try:
        all_metadata = self.collection.get()['metadatas']
        unique_sources = set(m.get('source_path') for m in all_metadata if m.get('source_path'))
        return len(unique_sources)
    except:
        return 0

def get_collection_size_mb(self) -> float:
    """Estimate collection size in MB."""
    try:
        chunk_count = self.collection.count()
        # Rough estimate: ~1KB per chunk (text + embedding + metadata)
        return round(chunk_count * 1.0 / 1024, 2)
    except:
        return 0.0
```

**File 2**: Update `backend/rag/orchestrator.py` `get_status()` method:
```python
def get_status(self) -> dict:
    """Get RAG system status."""
    return {
        "indexed_documents": self.vector_store.get_document_count(),  # NEW
        "indexed_chunks": self.vector_store.collection.count(),
        "embedding_model": "all-MiniLM-L6-v2",
        "vector_store_size_mb": self.vector_store.get_collection_size_mb()  # NEW
    }
```

**Acceptance**: `/api/rag/status` returns real numbers instead of "N/A" and 0.0.

---

### Task 4: Topic-Aware Relevance Boosting ✅ COMPLETE

**Goal**: Boost scores when query tags match document topics (not just filter).

**Status**: ✅ **COMPLETE** (Implemented in `backend/rag/retrieval.py`)

**Files modified**:
1. `backend/rag/retrieval.py`

**Implementation**:

Topic boosting logic implemented in `retrieve()` method (lines 96-112):
- Uses set intersection to find matching topics between query and chunk
- Applies additive boost: +0.1 per matching topic, capped at +0.3
- Debug logging added to show when boosts are applied
- Logic executes after hybrid scoring, before final sorting

**Acceptance**: ✅ Queries with tags get higher scores for chunks with matching topics. Verified working with debug logging.

---

### Task 5: Improve Deduplication Strategy 🔧 (Optional Enhancement)

**Goal**: Keep top 3 chunks per document (instead of just 1) for multi-section docs.

**Files to modify**:
1. `backend/rag/config.py`
2. `backend/rag/retrieval.py`

**Implementation**:

**File 1**: Add to `backend/rag/config.py`:
```python
MAX_CHUNKS_PER_DOC = 3  # Keep top N chunks per source document
```

**File 2**: In `backend/rag/retrieval.py`, modify deduplication logic:
```python
from collections import defaultdict
from .config import MAX_CHUNKS_PER_DOC

# In retrieve() method, replace deduplication section:
chunks_per_source = defaultdict(list)
for rc in retrieved_chunks:
    source = rc.chunk.source_path
    if len(chunks_per_source[source]) < MAX_CHUNKS_PER_DOC:
        chunks_per_source[source].append(rc)

deduped_chunks = []
for chunks_list in chunks_per_source.values():
    deduped_chunks.extend(chunks_list)
deduped_chunks.sort(key=lambda x: x.combined_score, reverse=True)
```

**Acceptance**: Multiple chunks from same document appear in results if they score well.

---

### Task 6: Add Chunk Size Comparison Script 🧪 (Evaluation Tool)

**Goal**: Test retrieval quality with different chunk sizes (500, 800, 1200).

**Files to create**:
1. `backend/test_chunk_sizes.py` (NEW file)

**Implementation**:

Create `backend/test_chunk_sizes.py`:
```python
"""CLI script to compare retrieval quality across chunk sizes."""
import asyncio
from rag.orchestrator import RAGOrchestrator
from rag.evaluation import calculate_retrieval_metrics

TEST_QUERIES = [
    {"query": "What are dollar risks?", "expected": ["Dollar_Email.msg"]},
    {"query": "Top trade ideas for 2025?", "expected": ["Goldman_Report.pdf"]},
]

async def test_chunk_size(chunk_size: int, overlap: int):
    """Test retrieval with given chunk size."""
    # Re-index with specified chunk size
    # (Modify config temporarily or pass as parameter)

    # Run test queries
    results = []
    for test in TEST_QUERIES:
        # Retrieve
        retrieved = rag.retriever.retrieve(test["query"], top_k=10)
        sources = [rc.chunk.filename for rc in retrieved.chunks]

        # Calculate metrics
        metrics = calculate_retrieval_metrics(sources, test["expected"])
        results.append(metrics)

    return results

# Compare chunk sizes and print table
```

**Acceptance**: Can run script and see which chunk size yields best precision/recall.

---

### Task 7: Add Query History to Debug Page 🔍 (Optional UX)

**Goal**: Show query history in RAGDebugPage with performance metrics.

**Files to modify**:
1. `src/pages/RAGDebugPage.tsx`
2. `backend/api/rag_routes.py` (ensure `/rag/logs` returns data)

**Implementation**:

**File 1**: Add history tab to `src/pages/RAGDebugPage.tsx`:
```tsx
const [historyLogs, setHistoryLogs] = useState([]);

useEffect(() => {
  // Fetch logs on mount
  fetch('http://localhost:5174/api/rag/logs?limit=20')
    .then(res => res.json())
    .then(data => setHistoryLogs(data.logs));
}, []);

// Add Tabs component with "Retrieval" and "History" tabs
<Tabs defaultValue="retrieval">
  <TabsList>
    <TabsTrigger value="retrieval">Debug Retrieval</TabsTrigger>
    <TabsTrigger value="history">Query History</TabsTrigger>
  </TabsList>

  <TabsContent value="history">
    {historyLogs.map(log => (
      <div key={log.timestamp}>
        <strong>{log.query}</strong> - {log.total_time_ms}ms
        <div>Sources: {log.retrieved_sources.join(', ')}</div>
      </div>
    ))}
  </TabsContent>
</Tabs>
```

**Acceptance**: Debug page shows recent queries with timing and sources used.

---

## Implementation Priority

**Phase 1 - Must Implement (Production Blockers)**:
1. ✅ Task 2 - Error handling (prevents crashes)
2. ✅ Task 3 - Status endpoint completion (accurate monitoring)

**Phase 2 - High Value Evaluation**:
1. ✅ Task 1 - Retrieval metrics (measure quality)
2. ✅ Task 6 - Chunk size comparison (optimize parameters)

**Phase 3 - Optional Enhancements**:
1. Task 4 - Topic boosting (improve relevance)
2. Task 5 - Better deduplication (handle multi-section docs)
3. Task 7 - Query history UI (debugging convenience)

---

## Testing Checklist

After implementing each task:

- ✅ No TypeScript/Python type errors
- ✅ Backend starts without errors
- ✅ Existing RAG functionality still works (regression test)
- ✅ New feature works as described
- ✅ Error cases handled gracefully
- ✅ API endpoints return correct schemas
- ✅ Frontend components render without errors (if applicable)

---

## Acceptance Criteria for Stage 4 Completion

After Stage 4:
- ✅ System handles empty ChromaDB gracefully (no crash)
- ✅ Bad files don't stop indexing (warnings logged, continue)
- ✅ Status endpoint shows real document count and size
- ✅ Can evaluate retrieval quality with test queries
- ✅ Can compare chunk sizes systematically
- ✅ (Optional) Topics boost relevance scores
- ✅ (Optional) Multiple chunks per document retained if high-scoring
- ✅ (Optional) Query history visible in debug UI

---

**End of Stage 4 Implementation Guide**

---

## Stage 5 – Production Polish + Investment Workflows

**Goal**: Enhance the RAG system with domain-specific features tailored to investment analysts' daily workflows, tighter metadata integration, and UX refinements for production use.

**Scope**: 6 tasks focused on investment-specific queries, metadata-driven answer quality, and production-ready polish.

---

### Task 1: "Top Trade Ideas" Workflow Endpoint ✅

**Status**: COMPLETE

**Goal**: Create a specialized endpoint that extracts and ranks trade ideas from recent research documents, leveraging recency scores and topics.

**Files implemented**:
1. ✅ `backend/api/rag_routes.py` - Added `POST /api/rag/trade-ideas` endpoint
2. ✅ `backend/rag/trade_ideas_extractor.py` (NEW file) - Business logic with `extract_trade_ideas()` function
3. ✅ `src/components/rag/TradeIdeasPanel.tsx` (NEW file) - UI component with filters and results display
4. ✅ `src/pages/RAGPage.tsx` - Added "Trade Ideas" tab alongside "Query" tab
5. ✅ `src/lib/api.ts` - Added `fetchTradeIdeas()` API client function

**Implementation details**:
- **Backend**: 
  - New endpoint accepts `{topics: List[str], days_back: int, top_k: int, llm_source: str}`
  - Reuses existing RAG retrieval pipeline with high recency weight (0.7)
  - LLM extraction with robust JSON parsing and fallback strategies
  - Returns `TradeIdea` objects with label, direction, rationale, source, date, score
- **Frontend**:
  - Time period slider (7-180 days, default 30)
  - Chunks to analyze slider (5-50, default 20)
  - Multi-select topics filter (reuses existing topics endpoint)
  - LLM source selector (Local/OpenAI/Claude)
  - Color-coded direction badges (green=Long/Overweight, red=Short/Underweight)
  - Responsive 2-column layout with loading/error states

**Acceptance criteria**:
- ✅ Can filter by topics (e.g., "Equities only") and date range (e.g., "last 14 days")
- ✅ Output shows 5-10 trade ideas with format: "[Long European Banks] - Rising rates support NIM expansion (Source: Goldman_Report.pdf, 2025-10-15)"
- ✅ Trade ideas are sorted by recency score (most recent research first)
- ✅ Full type safety (no `any` types in TypeScript)
- ✅ Graceful error handling and empty states

---

### ✅ Task 2: Risk Summary by Topic Workflow

**Status**: COMPLETE

**Goal**: Create a specialized query mode that aggregates key risks across documents filtered by topic or sector.

**Files implemented**:
1. ✅ `backend/api/rag_routes.py` - Added `POST /api/rag/risk-summary` endpoint
2. ✅ `backend/rag/risk_summarizer.py` (NEW file) - Risk extraction business logic
3. ✅ `src/components/rag/RiskSummaryPanel.tsx` (NEW file) - Risk summary UI component
4. ✅ `src/pages/RAGPage.tsx` - Added "Risk Summary" tab (3-tab layout)
5. ✅ `src/lib/api.ts` - Added `fetchRiskSummary()` client function

**Implementation details**:
- **Backend**: 
  - `RiskSummaryRequest` model with `topic`, `investment_description`, `llm_source` fields
  - `RiskSummaryResponse` model returning markdown-formatted risk summary with metadata
  - Endpoint retrieves 15 chunks (higher than normal for multiple risk dimensions) with topic filtering
  - Reuses existing RAG retrieval infrastructure with 70/30 relevance/recency weighting
  - `summarize_risks()` async function in risk_summarizer.py with specialized LLM prompt
  - LLM prompt asks for 5 most important risks formatted as: `**Risk Name**: Explanation [Source: filename]`
  - Supports Local/OpenAI/Claude LLM sources with proper error handling
- **Frontend**:
  - Two-pane layout: Configuration (left) + Results (right)
  - Topic text input + Investment thesis textarea + LLM source selector
  - Orange-themed risk display with AlertTriangle icon and colored borders
  - Markdown rendering using existing `MarkdownAnswer` component
  - Input validation, loading states, error handling, clear results button
  - Consistent styling with TradeIdeasPanel (typography, spacing, Card layout)

**Acceptance criteria**:
- ✅ Can enter topic filter (e.g., "European Banks") and get risk summary specific to that sector
- ✅ Output shows 5 key risks as markdown bullet points with source references
- ✅ Risks are sourced from multiple documents (top 15 chunks analyzed)
- ✅ Type-safe API client with camelCase↔snake_case field mapping
- ✅ Graceful error handling for missing documents and LLM failures

---

### ✅ Task 3: Metadata-Enhanced Answer Display

**Status**: COMPLETE

**Goal**: Surface retrieval metadata (relevance scores, recency, topics) directly in the answer UI to improve transparency and trust.

**Files implemented**:
1. ✅ `backend/api/rag_routes.py` - Extended `RAGQueryResponse` model
2. ✅ `backend/rag/orchestrator.py` - Included chunk metadata in response
3. ✅ `src/components/rag/RAGQueryPanel.tsx` - Display metadata badges
4. ✅ `src/components/rag/RAGSourceList.tsx` - Show scores per source
5. ✅ `src/lib/api.ts` - Updated TypeScript interfaces
6. ✅ `src/pages/RAGPage.tsx` - Integrated metadata state management

**Implementation details**:
- **Backend**:
  - Added `avg_relevance_score`, `avg_recency_score`, `topics_covered` to `RAGQueryResponse` model
  - Enhanced `sources` field with per-chunk scores: `relevance_score`, `recency_score`, `combined_score`, `topics`, `created_at`
  - Orchestrator calculates averages across all retrieved chunks and collects unique topics
  - All scores rounded to 3 decimals for consistency
- **Frontend**:
  - Aggregate metadata badges in Answer card header (green for relevance, blue for recency, purple for topics)
  - Per-source metadata display in RAGSourceList: Score badges with color coding (primary=combined, green=relevance, blue=recency)
  - Topics displayed as secondary badges per source
  - Conditional rendering: only shows metadata if present (graceful degradation)
  - Updated TypeScript interfaces: `RAGQueryResponse` and `RAGSource` with optional metadata fields
  - State management in RAGPage for avg scores and topics covered

**Acceptance criteria**:
- ✅ Average relevance and recency scores displayed in UI after query
- ✅ Topics covered by retrieved chunks shown as badges
- ✅ Individual source cards show per-chunk scores
- ✅ Color-coded badges for quick visual parsing (green=relevance, blue=recency, purple=topics)
- ✅ Backward compatible: no errors if metadata missing

---

### Task 4: Quick Clipboard Export for Client Emails ✅ COMPLETE

**Status**: ✅ **COMPLETE**

**Goal**: Add one-click export functionality that formats RAG answers as polished, client-ready email text.

**Files modified**:
1. ✅ `backend/rag/email_formatter.py` (NEW file) - Formatting logic
2. ✅ `src/components/rag/RAGQueryPanel.tsx` - Added "Copy as Email" button
3. ✅ `src/lib/api.ts` - No changes needed (client-side only)

**Implementation notes**:
- ✅ File 1: Created `format_as_email(answer: str, sources: List[dict], query: str) -> str` that returns:
  ```
  Subject: Investment Insight - [Query]

  Dear [Client],

  [Answer with bullets]

  This analysis is based on the following research:
  - [Source 1 citation]
  - [Source 2 citation]

  Please let me know if you have any questions.

  Best regards,
  [Your Name]
  ```
- ✅ File 2: Added "Copy as Email" button in Answer card header with Mail icon
- ✅ On click: Formats answer using mirrored `formatAsEmail()` TypeScript function and copies to clipboard
- ✅ Shows visual feedback: Button changes to "Copied" with checkmark for 2 seconds
- ✅ Button disabled when no answer exists

**Acceptance criteria**:
- ✅ "Copy as Email" button appears in results section (Answer card header)
- ✅ Clicking copies formatted email template to clipboard
- ✅ Email includes answer, citations, and professional greeting/closing
- ✅ Frontend-only implementation (no new backend endpoint)

---

### Task 5: Recent Documents Dashboard ✅ COMPLETE

**Status**: ✅ **COMPLETE**

**Goal**: Add a dashboard view showing the 20 most recently indexed documents with metadata (date, topics, chunk count).

**Files modified**:
1. ✅ `backend/api/rag_routes.py` - Added new endpoint
2. ✅ `backend/rag/vector_store.py` - Added method to query recent documents
3. ✅ `src/pages/RAGRecentDocumentsPage.tsx` (NEW file) - Dashboard UI
4. ✅ `src/App.tsx` - Added route `/rag/recent`
5. ✅ `src/lib/api.ts` - Added TypeScript client for endpoint
6. ✅ `src/pages/RAGPage.tsx` - Added "Recent Documents" button in header

**Implementation notes**:
- ✅ File 1: Added `GET /api/rag/recent-documents?limit=20` endpoint (limit capped at 100)
- ✅ File 2: Added `get_recent_documents(limit: int) -> List[dict]` method that:
  - Queries ChromaDB metadata for unique documents
  - Groups chunks by source_path (document identity)
  - Sorts by `created_at` timestamp (descending, handles None dates)
  - Returns: `[{filename, date, topics, chunk_count, file_size_mb}, ...]`
- ✅ File 3: Created table view with columns: Filename (clickable), Date, Topics (as badges), Chunks, Size
  - Sortable by Date, Filename, Chunks, and Size
  - Click filename to navigate to `/rag?doc={filename}`
  - Loading, error, and empty states handled
- ✅ File 4: Added route and "Recent Documents" button in RAG page header (top-right)

**Acceptance criteria**:
- ✅ Can view 20 most recent documents in a sortable table
- ✅ Table shows date, topics, chunk count, and file size
- ✅ Clicking filename navigates to RAG page with document hint (optional enhancement)

---

### Task 6: Bloomberg Email Subject Line Extraction

**Status**: ✅ COMPLETE

**Goal**: Fix citation format to use actual email subject lines instead of filenames for Bloomberg MSG files.

**Files modified**:
1. `backend/rag/models.py` - Added `subject: Optional[str] = None` field to RawDocument (line 14) and Chunk (line 37)
2. `backend/rag/document_loaders.py` - Pass subject from parsed email to RawDocument (line 119)
3. `backend/rag/chunking.py` - Propagate subject from RawDocument to Chunk (line 77)
4. `backend/rag/vector_store.py` - Store subject in ChromaDB metadata (line 56), restore on retrieval (line 130)
5. `backend/rag/citation_formatter.py` - Conditional logic to prefer subject for MSG files (lines 24-28)
6. `backend/rag/test_citation_formatter.py` - NEW: 4 test cases for citation formatting

**Implementation details**:
- Email parsing already extracted subject via `parse_bloomberg_msg()` - no changes needed
- Subject flows through: ParsedEmail → RawDocument.subject → Chunk.subject → ChromaDB metadata → format_citation()
- Citation logic: If `chunk.doc_type == "msg" and chunk.subject`, use `[{subject}, {date}, {sender}]`
- Fallback: Non-emails or emails without subject use `[{filename}, {date}, {title}]`
- Tests cover: emails with/without subject, PDFs, missing dates

**Acceptance criteria**:
- ✅ Bloomberg email citations show subject line instead of filename (e.g., "[Dollar Risks in 2025, 2025-10-15, Bloomberg Research]")
- ✅ Non-email documents still use filename as before
- ✅ Re-indexing corpus updates citations correctly

---

## Implementation Priority for Stage 5

**Phase 1 - Investment Workflows** (High impact):
1. ✅ Task 1 - Top Trade Ideas (COMPLETE)
2. ✅ Task 2 - Risk Summary by Topic (COMPLETE)

**Phase 2 - Metadata & UX** (Quality of life):
3. ✅ Task 3 - Metadata-Enhanced Display (COMPLETE)
4. ✅ Task 4 - Quick Clipboard Export (COMPLETE)

**Phase 3 - Polish** (Nice-to-have):
5. ✅ Task 5 - Recent Documents Dashboard (COMPLETE)
6. ✅ Task 6 - Bloomberg Subject Line Fix (COMPLETE)

---

## Acceptance Criteria for Stage 5 Completion

After Stage 5:
- ✅ "Top Trade Ideas" workflow extracts actionable recommendations from recent research (COMPLETE)
- ✅ "Risk Summary" workflow aggregates risks by topic/sector (COMPLETE)
- ✅ Answer display shows relevance scores, recency scores, and topics covered (COMPLETE)
- ✅ One-click "Copy as Email" formats answers for client communication (COMPLETE)
- ✅ Recent documents dashboard shows indexed corpus at a glance (COMPLETE)
- ✅ Bloomberg email citations use subject lines instead of filenames (COMPLETE)

**Stage 5 Status: 6/6 Tasks Complete (100%)**

---

**End of Stage 5 Implementation Guide**

---

## Local Models Registry

**Location**: `backend/config.py`

The `AVAILABLE_LOCAL_MODELS` constant is the single source of truth for local Ollama models. It defines which models are exposed via the `/models` API endpoint and displayed in the frontend.

**Structure**:
```python
AVAILABLE_LOCAL_MODELS = [
    {"id": "model-id", "name": "Human Readable Name", "recommended": "category"},
    ...
]
```

**Adding new local models**:
1. Edit `AVAILABLE_LOCAL_MODELS` in `backend/config.py`
2. Pull the model in Ollama: `ollama pull <model-id>`
3. Restart the backend server

The system will automatically detect which registered models are actually available in Ollama and only expose those to the frontend.

**Note**: If `OLLAMA_MODEL` in `.env` is set to a model not in the registry, a warning will be logged but the system will continue to function.

---

## Embedding Model Configuration

**Important**: When changing the embedding model, always check the status endpoint and re-index if needed.

**How to change embedding models**:
1. Update `EMBEDDING_MODEL` in `backend/.env` (e.g., change from `sentence-transformers/all-MiniLM-L6-v2` to `sentence-transformers/all-mpnet-base-v2`)
2. Check status: `GET /api/rag/status`
3. If `embedding_mismatch: true`, re-index all documents: `POST /api/rag/index`

**Status endpoint fields**:
- `embedding_model_configured`: Current model from `.env`
- `embedding_model_indexed`: Model used to build the current index (stored in ChromaDB metadata)
- `embedding_mismatch`: Boolean flag indicating if configured ≠ indexed
- `embedding_mismatch_warning`: Non-null warning message if mismatch detected

**Why this matters**: Semantic search requires query embeddings to be generated with the same model used for document embeddings. Using mismatched models will produce poor retrieval results.

**API Indexing with Custom Embedding Model**:

The `POST /api/rag/index` endpoint now accepts an optional `embedding_model` parameter:

```bash
curl -X POST http://localhost:5174/api/rag/index \
  -H "Content-Type: application/json" \
  -d '{
    "paths": ["C:\\Research\\Reports"],
    "embedding_model": "sentence-transformers/all-mpnet-base-v2"
  }'
```

- If `embedding_model` is provided, it must be a valid ID from `AVAILABLE_EMBEDDING_MODELS`
- If invalid, returns 400 error with list of valid model IDs
- If omitted, uses `EMBEDDING_MODEL` from `.env` / settings
- The specified model is validated and used only for that indexing run
- The model used is stored in ChromaDB metadata and reflected in `/api/rag/status`

**Frontend Integration**:
- **Embedding model registry**: `AVAILABLE_EMBEDDING_MODELS` in `backend/config.py` defines the list of available models
- **API endpoint**: `GET /api/rag/embedding-models` returns the registry (used by frontend dropdown)
- **Frontend helpers**: Use `fetchEmbeddingModels()` from `src/lib/api.ts` to load available models
- **Status fields**: `RAGStatusResponse` includes `embedding_model_configured`, `embedding_model_indexed`, `embedding_mismatch`, and `embedding_mismatch_warning`
- **RAGIndexingPage**: Displays embedding model dropdown, shows configured vs indexed model, and displays prominent warning alert when mismatch is detected
- **Dynamic embedding selection**: The frontend dropdown is fully wired to the backend - selected embedding model is sent in `IndexRequest.embedding_model` when triggering indexing

The RAG Indexing page (`/rag/indexing`) now provides full visibility into embedding model configuration and alerts users when re-indexing is needed. Users can select any available embedding model from the dropdown, and the selection will be used for the next indexing run. The .env EMBEDDING_MODEL setting serves as the default but can be overridden per run.

---

## Indexing Progress Tracking

The backend now tracks indexing progress in real-time and exposes it via `GET /api/rag/index-status`.

**Progress State Structure**:
```json
{
  "in_progress": false,
  "current_document": null,
  "processed_documents": 0,
  "total_documents": 0,
  "progress_percent": 0.0,
  "phase": null,
  "last_run_duration_seconds": null,
  "last_run_completed_at": null
}
```

**Progress Phases**:
- `loading` (0-20%): Loading documents from filesystem
- `chunking` (20-40%): Splitting documents into chunks
- `embedding` (40-70%): Generating embeddings
- `storing` (70-100%): Adding to vector store

**Implementation Details**:
- Progress state is stored in `RAGOrchestrator.indexing_state` instance variable
- `index_corpus()` updates state throughout the indexing pipeline
- `load_documents_from_paths()` accepts optional `progress_callback` for fine-grained loading progress
- State is cleaned up in `finally` block to ensure consistency even on errors

**Frontend Integration (COMPLETE)**:
- ✅ `fetchIndexStatus()` function in `src/lib/api.ts` with TypeScript `IndexStatus` interface
- ✅ Automatic polling every 3 seconds while indexing is active
- ✅ Progress card displays:
  - Real-time progress bar with percentage
  - Current phase badge (loading/chunking/embedding/storing)
  - Current document being processed
  - Document count (processed/total)
- ✅ Last run stats display when idle (completion time and duration)
- ✅ "Run Indexing" button disabled when `in_progress: true`

**Usage**:
The RAG indexing page (`/rag/indexing`) automatically handles all progress tracking. When indexing starts, a blue progress card appears with an animated spinner icon. When complete, it disappears and shows the last run timestamp in the Current Index Status card.

---

## NLTK Data Management

NLTK resources (`punkt` and `punkt_tab`) are required for sentence tokenization during text chunking. These are **automatically downloaded** on first use by `backend/rag/chunking.py`.

**Auto-Download Behavior**:
- When `chunking.py` is first imported (at backend startup), `_ensure_nltk_data()` runs automatically
- Checks if `tokenizers/punkt` and `tokenizers/punkt_tab` are available
- If missing, downloads them using `nltk.download()` with `quiet=True`
- Logs download status: "Downloading missing NLTK data" → "NLTK data downloaded successfully"

**Error Handling**:
If automatic download fails (network issues, permissions, etc.), a `RuntimeError` is raised with clear instructions:
```
Failed to download NLTK data for chunking.
Please run the following command manually:
    python -m nltk.downloader punkt punkt_tab
Original error: <exception details>
```

**Startup Verification**:
`backend/main.py` imports `backend.rag.chunking` during startup to trigger NLTK data verification early, before the first indexing operation. This ensures any download issues are caught immediately with clear error messages in the startup logs.

**Manual Installation** (if needed):
```bash
python -m nltk.downloader punkt punkt_tab
```

See `claude.md` for additional details on NLTK dependencies.