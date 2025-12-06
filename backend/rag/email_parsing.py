"""Bloomberg email parsing with topics extraction."""
import extract_msg
import re
from datetime import datetime
from typing import List
from .models import ParsedEmail
from .config import TOPICS_KEYWORDS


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
