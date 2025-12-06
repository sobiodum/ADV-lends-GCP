"""
Simple test for citation formatter.
Run with: python -m pytest backend/rag/test_citation_formatter.py
"""
from datetime import datetime
from .models import Chunk
from .citation_formatter import format_citation


def test_citation_with_email_subject():
    """Test citation format for email with subject line."""
    chunk = Chunk(
        text="Some email content about dollar risks",
        source_path="/path/to/email.msg",
        filename="dollar_email.msg",
        doc_type="msg",
        chunk_index=0,
        created_at=datetime(2025, 10, 15),
        subject="Dollar Risks in 2025",
        topics=["FX", "Dollar"]
    )
    
    citation = format_citation(chunk)
    
    # Should use subject-based format
    assert "Dollar Risks in 2025" in citation
    assert "2025-10-15" in citation
    assert "Bloomberg Research" in citation
    # Should NOT use filename in citation for emails with subject
    assert citation.startswith("[Dollar Risks")


def test_citation_with_email_no_subject():
    """Test citation format for email without subject (fallback to filename)."""
    chunk = Chunk(
        text="Some email content",
        source_path="/path/to/email.msg",
        filename="old_email.msg",
        doc_type="msg",
        chunk_index=0,
        created_at=datetime(2025, 10, 15),
        subject=None,  # No subject
        topics=[]
    )
    
    citation = format_citation(chunk)
    
    # Should fall back to filename-based format
    assert "old_email.msg" in citation
    assert "2025-10-15" in citation


def test_citation_with_pdf():
    """Test citation format for non-email document (PDF)."""
    chunk = Chunk(
        text="Some PDF content",
        source_path="/path/to/report.pdf",
        filename="Goldman_Sachs_Report.pdf",
        doc_type="pdf",
        chunk_index=0,
        created_at=datetime(2025, 10, 15),
        subject=None,
        topics=[]
    )
    
    citation = format_citation(chunk)
    
    # Should use filename-based format
    assert "Goldman_Sachs_Report.pdf" in citation
    assert "2025-10-15" in citation
    assert "Goldman_Sachs_Report" in citation


def test_citation_no_date():
    """Test citation format when date is missing."""
    chunk = Chunk(
        text="Some content",
        source_path="/path/to/doc.txt",
        filename="document.txt",
        doc_type="txt",
        chunk_index=0,
        created_at=None,  # No date
        subject=None,
        topics=[]
    )
    
    citation = format_citation(chunk)
    
    # Should handle missing date gracefully
    assert "document.txt" in citation
    assert "Unknown Date" in citation


if __name__ == "__main__":
    # Run tests manually
    print("Running citation formatter tests...")
    
    test_citation_with_email_subject()
    print("✓ Email with subject test passed")
    
    test_citation_with_email_no_subject()
    print("✓ Email without subject test passed")
    
    test_citation_with_pdf()
    print("✓ PDF citation test passed")
    
    test_citation_no_date()
    print("✓ No date test passed")
    
    print("\nAll tests passed! ✓")
