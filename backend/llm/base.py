"""
Abstract base class for LLM clients.

This module defines the interface that both cloud and local LLM clients
must implement, enabling seamless switching between model sources.
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


@dataclass
class LLMResponse:
    """Standardised response from any LLM client."""

    content: str  # The generated text
    model: str  # Which model was used
    tokens_used: Optional[int] = None  # Token count if available
    raw_response: Optional[dict] = None  # Full API response for debugging


class LLMClient(ABC):
    """
    Abstract base class for LLM clients.

    Both CloudLLMClient (Anthropic/OpenAI) and LocalLLMClient (Ollama)
    will implement this interface, allowing the API layer to be agnostic
    about which model is being used.
    """

    @abstractmethod
    async def generate_explanation(
        self,
        description: str,
        tags: Optional[str] = None,
        context_chunks: Optional[list[str]] = None,
    ) -> LLMResponse:
        """
        Generate a client-friendly investment explanation.

        Args:
            description: The investment description from the user.
            tags: Optional comma-separated tags (sector, region, theme).
            context_chunks: Optional list of relevant text chunks from
                           the research corpus (for RAG in Stage 2).

        Returns:
            LLMResponse containing the generated bullet points.

        Raises:
            LLMError: If the LLM call fails.
        """
        pass

    @abstractmethod
    def is_available(self) -> bool:
        """
        Check if this LLM client is properly configured and available.

        Returns:
            True if the client can be used, False otherwise.
        """
        pass


class LLMError(Exception):
    """Custom exception for LLM-related errors."""

    def __init__(self, message: str, original_error: Optional[Exception] = None):
        super().__init__(message)
        self.original_error = original_error
