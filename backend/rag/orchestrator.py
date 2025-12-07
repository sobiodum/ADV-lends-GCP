"""RAG pipeline orchestrator for indexing and querying."""
import logging
import time
from datetime import datetime, timezone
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

    def __init__(
        self, 
        embedding_model: Optional[str] = None,
        openai_client: Optional[LLMClient] = None, 
        cloud_client: Optional[LLMClient] = None
    ):
        """Initialize all RAG components.
        
        Args:
            embedding_model: Optional embedding model name. If None, uses settings.EMBEDDING_MODEL.
            openai_client: Optional OpenAI LLM client.
            cloud_client: Optional cloud LLM client (Anthropic).
        """
        logger.info("Initializing RAG components...")
        self.embedding_service = EmbeddingService(embedding_model)
        self.vector_store = ChromaVectorStore()
        self.retriever = RAGRetriever(self.vector_store, self.embedding_service)
        self.llm_client = LocalLLMClient()  # Default local client
        self.openai_client = openai_client
        self.cloud_client = cloud_client
        
        # Track last successfully indexed embedding model (fallback if Chroma metadata missing)
        self._last_indexed_embedding_model: Optional[str] = None
        
        # Initialize indexing state for progress tracking
        self.indexing_state = {
            "in_progress": False,
            "current_document": None,
            "processed_documents": 0,
            "total_documents": 0,
            "progress_percent": 0.0,
            "last_run_duration_seconds": None,
            "last_run_completed_at": None,
            "phase": None,  # "loading" | "chunking" | "embedding" | "storing"
            "embedding_batches_total": 0,
            "embedding_batches_completed": 0,
            "embedding_last_batch_duration_seconds": None,
            "embedding_total_duration_seconds": None,
        }
        
        logger.info("RAG orchestrator ready")

    def _update_loading_progress(self, filename: str, idx: int, total: int) -> None:
        """Update indexing state during document loading phase."""
        self.indexing_state["current_document"] = filename
        self.indexing_state["processed_documents"] = idx + 1
        if total > 0:
            # Loading is ~20% of total progress
            self.indexing_state["progress_percent"] = ((idx + 1) / total) * 20.0

    async def reset_index(self) -> dict:
        """
        Reset the underlying vector store (drop collection) and clear indexing status.
        
        Use this when switching embedding models to avoid dimension mismatch.
        After reset, you must re-run indexing to rebuild the collection.
        
        Returns:
            Summary dict with status
        """
        # Drop and recreate the Chroma collection
        self.vector_store.reset()
        
        # Reset indexing state to reflect empty index
        self.indexing_state["in_progress"] = False
        self.indexing_state["current_document"] = None
        self.indexing_state["processed_documents"] = 0
        self.indexing_state["total_documents"] = 0
        self.indexing_state["progress_percent"] = 0.0
        self.indexing_state["phase"] = None
        
        # Clear embedding batch tracking
        self.indexing_state["embedding_batches_total"] = 0
        self.indexing_state["embedding_batches_completed"] = 0
        self.indexing_state["embedding_last_batch_duration_seconds"] = None
        self.indexing_state["embedding_total_duration_seconds"] = None
        
        # Clear last indexed embedding model
        self._last_indexed_embedding_model = None
        
        logger.info("RAG index reset completed")
        
        return {
            "status": "ok",
            "message": "RAG vector store reset; index cleared.",
        }

    async def index_corpus(self, paths: List[str]) -> dict:
        """
        Index all documents from given paths with progress tracking.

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
        
        # Initialize progress tracking
        self.indexing_state["in_progress"] = True
        self.indexing_state["phase"] = "loading"
        self.indexing_state["current_document"] = None
        self.indexing_state["processed_documents"] = 0
        self.indexing_state["total_documents"] = 0
        self.indexing_state["progress_percent"] = 0.0
        self.indexing_state["embedding_batches_total"] = 0
        self.indexing_state["embedding_batches_completed"] = 0
        self.indexing_state["embedding_last_batch_duration_seconds"] = None
        self.indexing_state["embedding_total_duration_seconds"] = None
        
        try:
            # Load documents with progress callback
            logger.info(f"Loading documents from {len(paths)} paths...")
            documents = load_documents_from_paths(paths, progress_callback=self._update_loading_progress)
            self.indexing_state["total_documents"] = len(documents)
            logger.info(f"Loaded {len(documents)} documents")

            # Chunk documents
            self.indexing_state["phase"] = "chunking"
            self.indexing_state["progress_percent"] = 20.0
            logger.info("Chunking documents...")
            all_chunks = []
            for i, doc in enumerate(documents):
                self.indexing_state["current_document"] = getattr(doc, "filename", None) or getattr(doc, "metadata", {}).get("source", "unknown")
                self.indexing_state["processed_documents"] = i + 1
                if len(documents) > 0:
                    # Chunking is 20-40% of progress
                    self.indexing_state["progress_percent"] = 20.0 + ((i + 1) / len(documents)) * 20.0
                
                chunks = chunk_document(doc)
                all_chunks.extend(chunks)
            logger.info(f"Created {len(all_chunks)} chunks")

            # Generate embeddings with batch-wise progress tracking
            self.indexing_state["phase"] = "embedding"
            self.indexing_state["progress_percent"] = 40.0
            self.indexing_state["current_document"] = f"{len(all_chunks)} chunks"
            try:
                import math
                logger.info(f"Generating embeddings for {len(all_chunks)} chunks...")
                texts = [c.text for c in all_chunks]
                batch_size = self.embedding_service.batch_size
                
                # Calculate total batches
                embedding_batches_total = math.ceil(len(texts) / batch_size) if texts else 0
                self.indexing_state["embedding_batches_total"] = embedding_batches_total
                self.indexing_state["embedding_batches_completed"] = 0
                self.indexing_state["embedding_total_duration_seconds"] = 0.0
                self.indexing_state["embedding_last_batch_duration_seconds"] = None
                
                logger.info(f"Processing {embedding_batches_total} embedding batches (batch_size={batch_size})")
                
                all_embeddings = []
                embedding_start_time = time.time()
                
                # Process embeddings batch by batch
                for batch_idx in range(0, len(texts), batch_size):
                    batch_start = time.time()
                    batch_texts = texts[batch_idx:batch_idx + batch_size]
                    batch_num = (batch_idx // batch_size) + 1
                    
                    # Encode this batch
                    batch_embeddings = self.embedding_service.model.encode(
                        batch_texts,
                        show_progress_bar=False,
                        normalize_embeddings=True
                    )
                    all_embeddings.append(batch_embeddings)
                    
                    # Update timing stats
                    batch_end = time.time()
                    batch_duration = batch_end - batch_start
                    self.indexing_state["embedding_batches_completed"] = batch_num
                    self.indexing_state["embedding_last_batch_duration_seconds"] = round(batch_duration, 2)
                    self.indexing_state["embedding_total_duration_seconds"] = round(time.time() - embedding_start_time, 2)
                    
                    # Update progress within embedding phase (40-70%)
                    if embedding_batches_total > 0:
                        embedding_fraction = batch_num / embedding_batches_total
                    else:
                        embedding_fraction = 1.0
                    base = 40.0
                    span = 30.0
                    self.indexing_state["progress_percent"] = min(base + span * embedding_fraction, 70.0)
                    
                    # Log batch progress
                    logger.info(
                        "Embedding batch %d/%d (size=%d) took %.2fs [embedding_model=%s]",
                        batch_num,
                        embedding_batches_total,
                        len(batch_texts),
                        batch_duration,
                        self.embedding_service.model_name,
                    )
                
                # Concatenate all batch embeddings
                import numpy as np
                embeddings = np.vstack(all_embeddings) if all_embeddings else np.array([])
                
                # Assign embeddings to chunks
                for chunk, emb in zip(all_chunks, embeddings):
                    chunk.embedding = emb.tolist()
                
                # Log embedding phase completion
                total_embedding_time = time.time() - embedding_start_time
                logger.info(
                    "Embedding phase completed: %d batches, total %.2fs [embedding_model=%s]",
                    embedding_batches_total,
                    total_embedding_time,
                    self.embedding_service.model_name,
                )
                
                # Set progress to end of embedding phase
                self.indexing_state["progress_percent"] = 70.0
            except Exception as e:
                logger.exception("Embedding generation failed")
                raise  # Re-raise to let FastAPI handle it

            # Add to vector store
            self.indexing_state["phase"] = "storing"
            self.indexing_state["progress_percent"] = 70.0
            self.indexing_state["current_document"] = "vector store"
            logger.info("Adding to vector store...")
            self.vector_store.add_chunks(all_chunks)
            
            # Store the embedding model used for this index
            self.vector_store.set_metadata("embedding_model", self.embedding_service.model_name)
            logger.info(f"Stored embedding model in metadata: {self.embedding_service.model_name}")
            
            # Track in memory as fallback
            self._last_indexed_embedding_model = self.embedding_service.model_name
            
            # Storing is 70-100% of progress
            self.indexing_state["progress_percent"] = 100.0

            elapsed = time.time() - start_time

            return {
                "documents_processed": len(documents),
                "chunks_created": len(all_chunks),
                "time_elapsed_seconds": round(elapsed, 2)
            }
        finally:
            # Always clean up progress state
            elapsed = time.time() - start_time
            self.indexing_state["in_progress"] = False
            self.indexing_state["last_run_duration_seconds"] = round(elapsed, 2)
            self.indexing_state["last_run_completed_at"] = datetime.now(timezone.utc).isoformat()
            self.indexing_state["current_document"] = None
            self.indexing_state["phase"] = None
            if self.indexing_state["total_documents"] > 0:
                self.indexing_state["progress_percent"] = 100.0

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
        start_time = time.time()
        
        try:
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

            # Build prompt details for logging
            prompt_details = {
                "user_query_raw": query,
                "enhanced_query": enhanced_query,
                "tags": tags,
                "context_chunks_preview": [
                    {
                        "filename": rc.chunk.filename,
                        "text_preview": rc.chunk.text[:200] + "..." if len(rc.chunk.text) > 200 else rc.chunk.text,
                        "full_text_length": len(rc.chunk.text),
                        "chunk_index": rc.chunk.chunk_index,
                        "topics": rc.chunk.topics if rc.chunk.topics else []
                    }
                    for rc in result.chunks
                ],
                "num_context_chunks": len(result.chunks),
                "total_context_length": sum(len(rc.chunk.text) for rc in result.chunks)
            }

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
            try:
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
                    topics_filter=topics_filter,
                    llm_source=llm_source,
                    embedding_model=self.embedding_service.model_name,
                    token_count=llm_response.tokens_used if hasattr(llm_response, 'tokens_used') else None,
                    status="success",
                    prompt_details=prompt_details
                )
            except Exception as e:
                logger.warning(f"Failed to log query: {e}")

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
        
        except Exception as e:
            # Capture error details
            error_type = type(e).__name__
            error_message = str(e)
            elapsed_time = int((time.time() - start_time) * 1000)
            
            # Log failed query
            try:
                log_query(
                    query=query,
                    model=model,
                    chunks=[],  # No chunks if retrieval failed
                    answer="",  # No answer on error
                    retrieval_time_ms=0,
                    generation_time_ms=0,
                    tags=tags,
                    relevance_weight=relevance_weight,
                    recency_weight=recency_weight,
                    topics_filter=topics_filter,
                    llm_source=llm_source,
                    embedding_model=self.embedding_service.model_name,
                    token_count=None,
                    status="error",
                    error_message=f"{error_type}: {error_message}",
                    prompt_details=None
                )
            except Exception as log_error:
                logger.warning(f"Failed to log error query: {log_error}")
            
            # Re-raise to return error to user
            raise

    def get_status(self) -> dict:
        """
        Get RAG system status.

        Returns:
            Status dict with:
                - indexed_documents: Number of unique documents indexed
                - indexed_chunks: Total number of chunks in vector store
                - embedding_model_configured: Current embedding model from settings
                - embedding_model_indexed: Embedding model used to build the index
                - embedding_mismatch: True if configured != indexed model
                - embedding_mismatch_warning: Warning message if mismatch detected
                - vector_store_size_mb: Size of the vector store
        """
        from backend.config import settings
        
        # Get configured model
        embedding_configured = settings.EMBEDDING_MODEL
        
        # Get indexed model: try metadata first, then in-memory fallback, then "unknown"
        metadata_value = self.vector_store.get_metadata("embedding_model")
        if metadata_value:
            embedding_indexed = metadata_value
        elif self._last_indexed_embedding_model:
            embedding_indexed = self._last_indexed_embedding_model
        else:
            embedding_indexed = "unknown"
        
        # Check for mismatch: treat "unknown" as "no info" (not a mismatch)
        if embedding_indexed == "unknown":
            mismatch = False
            mismatch_warning = None
        else:
            mismatch = embedding_indexed != embedding_configured
            mismatch_warning = (
                "Re-indexing recommended due to embedding model mismatch."
                if mismatch else None
            )
        
        return {
            "indexed_documents": self.vector_store.get_document_count(),
            "indexed_chunks": self.vector_store.collection.count(),
            "embedding_model_configured": embedding_configured,
            "embedding_model_indexed": embedding_indexed,
            "embedding_mismatch": mismatch,
            "embedding_mismatch_warning": mismatch_warning,
            "vector_store_size_mb": self.vector_store.get_collection_size_mb()
        }
