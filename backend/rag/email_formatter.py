"""
Email Formatter - Format RAG answers as client-ready email drafts

Pure utility module for formatting RAG query results into professional email templates.
No API dependencies - designed for both backend reference and frontend mirroring.
"""
from typing import List, Dict


def format_as_email(answer: str, sources: List[Dict], query: str) -> str:
    """
    Format RAG answer and sources as a client-ready email draft.
    
    Args:
        answer: The LLM-generated answer text (may contain markdown)
        sources: List of source dictionaries with citation/filename/title
        query: The original query text
        
    Returns:
        Formatted email string with subject, greeting, answer, sources, and closing
    """
    # Subject line with query
    subject = f"Subject: Investment Insight - {query}"
    
    # Standard greeting
    greeting = "Dear [Client],"
    
    # Build research citations list
    research_lines = []
    if sources and len(sources) > 0:
        research_lines.append("This analysis is based on the following research:")
        for source in sources:
            # Try to get a meaningful label from the source
            # Priority: citation > filename > title > fallback
            label = (
                source.get("citation") or 
                source.get("filename") or 
                source.get("title") or 
                "Unknown source"
            )
            research_lines.append(f"- {label}")
    
    # Standard closing
    closing_lines = [
        "",
        "Please let me know if you have any questions.",
        "",
        "Best regards,",
        "[Your Name]"
    ]
    
    # Assemble all parts
    email_parts = [
        subject,
        "",
        greeting,
        "",
        answer or "",
        ""
    ]
    
    # Add research section if present
    if research_lines:
        email_parts.extend(research_lines)
        email_parts.append("")
    
    # Add closing
    email_parts.extend(closing_lines)
    
    return "\n".join(email_parts)
