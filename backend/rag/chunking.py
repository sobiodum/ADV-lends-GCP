"""Text chunking with metadata preservation."""
import nltk
from typing import List
import logging
from .models import RawDocument, Chunk
from .config import CHUNK_SIZE, CHUNK_OVERLAP

logger = logging.getLogger(__name__)


def _ensure_nltk_data() -> None:
    """Ensure required NLTK data is available.
    
    Automatically downloads punkt and punkt_tab if missing.
    Raises RuntimeError with helpful instructions if download fails.
    """
    required_resources = ['tokenizers/punkt', 'tokenizers/punkt_tab']
    missing: list[str] = []

    for resource in required_resources:
        try:
            nltk.data.find(resource)
        except LookupError:
            missing.append(resource)

    if not missing:
        return

    logger.info(f"Downloading missing NLTK data: {missing}")
    try:
        nltk.download('punkt', quiet=True)
        nltk.download('punkt_tab', quiet=True)
        logger.info("NLTK data downloaded successfully")
    except Exception as e:
        raise RuntimeError(
            "Failed to download NLTK data for chunking. "
            "Please run the following command manually:\n"
            "    python -m nltk.downloader punkt punkt_tab\n"
            f"Original error: {e}"
        ) from e


# Ensure NLTK data is available at module import
_ensure_nltk_data()


def chunk_text(text: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> List[str]:
    """
    Low-level text chunking with sliding window.

    Strategy:
    1. Split on sentence boundaries using NLTK
    2. Build chunks respecting chunk_size limit
    3. Apply sliding window with overlap

    Args:
        text: Input text
        chunk_size: Max characters per chunk
        overlap: Overlap between chunks

    Returns:
        List of text chunks
    """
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
            subject=doc.subject,
            topics=doc.metadata.get("topics", []) if doc.doc_type == "msg" else []
        )
        chunks.append(chunk)

    return chunks
