"""Embedding generation using sentence-transformers."""
from sentence_transformers import SentenceTransformer
import numpy as np
from typing import List, Optional
import logging
from backend.config import settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Wrapper for sentence-transformers embedding model."""

    def __init__(self, model_name: Optional[str] = None):
        """Initialize embedding service with configurable model.
        
        Args:
            model_name: Name of the sentence-transformers model to use.
                       If None, uses settings.EMBEDDING_MODEL from config/env.
        """
        if model_name is None:
            model_name = settings.EMBEDDING_MODEL
        
        self.model_name = model_name
        self.batch_size = settings.EMBEDDING_BATCH_SIZE
        self.model = SentenceTransformer(model_name)
        
        logger.info(f"Loaded embedding model: {model_name}")
        logger.info(f"Embedding batch size: {self.batch_size}")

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
