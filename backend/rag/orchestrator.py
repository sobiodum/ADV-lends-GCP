"""RAG pipeline orchestrator for indexing and querying."""
import logging
import time
from typing import List, Optional
from .models import RetrievalResult
from .document_loaders import load_documents_from_paths
from .chunking import chunk_document
from .embeddings import EmbeddingService
from .vector_store import ChromaVectorStore
from .retrieval import RAGRetriever
from .config import DEFAULT_TOP_K
from backend.llm.local import LocalLLMClient
from backend.llm.base import LLMClient, LLMError
from .query_logger import log_query

logger = logging.getLogger(__name__)


class RAGOrchestrator:
    """Main RAG pipeline orchestrator."""

    def __init__(self, openai_client: Optional[LLMClient] = None, cloud_client: Optional[LLMClient] = None):
        """Initialize all RAG components."""
        logger.info("Initializing RAG components...")
        self.embedding_service = EmbeddingService()
        self.vector_store = ChromaVectorStore()
        self.retriever = RAGRetriever(self.vector_store, self.embedding_service)
        self.llm_client = LocalLLMClient()  # Default local client
        self.openai_client = openai_client
        self.cloud_client = cloud_client
        logger.info("RAG orchestrator ready")

    async def index_corpus(self, paths: List[str]) -> dict:
        """
        Index all documents from given paths.

        Process:
        1. Load documents from all paths
        2. Chunk each document
        3. Generate embeddings for all chunks
        4. Add to vector store
        5. Return statistics

        Args:
            paths: List of directory paths

        Returns:
            Stats dict: {
                "documents_processed": int,
                "chunks_created": int,
                "time_elapsed_seconds": float
            }
        """
        start_time = time.time()

        # Load documents
        logger.info(f"Loading documents from {len(paths)} paths...")
        documents = load_documents_from_paths(paths)
        logger.info(f"Loaded {len(documents)} documents")

        # Chunk documents
        logger.info("Chunking documents...")
        all_chunks = []
        for doc in documents:
            chunks = chunk_document(doc)
            all_chunks.extend(chunks)
        logger.info(f"Created {len(all_chunks)} chunks")

        # Generate embeddings
        try:
            logger.info("Generating embeddings...")
            texts = [c.text for c in all_chunks]
            embeddings = self.embedding_service.encode_batch(texts)
            for chunk, emb in zip(all_chunks, embeddings):
                chunk.embedding = emb.tolist()
        except Exception as e:
            logger.exception("Embedding generation failed")
            raise  # Re-raise to let FastAPI handle it

        # Add to vector store
        logger.info("Adding to vector store...")
        self.vector_store.add_chunks(all_chunks)

        elapsed = time.time() - start_time

        return {
            "documents_processed": len(documents),
            "chunks_created": len(all_chunks),
            "time_elapsed_seconds": round(elapsed, 2)
        }

    async def query(
        self,
        query: str,
        model: str,
        tags: Optional[str] = None,
        top_k: int = DEFAULT_TOP_K,
        relevance_weight: float = 0.7,
        recency_weight: float = 0.3,
        topics_filter: Optional[List[str]] = None,
        llm_source: str = "local"
    ) -> dict:
        """
        Query RAG system and generate answer.

        Process:
        1. Retrieve relevant chunks
        2. Format context with citations
        3. Call LLM with context
        4. Return answer + sources

        Args:
            query: User question
            model: LLM model to use
            tags: Optional tags
            top_k: Number of chunks to retrieve
            relevance_weight: Weight for semantic relevance (default 0.7)
            recency_weight: Weight for recency scoring (default 0.3)
            topics_filter: Optional list of topics to filter by
            llm_source: LLM source to use ('local', 'openai', 'claude')

        Returns:
            Response dict: {
                "answer": str,
                "sources": List[dict],  # {filename, date, snippet, citation}
                "retrieval_time_ms": int,
                "generation_time_ms": int
            }
        """
        # Retrieve relevant chunks
        retrieval_start = time.time()
        result = self.retriever.retrieve(
            query,
            top_k=top_k,
            tags=tags,
            relevance_weight=relevance_weight,
            recency_weight=recency_weight,
            topics_filter=topics_filter
        )
        retrieval_time_ms = int((time.time() - retrieval_start) * 1000)

        # Call LLM with context
        generation_start = time.time()

        # Format context chunks for LLM
        context_chunks = [rc.chunk.text for rc in result.chunks]

        # Enhance query with markdown formatting instruction
        enhanced_query = f"{query}\n\nFormat your answer using markdown with bullet points (•) and use **bold** for emphasis where appropriate."

        # Select LLM client based on llm_source
        if llm_source == "openai":
            if not self.openai_client or not self.openai_client.is_available():
                raise LLMError(
                    "OpenAI client not available. "
                    "Set OPENAI_API_KEY in your .env file to use OpenAI models."
                )
            selected_client = self.openai_client
        elif llm_source == "claude":
            if not self.cloud_client or not self.cloud_client.is_available():
                raise LLMError(
                    "Claude client not available. "
                    "Set ANTHROPIC_API_KEY in your .env file to use Claude models."
                )
            selected_client = self.cloud_client
        else:  # Default to local
            selected_client = self.llm_client

        llm_response = await selected_client.generate_explanation(
            description=enhanced_query,
            tags=tags,
            context_chunks=context_chunks,
            model=model,
            use_custom_prompt=True  # Use custom prompt mode for RAG queries
        )

        generation_time_ms = int((time.time() - generation_start) * 1000)

        # Format sources with metadata scores
        sources = []
        for rc in result.chunks:
            chunk = rc.chunk
            sources.append({
                "filename": chunk.filename,
                "date": chunk.created_at.strftime("%Y-%m-%d") if chunk.created_at else "Unknown",
                "snippet": chunk.text[:200] + "..." if len(chunk.text) > 200 else chunk.text,
                "citation": result.citations[result.chunks.index(rc)],
                "relevance_score": round(rc.relevance_score, 3),
                "recency_score": round(rc.recency_score, 3),
                "combined_score": round(rc.combined_score, 3),
                "topics": chunk.topics if chunk.topics else [],
                "created_at": chunk.created_at.isoformat() if chunk.created_at else None
            })

        # Format context chunks for frontend display
        context_chunks = []
        for rc in result.chunks:
            chunk = rc.chunk
            context_chunks.append({
                "filename": chunk.filename,
                "text": chunk.text,
                "text_preview": chunk.text[:200] + "..." if len(chunk.text) > 200 else chunk.text,
                "relevance_score": round(rc.relevance_score, 3),
                "recency_score": round(rc.recency_score, 3),
                "combined_score": round(rc.combined_score, 3),
                "topics": chunk.topics if chunk.topics else [],
                "created_at": chunk.created_at.isoformat() if chunk.created_at else None,
                "doc_type": chunk.doc_type,
                "chunk_index": chunk.chunk_index
            })
        
        # Calculate average scores for transparency
        if result.chunks:
            avg_relevance = sum(rc.relevance_score for rc in result.chunks) / len(result.chunks)
            avg_recency = sum(rc.recency_score for rc in result.chunks) / len(result.chunks)
        else:
            avg_relevance = 0.0
            avg_recency = 0.0
        
        # Collect all unique topics covered
        topics_covered = set()
        for rc in result.chunks:
            if rc.chunk.topics:
                topics_covered.update(rc.chunk.topics)
        topics_covered_list = sorted(list(topics_covered))

        # Log the query (non-blocking, won't crash on error)
        log_query(
            query=query,
            model=model,
            chunks=result.chunks,
            answer=llm_response.content,
            retrieval_time_ms=retrieval_time_ms,
            generation_time_ms=generation_time_ms,
            tags=tags,
            relevance_weight=relevance_weight,
            recency_weight=recency_weight,
            topics_filter=topics_filter
        )

        return {
            "answer": llm_response.content,
            "sources": sources,
            "retrieval_time_ms": retrieval_time_ms,
            "generation_time_ms": generation_time_ms,
            "context_chunks": context_chunks,
            "avg_relevance_score": round(avg_relevance, 3),
            "avg_recency_score": round(avg_recency, 3),
            "topics_covered": topics_covered_list
        }

    def get_status(self) -> dict:
        """
        Get RAG system status.

        Returns:
            Status dict: {
                "indexed_documents": int,
                "indexed_chunks": int,
                "embedding_model": str,
                "vector_store_size_mb": float
            }
        """
        return {
            "indexed_documents": self.vector_store.get_document_count(),
            "indexed_chunks": self.vector_store.collection.count(),
            "embedding_model": "all-MiniLM-L6-v2",
            "vector_store_size_mb": self.vector_store.get_collection_size_mb()
        }
