"""
Risk summary generation from research documents.

This module provides specialized logic for extracting and summarizing key risks
for a given investment thesis filtered by topic/sector using LLM analysis.
"""

import logging
from typing import List
from .models import RetrievedChunk
from backend.llm.base import LLMClient, LLMError

logger = logging.getLogger(__name__)


async def summarize_risks(
    chunks: List[RetrievedChunk],
    llm_client: LLMClient,
    topic: str,
    investment_description: str,
) -> str:
    """
    Generate a risk summary for an investment thesis based on retrieved research chunks.
    
    Args:
        chunks: List of retrieved chunks (already filtered by retrieval layer)
        llm_client: LLM client for generation
        topic: Topic/sector filter (e.g., "European Banks", "FX", "Technology")
        investment_description: Investment thesis (e.g., "Long European bank equities")
    
    Returns:
        Markdown-formatted risk summary as bullet points
        
    Raises:
        LLMError: If LLM generation fails
    """
    if not chunks:
        logger.warning("No chunks provided for risk summarization")
        return "**No research documents found for the specified topic.**\n\nTry adjusting your topic filter or check if documents have been indexed."
    
    # Limit to top 15 chunks (higher than normal to cover multiple risk dimensions)
    analysis_chunks = chunks[:15]
    
    # Build context from chunks with metadata
    context_parts = []
    for idx, rc in enumerate(analysis_chunks, 1):
        chunk_date = rc.chunk.created_at.strftime("%Y-%m-%d") if rc.chunk.created_at else "Unknown date"
        chunk_topics = ", ".join(rc.chunk.topics) if rc.chunk.topics else "General"
        
        context_parts.append(
            f"[Document {idx}: {rc.chunk.filename} | Date: {chunk_date} | Topics: {chunk_topics}]\n{rc.chunk.text}\n"
        )
    
    context = "\n".join(context_parts)
    
    # Build specialized prompt for risk extraction
    prompt = f"""You are a senior investment risk analyst reviewing research documents to identify key risks for a specific investment thesis.

Investment Thesis: {investment_description}
Topic/Sector: {topic}

Research Context (from recent documents):
{context}

Task: Based on the research excerpts above, identify and summarize the 5 most important risks to the investment thesis "{investment_description}" related to {topic}.

For each risk, provide:
1. A clear risk name/title
2. A brief 1-2 sentence explanation of why this is a risk

Format your response as markdown bullet points:
- **Risk Name**: Brief explanation (1-2 sentences). [Source: document filename if applicable]

Guidelines:
- Focus on risks explicitly mentioned or strongly implied in the research
- Consider multiple risk dimensions: macro, regulatory, credit, operational, market, geopolitical, etc.
- Be specific and actionable (avoid vague risks like "general market volatility")
- Prioritize the most material risks that could significantly impact the investment
- Group related risks together if appropriate
- Keep each explanation concise (1-2 sentences max)

Output only the markdown bullet points, no preamble or conclusion."""

    try:
        # Call LLM to generate risk summary
        logger.info(f"Generating risk summary for topic='{topic}', investment='{investment_description}'")
        risk_summary = await llm_client.complete(prompt, temperature=0.3)
        
        # Basic validation: check if response looks reasonable
        if not risk_summary or len(risk_summary.strip()) < 50:
            logger.warning("LLM returned very short risk summary")
            return "**No significant risks identified** based on available research.\n\nThis may indicate limited research coverage for the specified topic or investment."
        
        return risk_summary.strip()
        
    except LLMError as e:
        logger.error(f"LLM error during risk summarization: {e}")
        raise
    except Exception as e:
        logger.error(f"Unexpected error during risk summarization: {e}")
        return f"**Error generating risk summary**: {str(e)}\n\nPlease try again or contact support if the issue persists."
