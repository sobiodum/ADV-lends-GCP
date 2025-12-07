"""ChromaDB vector store wrapper."""
import chromadb
from chromadb.config import Settings
from collections import defaultdict
from datetime import datetime
from typing import List, Optional, Tuple
import logging
from .models import Chunk
from .config import CHROMA_PERSIST_DIR, COLLECTION_NAME

logger = logging.getLogger(__name__)

# ChromaDB batch size limit - stay well below the max to be safe
CHROMA_BATCH_SIZE = 1000


class ChromaVectorStore:
    """ChromaDB wrapper for vector storage and retrieval."""

    def __init__(self, persist_dir: str = CHROMA_PERSIST_DIR):
        """Initialize ChromaDB client and collection."""
        self.client = chromadb.PersistentClient(
            path=persist_dir,
            settings=Settings(anonymized_telemetry=False)
        )
        self.collection = self.client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"}  # Cosine similarity
        )
        print(f"ChromaDB initialized at {persist_dir}")

    def set_metadata(self, key: str, value: str) -> None:
        """
        Set metadata on the collection.
        
        Args:
            key: Metadata key
            value: Metadata value (must be string)
        """
        # Get current metadata
        current_metadata = self.collection.metadata or {}
        
        # Update with new key-value pair
        updated_metadata = {**current_metadata, key: value}
        
        # Modify collection metadata
        self.collection.modify(metadata=updated_metadata)
        logger.info(f"Set collection metadata: {key} = {value}")

    def get_metadata(self, key: str) -> Optional[str]:
        """
        Get metadata value from the collection.
        
        Args:
            key: Metadata key
            
        Returns:
            Metadata value or None if not found
        """
        if not self.collection.metadata:
            return None
        return self.collection.metadata.get(key)

    def reset(self) -> None:
        """
        Danger: Delete the current Chroma collection and all stored embeddings.
        The next time the vector store is used, a fresh collection will be created.
        
        This is primarily used when switching embedding models (e.g. from MiniLM 384-dim
        to BGE Large 1024-dim) to avoid dimension mismatch errors.
        """
        collection_name = self.collection.name
        
        try:
            # Delete existing collection
            self.client.delete_collection(name=collection_name)
            logger.info(f"Deleted Chroma collection: {collection_name}")
        except Exception as e:
            # If collection doesn't exist, that's fine
            logger.warning(f"Could not delete collection (may not exist): {e}")
        
        # Recreate fresh empty collection with same configuration
        self.collection = self.client.get_or_create_collection(
            name=collection_name,
            metadata={"hnsw:space": "cosine"}  # Cosine similarity
        )
        logger.info(f"Created fresh empty Chroma collection: {collection_name}")

    def add_chunks(self, chunks: List[Chunk]) -> int:
        """
        Add chunks with embeddings to vector store.
        
        Splits large batches into smaller chunks to avoid ChromaDB batch size limits.

        Args:
            chunks: List of Chunk objects (must have embeddings)

        Returns:
            Number of chunks added

        Raises:
            ValueError: If chunks missing embeddings
        """
        if not chunks:
            return 0

        # Validate embeddings
        if any(c.embedding is None for c in chunks):
            raise ValueError("All chunks must have embeddings")

        # If batch is small, add directly
        if len(chunks) <= CHROMA_BATCH_SIZE:
            self._add_batch(chunks)
            return len(chunks)
        
        # For large batches, split into smaller batches
        logger.info(f"Adding {len(chunks)} chunks to vector store in batches of {CHROMA_BATCH_SIZE}")
        total_added = 0
        
        for i in range(0, len(chunks), CHROMA_BATCH_SIZE):
            batch = chunks[i:i + CHROMA_BATCH_SIZE]
            batch_num = i // CHROMA_BATCH_SIZE + 1
            total_batches = (len(chunks) + CHROMA_BATCH_SIZE - 1) // CHROMA_BATCH_SIZE
            logger.info(f"Adding batch {batch_num}/{total_batches} ({len(batch)} chunks)")
            
            self._add_batch(batch)
            total_added += len(batch)
        
        logger.info(f"Successfully added {total_added} chunks to vector store")
        return total_added

    def _add_batch(self, chunks: List[Chunk]) -> None:
        """
        Internal helper to add a single batch of chunks to ChromaDB.
        
        Args:
            chunks: List of Chunk objects (must be <= CHROMA_BATCH_SIZE)
        """
        # Prepare data
        ids = [f"{c.source_path}::{c.chunk_index}" for c in chunks]
        embeddings = [c.embedding for c in chunks]
        documents = [c.text for c in chunks]
        metadatas = []
        for c in chunks:
            metadata = {
                "source_path": c.source_path,
                "filename": c.filename,
                "doc_type": c.doc_type,
                "chunk_index": c.chunk_index,
                "topics": ",".join(c.topics) if c.topics else ""
            }
            # Only add non-None values to metadata (ChromaDB doesn't accept None)
            if c.created_at:
                metadata["created_at"] = c.created_at.isoformat()
            if c.subject:
                metadata["subject"] = c.subject
            metadatas.append(metadata)

        # Add to ChromaDB
        self.collection.add(
            ids=ids,
            embeddings=embeddings,
            documents=documents,
            metadatas=metadatas
        )

    def search(
        self,
        query_embedding: List[float],
        top_k: int = 10,
        filter_metadata: Optional[dict] = None,
        topics_filter: Optional[List[str]] = None
    ) -> List[Tuple[Chunk, float]]:
        """
        Search for similar chunks.

        Args:
            query_embedding: Query vector
            top_k: Number of results
            filter_metadata: Optional filters (e.g., {"doc_type": "pdf"})
            topics_filter: Optional list of topics to filter by

        Returns:
            List of (Chunk, similarity_score) tuples
        """
        # Check if collection is empty to prevent crashes
        if self.collection.count() == 0:
            return []  # Return empty list instead of querying empty collection
        
        # Build where clause for ChromaDB
        where_clause = filter_metadata
        
        if topics_filter:
            # Filter for documents containing any of the specified topics
            # Topics are stored as comma-separated string in metadata
            topic_conditions = [
                {"topics": {"$contains": topic}}
                for topic in topics_filter
            ]
            
            if where_clause:
                # Combine with existing filters
                where_clause = {
                    "$and": [
                        where_clause,
                        {"$or": topic_conditions}
                    ]
                }
            else:
                where_clause = {"$or": topic_conditions}
        
        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            where=where_clause
        )

        # Convert to Chunk objects
        chunks_with_scores = []
        for i in range(len(results['ids'][0])):
            metadata = results['metadatas'][0][i]

            # Parse created_at back to datetime
            created_at = datetime.fromisoformat(metadata['created_at']) if metadata['created_at'] else None

            chunk = Chunk(
                text=results['documents'][0][i],
                source_path=metadata['source_path'],
                filename=metadata['filename'],
                doc_type=metadata['doc_type'],
                chunk_index=metadata['chunk_index'],
                created_at=created_at,
                subject=metadata.get('subject'),
                topics=metadata['topics'].split(',') if metadata['topics'] else []
            )

            # Similarity score (ChromaDB returns distance, convert to similarity)
            similarity = 1 - results['distances'][0][i]  # Assuming cosine distance

            chunks_with_scores.append((chunk, similarity))

        return chunks_with_scores

    def get_stats(self) -> dict:
        """Get database statistics (count, size, etc.)."""
        count = self.collection.count()
        return {
            "total_chunks": count,
            "collection_name": COLLECTION_NAME,
            "persist_dir": CHROMA_PERSIST_DIR
        }

    def get_document_count(self) -> int:
        """Get count of unique documents."""
        try:
            all_metadata = self.collection.get()['metadatas']
            unique_sources = set(m.get('source_path') for m in all_metadata if m.get('source_path'))
            return len(unique_sources)
        except Exception:
            return 0

    def get_collection_size_mb(self) -> float:
        """Estimate collection size in MB."""
        try:
            chunk_count = self.collection.count()
            # Rough estimate: ~1KB per chunk (text + embedding + metadata)
            return round(chunk_count * 1.0 / 1024, 2)
        except Exception:
            return 0.0

    def clear(self) -> None:
        """Clear all data from collection."""
        self.client.delete_collection(COLLECTION_NAME)
        self.collection = self.client.create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"}
        )

    def get_recent_documents(self, limit: int = 20) -> List[dict]:
        """
        Return up to `limit` most recently indexed documents with metadata.

        Args:
            limit: Maximum number of documents to return

        Returns:
            List of dicts with keys: filename, date, topics, chunk_count, file_size_mb
        """
        try:
            # Get all metadata from collection
            all_data = self.collection.get()
            metadatas = all_data.get('metadatas', [])
            
            if not metadatas:
                return []
            
            # Group chunks by document (using source_path as document identity)
            doc_map = defaultdict(lambda: {
                'chunks': [],
                'topics_set': set(),
                'dates': [],
                'filename': None
            })
            
            for metadata in metadatas:
                source_path = metadata.get('source_path')
                if not source_path:
                    continue
                
                doc_map[source_path]['chunks'].append(metadata)
                doc_map[source_path]['filename'] = metadata.get('filename', source_path)
                
                # Collect topics
                topics_str = metadata.get('topics', '')
                if topics_str:
                    topics = [t.strip() for t in topics_str.split(',') if t.strip()]
                    doc_map[source_path]['topics_set'].update(topics)
                
                # Collect dates
                created_at = metadata.get('created_at')
                if created_at:
                    doc_map[source_path]['dates'].append(created_at)
            
            # Build document list
            documents = []
            for source_path, data in doc_map.items():
                # Get most recent date for this document
                date = None
                if data['dates']:
                    try:
                        # Sort dates and take the most recent
                        sorted_dates = sorted(data['dates'], reverse=True)
                        date = sorted_dates[0]
                    except Exception:
                        date = data['dates'][0] if data['dates'] else None
                
                # Sort topics alphabetically
                topics = sorted(list(data['topics_set']))
                
                documents.append({
                    'filename': data['filename'] or source_path,
                    'date': date,
                    'topics': topics,
                    'chunk_count': len(data['chunks']),
                    'file_size_mb': None  # Not available in current metadata
                })
            
            # Sort by date (most recent first), handling None dates
            def sort_key(doc):
                if doc['date'] is None:
                    return ''  # Empty string sorts to end
                return doc['date']
            
            documents.sort(key=sort_key, reverse=True)
            
            # Return top limit documents
            return documents[:limit]
            
        except Exception as e:
            print(f"Error getting recent documents: {e}")
            return []
