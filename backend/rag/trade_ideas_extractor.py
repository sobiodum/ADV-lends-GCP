"""
Trade ideas extraction from research documents.

This module provides specialized logic for extracting actionable trade ideas
from retrieved research chunks using LLM analysis.
"""

import json
import logging
from typing import List, Optional
from datetime import datetime, timedelta
from pydantic import BaseModel, Field
from .models import RetrievedChunk
from backend.llm.base import LLMClient, LLMError

logger = logging.getLogger(__name__)


class TradeIdea(BaseModel):
    """Represents a single extracted trade idea."""
    
    label: str = Field(..., description="Short description (e.g., 'Long European Banks')")
    direction: str = Field(..., description="Trade direction: Long/Short/Overweight/Underweight")
    rationale: str = Field(..., description="1-3 sentence explanation")
    source: str = Field(..., description="Source document filename")
    date: Optional[str] = Field(None, description="Document date (ISO format)")
    score: Optional[float] = Field(None, description="Internal relevance/recency score")


async def extract_trade_ideas(
    chunks: List[RetrievedChunk],
    llm_client: LLMClient,
    topics: Optional[List[str]] = None,
    days_back: int = 30,
    top_k: int = 20
) -> List[TradeIdea]:
    """
    Extract trade ideas from retrieved research chunks using LLM analysis.
    
    Args:
        chunks: List of retrieved chunks (already filtered by retrieval layer)
        llm_client: LLM client for generation
        topics: Optional topic filter (for reference/validation)
        days_back: Recency filter in days (for reference)
        top_k: Number of chunks to analyze
    
    Returns:
        List of TradeIdea objects sorted by recency
        
    Raises:
        LLMError: If LLM generation fails
    """
    if not chunks:
        logger.warning("No chunks provided for trade idea extraction")
        return []
    
    # Limit chunks to top_k
    analysis_chunks = chunks[:top_k]
    
    # Build context from chunks
    context_parts = []
    for idx, rc in enumerate(analysis_chunks, 1):
        chunk_date = rc.chunk.created_at.strftime("%Y-%m-%d") if rc.chunk.created_at else "Unknown date"
        context_parts.append(
            f"[Document {idx}: {rc.chunk.filename}, {chunk_date}]\n{rc.chunk.text}\n"
        )
    
    context = "\n".join(context_parts)
    
    # Build specialized prompt for trade ideas extraction
    topics_str = ", ".join(topics) if topics else "any topic"
    prompt = f"""You are an investment analyst extracting actionable trade ideas from research documents.

Based on the research excerpts below (filtered for {topics_str}, last {days_back} days), identify specific, actionable trade ideas or investment recommendations.

Research Context:
{context}

Task: Extract 5-10 distinct trade ideas. For each idea, provide:
1. A short label describing the trade (e.g., "Long European Banks", "Short USD/JPY", "Overweight Technology")
2. The direction: "Long", "Short", "Overweight", "Underweight", or similar
3. A 1-3 sentence rationale explaining why this trade makes sense based on the research
4. The source document filename (from the [Document N: ...] headers above)

Format your response as a valid JSON array with this structure:
[
  {{
    "label": "Long European Banks",
    "direction": "Long",
    "rationale": "Rising interest rates support net interest margin expansion. ECB policy tightening continues.",
    "source": "Goldman_Banks_Report.pdf"
  }},
  ...
]

Important:
- Only extract ideas explicitly supported by the research excerpts
- Be specific (mention asset classes, sectors, currencies, etc.)
- Keep rationales concise but informative
- Return ONLY the JSON array, no additional text

JSON:"""

    try:
        # Call LLM
        logger.info(f"Extracting trade ideas from {len(analysis_chunks)} chunks using {llm_client.__class__.__name__}")
        response = await llm_client.generate_explanation(
            description=prompt,
            context_chunks=[rc.chunk.text for rc in analysis_chunks]
        )
        
        # Parse JSON response
        ideas_data = _parse_llm_json_response(response.content)
        
        if not ideas_data:
            logger.warning("No trade ideas extracted from LLM response")
            return []
        
        # Convert to TradeIdea objects and enrich with metadata
        trade_ideas = []
        for idea_dict in ideas_data:
            try:
                # Find corresponding chunk to get date and score
                source_filename = idea_dict.get("source", "")
                matching_chunk = next(
                    (rc for rc in analysis_chunks if rc.chunk.filename == source_filename),
                    None
                )
                
                if matching_chunk:
                    idea_dict["date"] = (
                        matching_chunk.chunk.created_at.isoformat() 
                        if matching_chunk.chunk.created_at else None
                    )
                    idea_dict["score"] = matching_chunk.combined_score
                
                trade_idea = TradeIdea(**idea_dict)
                trade_ideas.append(trade_idea)
            except Exception as e:
                logger.warning(f"Failed to parse trade idea: {idea_dict}. Error: {e}")
                continue
        
        # Sort by recency (date descending, then by score)
        trade_ideas.sort(
            key=lambda ti: (
                datetime.fromisoformat(ti.date) if ti.date else datetime.min,
                ti.score or 0.0
            ),
            reverse=True
        )
        
        logger.info(f"Successfully extracted {len(trade_ideas)} trade ideas")
        return trade_ideas
        
    except LLMError as e:
        logger.error(f"LLM error during trade idea extraction: {e}")
        raise
    except Exception as e:
        logger.exception(f"Unexpected error during trade idea extraction: {e}")
        return []  # Return empty list on parse errors to fail gracefully


def _parse_llm_json_response(response_text: str) -> List[dict]:
    """
    Parse JSON array from LLM response with robust error handling.
    
    Args:
        response_text: LLM response text
        
    Returns:
        List of dicts representing trade ideas, or empty list if parsing fails
    """
    # Try to find JSON array in response
    try:
        # First try direct parse
        parsed = json.loads(response_text.strip())
        if isinstance(parsed, list):
            return parsed
        elif isinstance(parsed, dict):
            # Sometimes LLM wraps in an object
            if "ideas" in parsed:
                return parsed["ideas"]
            elif "trade_ideas" in parsed:
                return parsed["trade_ideas"]
    except json.JSONDecodeError:
        pass
    
    # Try to extract JSON array from markdown code blocks
    import re
    json_match = re.search(r'```(?:json)?\s*(\[.*?\])\s*```', response_text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(1))
        except json.JSONDecodeError:
            pass
    
    # Try to find JSON array without code blocks
    json_match = re.search(r'\[\s*\{.*?\}\s*\]', response_text, re.DOTALL)
    if json_match:
        try:
            return json.loads(json_match.group(0))
        except json.JSONDecodeError:
            pass
    
    logger.warning(f"Failed to parse JSON from LLM response: {response_text[:200]}...")
    return []
