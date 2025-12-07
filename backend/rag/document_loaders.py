"""Multi-format document loading."""
import logging
import fitz  # PyMuPDF
import pandas as pd
from pathlib import Path
from datetime import datetime
from typing import List, Callable, Optional
from docx import Document
from .models import RawDocument
from .email_parsing import parse_bloomberg_msg

logger = logging.getLogger(__name__)


def load_pdf(path: str) -> RawDocument:
    """Load PDF using PyMuPDF (fitz)."""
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


def load_txt(path: str) -> RawDocument:
    """Load plain text file."""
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


def load_md(path: str) -> RawDocument:
    """Load markdown file (treat as text)."""
    with open(path, 'r', encoding='utf-8', errors='ignore') as f:
        text = f.read()

    created_at = datetime.fromtimestamp(Path(path).stat().st_mtime)

    return RawDocument(
        content=text,
        source_path=path,
        filename=Path(path).name,
        doc_type="md",
        created_at=created_at
    )


def load_csv(path: str) -> RawDocument:
    """Load CSV and convert to text representation."""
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


def load_excel(path: str) -> RawDocument:
    """Load XLS/XLSX using openpyxl or pandas."""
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


def load_docx(path: str) -> RawDocument:
    """Load DOCX using python-docx."""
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


def load_msg(path: str) -> RawDocument:
    """
    Load MSG file (delegates to email_parsing.py for Bloomberg-specific logic).
    Returns RawDocument with topics in metadata and subject field.
    """
    parsed_email = parse_bloomberg_msg(path)

    return RawDocument(
        content=parsed_email.body,
        source_path=path,
        filename=Path(path).name,
        doc_type="msg",
        created_at=parsed_email.sent_at,
        subject=parsed_email.subject,
        metadata={
            "subject": parsed_email.subject,
            "sender": parsed_email.sender,
            "topics": parsed_email.topics
        }
    )


# Mapping of file extensions to loader functions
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


def load_documents_from_paths(
    paths: List[str], 
    progress_callback: Optional[Callable[[str, int, int], None]] = None
) -> List[RawDocument]:
    """
    Scan multiple directories and load all supported documents.

    Args:
        paths: List of directory paths to scan
        progress_callback: Optional callback function called after each document is loaded.
                          Signature: (filename: str, idx: int, total: int) -> None

    Returns:
        List of RawDocument objects

    Raises:
        ValueError: If any path doesn't exist
    """
    documents = []
    
    # First, collect all file paths to know total count
    all_file_paths = []
    for dir_path in paths:
        path_obj = Path(dir_path)
        if not path_obj.exists():
            raise ValueError(f"Path does not exist: {dir_path}")
        
        for ext in LOADERS.keys():
            for file_path in path_obj.rglob(f"*{ext}"):
                all_file_paths.append((file_path, ext))
    
    total_files = len(all_file_paths)

    # Now load documents with progress tracking
    for idx, (file_path, ext) in enumerate(all_file_paths):
        try:
            loader = LOADERS[ext]
            doc = loader(str(file_path))
            documents.append(doc)
            logger.info(f"Loaded: {file_path.name} ({idx + 1}/{total_files})")
            
            # Call progress callback if provided
            if progress_callback:
                progress_callback(file_path.name, idx, total_files)
        except Exception as e:
            logger.warning(f"Failed to load {file_path.name}: {e}")
            # Continue processing other files instead of crashing
            continue

    return documents
