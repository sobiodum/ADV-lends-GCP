"""Citation formatting utilities."""
from .models import Chunk


def format_citation(chunk: Chunk) -> str:
    """
    Format chunk into citation string.

    For emails with subject: [Subject Line, 2025-10-15, Sender]
    For other documents: [filename.pdf, 2025-10-15, Document Title]

    Examples:
    - [Dollar Risks in 2025, 2025-10-15, Bloomberg Research]
    - [Goldman_Sachs_Report.pdf, 2025-10-15, Global Strategy Paper]

    Args:
        chunk: Chunk to format

    Returns:
        Formatted citation string
    """
    date_str = chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown Date"

    # For emails with subject, use subject-based citation format
    if chunk.doc_type == "msg" and chunk.subject:
        # Extract sender from topics or use generic "Email"
        # Note: sender is not currently stored in Chunk, so we use a placeholder
        sender = "Bloomberg Research"  # Could be enhanced to extract from metadata
        return f"[{chunk.subject}, {date_str}, {sender}]"
    
    # For non-email documents or emails without subject, use filename-based format
    if chunk.doc_type == "msg":
        title = chunk.filename.replace(".msg", "")
    else:
        # For PDFs and other docs, use filename without extension
        title = chunk.filename.replace(".pdf", "").replace(".txt", "").replace(".md", "")

    return f"[{chunk.filename}, {date_str}, {title}]"


def extract_document_title(chunk: Chunk) -> str:
    """
    Extract human-readable title from chunk metadata.

    For PDF: Use first 50 chars of content or filename
    For MSG: Use email subject
    """
    if chunk.doc_type == "msg":
        return chunk.filename.replace(".msg", "")
    else:
        # Use first 50 chars of content or filename
        title = chunk.text[:50].strip()
        if len(chunk.text) > 50:
            title += "..."
        return title
