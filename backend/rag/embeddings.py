"""Embedding generation using sentence-transformers."""
from sentence_transformers import SentenceTransformer
import numpy as np
from typing import List
import logging
from .config import EMBEDDING_MODEL, EMBEDDING_BATCH_SIZE

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Wrapper for sentence-transformers embedding model."""

    _instance = None  # Singleton

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance.model = SentenceTransformer(EMBEDDING_MODEL)
            cls._instance.batch_size = EMBEDDING_BATCH_SIZE
            print(f"Loaded embedding model: {EMBEDDING_MODEL}")
            print(f"Embedding batch size: {EMBEDDING_BATCH_SIZE}")
        return cls._instance

    def encode_batch(self, texts: List[str]) -> np.ndarray:
        """
        Generate embeddings for batch of texts with safe batching.
        
        Splits large lists of texts into smaller batches to avoid
        "Batch size greater than max batch size" errors.

        Args:
            texts: List of text chunks (can be thousands)

        Returns:
            numpy array of shape (len(texts), embedding_dim)
        """
        if not texts:
            return np.array([])
        
        # If texts list is small, encode directly
        if len(texts) <= self.batch_size:
            return self.model.encode(
                texts,
                show_progress_bar=True,
                normalize_embeddings=True
            )
        
        # For large lists, manually batch to avoid exceeding limits
        logger.info(f"Encoding {len(texts)} texts in batches of {self.batch_size}")
        all_embeddings = []
        
        for i in range(0, len(texts), self.batch_size):
            batch = texts[i:i + self.batch_size]
            batch_end = min(i + self.batch_size, len(texts))
            logger.debug(f"Encoding batch {i//self.batch_size + 1}: texts {i}-{batch_end}")
            
            batch_embeddings = self.model.encode(
                batch,
                show_progress_bar=False,  # Disable per-batch progress
                normalize_embeddings=True
            )
            all_embeddings.append(batch_embeddings)
        
        # Concatenate all batch results
        return np.vstack(all_embeddings)

    def encode_single(self, text: str) -> List[float]:
        """Generate embedding for single text."""
        embedding = self.model.encode(
            [text],
            normalize_embeddings=True
        )[0]
        return embedding.tolist()
