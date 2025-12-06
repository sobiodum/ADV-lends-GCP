"""High-level retrieval with hybrid search and citation formatting."""
import logging
from collections import defaultdict
from typing import List, Optional
from datetime import datetime, timezone
from .models import Chunk, RetrievedChunk, RetrievalResult
from .vector_store import ChromaVectorStore
from .embeddings import EmbeddingService
from .citation_formatter import format_citation
from .config import DEFAULT_TOP_K, RELEVANCE_WEIGHT, RECENCY_WEIGHT, MAX_CONTEXT_LENGTH, MAX_CHUNKS_PER_DOC

logger = logging.getLogger(__name__)


class RAGRetriever:
    """High-level retrieval orchestrator."""

    def __init__(
        self,
        vector_store: ChromaVectorStore,
        embedding_service: EmbeddingService
    ):
        """Initialize with vector store and embedding service."""
        self.vector_store = vector_store
        self.embedding_service = embedding_service

    def retrieve(
        self,
        query: str,
        top_k: int = DEFAULT_TOP_K,
        tags: Optional[str] = None,
        relevance_weight: float = RELEVANCE_WEIGHT,
        recency_weight: float = RECENCY_WEIGHT,
        topics_filter: Optional[List[str]] = None
    ) -> RetrievalResult:
        """
        Retrieve relevant chunks with hybrid scoring.

        Process:
        1. Generate query embedding
        2. Search vector store (semantic similarity)
        3. Apply recency weighting
        4. Combine scores with configurable weights
        5. Deduplicate by source document (keep highest-scoring chunk per doc)
        6. Truncate to MAX_CONTEXT_LENGTH
        7. Format citations

        Args:
            query: User query
            top_k: Number of chunks to retrieve
            tags: Optional tags to enhance query
            relevance_weight: Weight for semantic relevance (0.0-1.0)
            recency_weight: Weight for recency scoring (0.0-1.0)
            topics_filter: Optional list of topics to filter by

        Returns:
            RetrievalResult with chunks, scores, formatted context, citations
        """
        # Enhance query with tags
        enhanced_query = query
        if tags:
            enhanced_query = f"{query}. Keywords: {tags}"

        # Generate query embedding
        query_embedding = self.embedding_service.encode_single(enhanced_query)

        # Search vector store (get 2x top_k for reranking)
        results = self.vector_store.search(
            query_embedding,
            top_k=top_k * 2,
            topics_filter=topics_filter
        )

        # Apply recency weighting
        retrieved_chunks = []
        now = datetime.now(timezone.utc)

        for chunk, semantic_score in results:
            # Calculate recency score
            if chunk.created_at:
                # Make chunk.created_at timezone-aware if it's naive
                chunk_date = chunk.created_at
                if chunk_date.tzinfo is None:
                    chunk_date = chunk_date.replace(tzinfo=timezone.utc)
                
                days_old = (now - chunk_date).days
                recency_score = max(0.0, 1.0 - (days_old / 365))  # Decay over 1 year
            else:
                recency_score = 0.5  # Default for unknown dates

            # Hybrid score: configurable weights
            combined_score = (relevance_weight * semantic_score) + (recency_weight * recency_score)

            retrieved_chunks.append(RetrievedChunk(
                chunk=chunk,
                relevance_score=semantic_score,
                recency_score=recency_score,
                combined_score=combined_score
            ))

        # Task 4: Apply topic boost if applicable
        if tags:
            query_topics = set(tag.strip().lower() for tag in tags.split(','))
            for rc in retrieved_chunks:
                if rc.chunk.topics:
                    chunk_topics = set(t.lower() for t in rc.chunk.topics)
                    matching_topics = query_topics & chunk_topics

                    if matching_topics:
                        # Boost: +0.1 per matching topic, capped at +0.3
                        topic_boost = min(0.3, 0.1 * len(matching_topics))
                        rc.combined_score += topic_boost
                        logger.debug(
                            "Topic boost %.2f applied to %s (matching topics: %s)",
                            topic_boost,
                            rc.chunk.filename,
                            ", ".join(sorted(matching_topics))
                        )

        # Sort by combined score and take top_k
        retrieved_chunks.sort(key=lambda x: x.combined_score, reverse=True)
        retrieved_chunks = retrieved_chunks[:top_k]

        # Task 5: Improved deduplication - keep top N chunks per document
        chunks_per_source = defaultdict(list)
        for rc in retrieved_chunks:
            source = rc.chunk.source_path
            if len(chunks_per_source[source]) < MAX_CHUNKS_PER_DOC:
                chunks_per_source[source].append(rc)

        deduped_chunks = []
        for chunks_list in chunks_per_source.values():
            deduped_chunks.extend(chunks_list)
        deduped_chunks.sort(key=lambda x: x.combined_score, reverse=True)

        # Format context for LLM
        formatted_context = self.format_context_for_llm(deduped_chunks)

        # Generate citations
        citations = self.generate_citations(deduped_chunks)

        return RetrievalResult(
            chunks=deduped_chunks,
            total_found=len(results),
            query=query,
            formatted_context=formatted_context,
            citations=citations
        )

    def format_context_for_llm(self, chunks: List[RetrievedChunk]) -> str:
        """
        Format retrieved chunks into LLM prompt context.

        Format:
        **Research Context:**

        [Source: filename.pdf, Date: 2025-10-15]
        <chunk text>

        [Source: email.msg, Date: 2025-12-04, Topics: Markets, Fed]
        <chunk text>

        Returns:
            Formatted string ready for LLM prompt
        """
        context_parts = ["**Research Context:**\n"]

        total_chars = 0
        for rc in chunks:
            chunk = rc.chunk

            # Build chunk header
            date_str = chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown"
            header = f"\n[Source: {chunk.filename}, Date: {date_str}"
            if chunk.topics:
                header += f", Topics: {', '.join(chunk.topics)}"
            header += "]\n"

            chunk_text = header + chunk.text + "\n"

            # Check context length limit
            if total_chars + len(chunk_text) > MAX_CONTEXT_LENGTH:
                break

            context_parts.append(chunk_text)
            total_chars += len(chunk_text)

        return "\n".join(context_parts)

    def generate_citations(self, chunks: List[RetrievedChunk]) -> List[str]:
        """
        Generate citation strings for each chunk.

        Format: [filename, 2025-10-15, Goldman Sachs World Portfolio Report]

        Returns:
            List of citation strings
        """
        return [format_citation(rc.chunk) for rc in chunks]
