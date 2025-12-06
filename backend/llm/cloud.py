"""
Cloud LLM client using Anthropic's Claude API.

This module handles all interactions with Claude 3.5 Sonnet for generating
client-friendly investment explanations.
"""

import anthropic
from typing import Optional

from .base import LLMClient, LLMResponse, LLMError
from backend.config import settings


# System prompt that defines Claude's role and output format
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

    Args:
        description: The user's investment description.
        tags: Optional comma-separated tags.
        context_chunks: Optional relevant excerpts from research documents.
        bullet_count: Number of bullet points to generate.

    Returns:
        Formatted prompt string for the LLM.
    """
    prompt_parts = []

    # Main investment description
    prompt_parts.append(f"**Investment to explain:**\n{description}")

    # Add tags if provided
    if tags and tags.strip():
        prompt_parts.append(f"\n**Relevant tags:** {tags}")

    # Add research context if available (Stage 2 RAG)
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


class CloudLLMClient(LLMClient):
    """
    Cloud LLM client using Anthropic's Claude API.

    This is the primary LLM client for Stage 1, calling Claude 3.5 Sonnet
    to generate investment explanations.
    """

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        """
        Initialise the Anthropic client.

        Args:
            api_key: Anthropic API key. Defaults to settings.ANTHROPIC_API_KEY.
            model: Model name. Defaults to settings.DEFAULT_MODEL.
        """
        self.api_key = api_key or settings.ANTHROPIC_API_KEY
        self.model = model or settings.DEFAULT_MODEL
        self._client: Optional[anthropic.AsyncAnthropic] = None

    def _get_client(self) -> anthropic.AsyncAnthropic:
        """Lazily initialise the Anthropic async client."""
        if self._client is None:
            if not self.api_key:
                raise LLMError(
                    "Anthropic API key not configured. "
                    "Set ANTHROPIC_API_KEY in your environment or .env file."
                )
            self._client = anthropic.AsyncAnthropic(api_key=self.api_key)
        return self._client

    def is_available(self) -> bool:
        """Check if the Anthropic API key is configured."""
        return bool(self.api_key)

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
        Generate investment explanation using Claude.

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
            LLMError: If the API call fails.
        """
        client = self._get_client()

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
            system_prompt = None  # No system prompt in custom mode
        else:
            # Standard investment explanation mode
            user_prompt = build_user_prompt(description, tags, context_chunks, bullet_count)
            system_prompt = SYSTEM_PROMPT_TEMPLATE.format(bullet_count=bullet_count)

        try:
            # Build request parameters
            request_params = {
                "model": model_to_use,
                "max_tokens": settings.MAX_TOKENS,
                "temperature": temp_to_use,
                "messages": [{"role": "user", "content": user_prompt}],
            }

            # Only add system prompt if not in custom mode
            if system_prompt:
                request_params["system"] = system_prompt

            response = await client.messages.create(**request_params)

            # Extract the text content from the response
            content = response.content[0].text if response.content else ""

            return LLMResponse(
                content=content,
                model=response.model,
                tokens_used=response.usage.output_tokens if response.usage else None,
                raw_response={
                    "id": response.id,
                    "type": response.type,
                    "stop_reason": response.stop_reason,
                },
            )

        except anthropic.APIConnectionError as e:
            raise LLMError(
                "Failed to connect to Anthropic API. Check your internet connection.",
                original_error=e,
            )
        except anthropic.RateLimitError as e:
            raise LLMError(
                "Anthropic API rate limit exceeded. Please try again later.",
                original_error=e,
            )
        except anthropic.AuthenticationError as e:
            raise LLMError(
                "Invalid Anthropic API key. Please check your configuration.",
                original_error=e,
            )
        except anthropic.APIError as e:
            raise LLMError(
                f"Anthropic API error: {str(e)}",
                original_error=e,
            )
        except Exception as e:
            raise LLMError(
                f"Unexpected error calling Claude: {str(e)}",
                original_error=e,
            )
