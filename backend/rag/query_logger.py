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
    retrieval_time_ms: int = 0,
    generation_time_ms: int = 0,
    tags: Optional[str] = None,
    topics_filter: Optional[List[str]] = None,
    relevance_weight: float = 0.7,
    recency_weight: float = 0.3,
    llm_source: Optional[str] = None,
    embedding_model: Optional[str] = None,
    token_count: Optional[int] = None,
    status: str = "success",
    error_message: Optional[str] = None,
    prompt_details: Optional[dict] = None
) -> None:
    """
    Log RAG query to JSONL file.
    
    Args:
        query: User question
        model: LLM model used
        chunks: Retrieved chunks with scores
        answer: Generated answer
        retrieval_time_ms: Time taken for retrieval
        generation_time_ms: Time taken for generation
        tags: Optional query tags
        topics_filter: Optional topics filter applied
        relevance_weight: Relevance weight used
        recency_weight: Recency weight used
        llm_source: LLM provider ("local", "openai", "claude")
        embedding_model: Embedding model name
        token_count: Total tokens used (if available)
        status: Query status ("success" or "error")
        error_message: Error details if status is "error"
        prompt_details: Full prompt breakdown with context chunks preview
    """
    try:
        # Build log entry
        log_entry = {
            "timestamp": datetime.now().isoformat(),
            "query": query,
            "model": model,
            "tags": tags,
            "topics_filter": topics_filter if topics_filter else [],
            "relevance_weight": relevance_weight,
            "recency_weight": recency_weight,
            "retrieved_sources": [rc.chunk.filename for rc in chunks],
            "top_scores": [
                {
                    "filename": rc.chunk.filename,
                    "relevance_score": round(rc.relevance_score, 3),
                    "recency_score": round(rc.recency_score, 3),
                    "combined_score": round(rc.combined_score, 3)
                }
                for rc in chunks[:5]  # Top 5 only
            ],
            "answer_preview": answer[:200] + "..." if len(answer) > 200 else answer,
            "answer_length": len(answer),
            "retrieval_time_ms": retrieval_time_ms,
            "generation_time_ms": generation_time_ms,
            "total_time_ms": retrieval_time_ms + generation_time_ms,
            "num_chunks_retrieved": len(chunks),
            "llm_source": llm_source,
            "embedding_model": embedding_model,
            "token_count": token_count,
            "status": status,
            "error_message": error_message,
            "prompt_details": prompt_details if prompt_details else None
        }

        # Append to JSONL file (create if doesn't exist)
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(json.dumps(log_entry) + "\n")
            
    except Exception as e:
        # Don't fail query if logging fails - just log error
        print(f"Warning: Failed to log query: {e}")


def read_query_logs(limit: int = 50, offset: int = 0) -> dict:
    """
    Read query logs from JSONL file.
    
    Args:
        limit: Maximum number of logs to return
        offset: Number of logs to skip (for pagination)
    
    Returns:
        Dict with logs array and total count
    """
    if not LOG_FILE.exists():
        return {"logs": [], "total": 0}
    
    try:
        with open(LOG_FILE, "r", encoding="utf-8") as f:
            all_logs = [json.loads(line) for line in f if line.strip()]
        
        # Reverse to show newest first
        all_logs.reverse()
        
        # Paginate
        paginated = all_logs[offset:offset + limit]
        
        return {"logs": paginated, "total": len(all_logs)}
        
    except Exception as e:
        print(f"Warning: Failed to read query logs: {e}")
        return {"logs": [], "total": 0}


def get_query_log_by_timestamp(timestamp: str) -> Optional[dict]:
    """
    Get a specific query log entry by timestamp.
    
    Args:
        timestamp: ISO format timestamp string (e.g. "2025-12-07T10:30:45.123456")
    
    Returns:
        Log entry dict if found, None otherwise
    """
    if not LOG_FILE.exists():
        return None
    
    try:
        with open(LOG_FILE, "r", encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    log_entry = json.loads(line)
                    if log_entry.get("timestamp") == timestamp:
                        return log_entry
        return None
        
    except Exception as e:
        print(f"Warning: Failed to read query log: {e}")
        return None
