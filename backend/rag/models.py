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
    subject: Optional[str] = None   # Email subject (for MSG files)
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
    subject: Optional[str] = None   # Email subject (for MSG files)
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
