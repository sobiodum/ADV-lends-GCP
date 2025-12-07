"""
Local LLM client using Ollama.

This module handles interactions with locally-hosted models via Ollama.
Ollama must be installed and running for this client to work.

SETUP INSTRUCTIONS:
-------------------
1. Install Ollama: https://ollama.ai/download

2. Pull your preferred model(s):
   > ollama pull phi3:mini      # Fast, good for testing (2.3GB)
   > ollama pull llama3.1:8b    # Best quality for summaries (4.7GB)

3. Ollama runs automatically as a service on http://localhost:11434

4. Set OLLAMA_MODEL in your .env to choose which model to use.
"""

import httpx
import logging
from typing import Optional

from .base import LLMClient, LLMResponse, LLMError
from backend.config import settings, AVAILABLE_LOCAL_MODELS

logger = logging.getLogger(__name__)


# System prompt - same as cloud.py for consistency
SYSTEM_PROMPT_TEMPLATE = """You are an expert investment analyst working for a sophisticated multi-family office. Your role is to create clear, concise, client-friendly explanations of investment themes, market opportunities, and ETFs.

Your output must be:
- **Exactly {bullet_count} bullet points** (no more, no less)
- **Concise**: Each bullet should be 1-2 sentences maximum
- **Client-friendly**: Avoid jargon; explain in terms a sophisticated but non-expert client would understand
- **Balanced**: Mention both the opportunity and relevant considerations where appropriate
- **Professional**: Use a confident but not promotional tone

Format each bullet point starting with "• " (bullet character followed by space).

Do NOT include any introductory text, headers, or conclusions—just the bullet points."""


def build_user_prompt(
    description: str,
    tags: Optional[str] = None,
    context_chunks: Optional[list[str]] = None,
    bullet_count: int = 5,
) -> str:
    """
    Build the user prompt from the investment description, tags, and any
    retrieved context from the research corpus.
    """
    prompt_parts = []
    prompt_parts.append(f"**Investment to explain:**\n{description}")

    if tags and tags.strip():
        prompt_parts.append(f"\n**Relevant tags:** {tags}")

    if context_chunks:
        context_text = "\n\n---\n\n".join(context_chunks)
        prompt_parts.append(
            f"\n**Relevant excerpts from research reports:**\n{context_text}\n\n"
            "Use these excerpts to inform your explanation. "
            "Do not fabricate information beyond what is provided."
        )

    prompt_parts.append(
        f"\nPlease generate exactly {bullet_count} concise bullet points explaining why this "
        "investment makes sense and what key factors a client should understand."
    )

    return "\n".join(prompt_parts)


class LocalLLMClient(LLMClient):
    """
    Local LLM client using Ollama.

    This client enables running models locally without internet connectivity
    or API costs. Best for users with privacy requirements or who want
    to experiment without usage fees.

    Note: Response times on CPU can be 30-60+ seconds for larger models.
    """

    def __init__(
        self,
        model: Optional[str] = None,
        base_url: Optional[str] = None,
        timeout: Optional[float] = None,
    ):
        """
        Initialise the Ollama client.

        Args:
            model: Ollama model name (e.g., "phi3:mini", "llama3.1:8b").
                   Defaults to settings.OLLAMA_MODEL.
            base_url: Ollama server URL. Defaults to settings.OLLAMA_BASE_URL.
            timeout: Request timeout in seconds. Defaults to settings.OLLAMA_TIMEOUT.
        """
        self.model = model or settings.OLLAMA_MODEL
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.timeout = timeout or settings.OLLAMA_TIMEOUT
        self._available: Optional[bool] = None
        
        # Validate model is in registry (warn if not, but don't fail)
        registered_ids = [m["id"] for m in AVAILABLE_LOCAL_MODELS]
        if self.model not in registered_ids:
            logger.warning(
                f"Model '{self.model}' is not in AVAILABLE_LOCAL_MODELS registry. "
                f"Consider adding it to backend/config.py for better integration."
            )

    def _get_client(self) -> httpx.AsyncClient:
        """Create an async HTTP client for Ollama API calls."""
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=self.timeout,
        )

    async def _check_ollama_running(self) -> bool:
        """Check if Ollama server is running and accessible."""
        try:
            async with self._get_client() as client:
                response = await client.get("/api/tags")
                return response.status_code == 200
        except Exception:
            return False

    async def _check_model_available(self) -> bool:
        """Check if the configured model is pulled/available."""
        try:
            async with self._get_client() as client:
                response = await client.get("/api/tags")
                if response.status_code != 200:
                    return False

                data = response.json()
                available_models = [m["name"] for m in data.get("models", [])]

                # Check for exact match or partial match
                for available in available_models:
                    if self.model in available or available.startswith(self.model.split(":")[0]):
                        return True

                return self.model in available_models

        except Exception:
            return False

    def is_available(self) -> bool:
        """
        Check if Ollama is configured.

        Note: This is a sync method that just checks configuration.
        Use check_health() for actual connectivity test.
        """
        return bool(self.model)

    async def check_health(self) -> dict:
        """
        Perform a full health check of the Ollama setup.

        Returns:
            Dict with health status information.
        """
        result = {
            "ollama_running": False,
            "model_available": False,
            "configured_model": self.model,
            "base_url": self.base_url,
            "available_models": [],
        }

        try:
            async with self._get_client() as client:
                response = await client.get("/api/tags")
                if response.status_code == 200:
                    result["ollama_running"] = True
                    data = response.json()
                    result["available_models"] = [m["name"] for m in data.get("models", [])]

                    for available in result["available_models"]:
                        if self.model in available or available.startswith(self.model.split(":")[0]):
                            result["model_available"] = True
                            break

        except httpx.ConnectError:
            result["error"] = "Cannot connect to Ollama. Is it running?"
        except Exception as e:
            result["error"] = str(e)

        return result

    async def generate_explanation(
        self,
        description: str,
        tags: Optional[str] = None,
        context_chunks: Optional[list[str]] = None,
        model: Optional[str] = None,
        temperature: Optional[float] = None,
        bullet_count: int = 5,
        use_custom_prompt: bool = False,
    ) -> LLMResponse:
        """
        Generate investment explanation using local Ollama model.

        Args:
            description: The investment description from the user.
            tags: Optional comma-separated tags.
            context_chunks: Optional relevant chunks from research corpus.
            model: Optional model override.
            temperature: Optional temperature override.
            bullet_count: Number of bullet points to generate.
            use_custom_prompt: If True, bypasses system prompt and uses description as raw prompt.

        Returns:
            LLMResponse with the generated bullet points.

        Raises:
            LLMError: If the local model call fails.
        """
        # Use provided values or fall back to defaults
        model_to_use = model or self.model
        temp_to_use = temperature if temperature is not None else settings.TEMPERATURE

        # Custom prompt mode: use description directly as the prompt
        if use_custom_prompt:
            user_prompt = description
            # Add context chunks if available (for RAG)
            if context_chunks:
                context_text = "\n\n---\n\n".join(context_chunks)
                user_prompt = f"**Research Context:**\n{context_text}\n\n---\n\n{description}"
            messages = [{"role": "user", "content": user_prompt}]
        else:
            # Standard investment explanation mode
            user_prompt = build_user_prompt(description, tags, context_chunks, bullet_count)
            system_prompt = SYSTEM_PROMPT_TEMPLATE.format(bullet_count=bullet_count)
            messages = [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ]

        try:
            async with self._get_client() as client:
                # Use Ollama's chat API for better instruction following
                response = await client.post(
                    "/api/chat",
                    json={
                        "model": model_to_use,
                        "messages": messages,
                        "stream": False,
                        "options": {
                            "temperature": temp_to_use,
                            "num_predict": settings.MAX_TOKENS,
                        },
                    },
                )

                if response.status_code != 200:
                    error_text = response.text
                    raise LLMError(f"Ollama API error (HTTP {response.status_code}): {error_text}")

                data = response.json()
                content = data.get("message", {}).get("content", "")

                if not content:
                    raise LLMError("Ollama returned an empty response")

                return LLMResponse(
                    content=content,
                    model=model_to_use,
                    tokens_used=data.get("eval_count"),
                    raw_response={
                        "total_duration": data.get("total_duration"),
                        "load_duration": data.get("load_duration"),
                        "prompt_eval_count": data.get("prompt_eval_count"),
                        "eval_count": data.get("eval_count"),
                    },
                )

        except httpx.ConnectError as e:
            raise LLMError(
                "Cannot connect to Ollama. Please ensure Ollama is installed and running. "
                "Download from: https://ollama.ai/download",
                original_error=e,
            )
        except httpx.TimeoutException as e:
            raise LLMError(
                f"Ollama request timed out after {self.timeout}s. "
                "Local models can be slow on CPU. Try a smaller model like phi3:mini.",
                original_error=e,
            )
        except LLMError:
            raise
        except Exception as e:
            raise LLMError(
                f"Unexpected error calling Ollama: {str(e)}",
                original_error=e,
            )

    async def list_models(self) -> list[dict]:
        """List all models available in Ollama with their details."""
        try:
            async with self._get_client() as client:
                response = await client.get("/api/tags")
                if response.status_code == 200:
                    data = response.json()
                    return data.get("models", [])
                return []
        except Exception:
            return []

    async def check_model_available(self, model_id: str) -> bool:
        """
        Check if a specific model is available in Ollama.
        
        Args:
            model_id: The model identifier (e.g., "llama3.1:8b")
            
        Returns:
            True if model is pulled and available, False otherwise
        """
        try:
            async with self._get_client() as client:
                response = await client.get("/api/tags")
                if response.status_code != 200:
                    return False
                
                data = response.json()
                available_models = [m["name"] for m in data.get("models", [])]
                
                # Check for exact match or partial match
                for available in available_models:
                    if model_id == available or available.startswith(model_id.split(":")[0]):
                        return True
                
                return False
        except Exception:
            return False
