"""
OpenAI LLM client for GPT models.

This module provides integration with OpenAI's API as an alternative to
Claude or local Ollama models.
"""

from typing import Optional
from openai import AsyncOpenAI

from .base import LLMClient, LLMResponse, LLMError
from backend.config import settings


# System prompt for OpenAI (same structure as Claude client)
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


class OpenAIClient(LLMClient):
    """
    OpenAI LLM client for GPT models.

    Provides an alternative to Claude (Anthropic) and local Ollama models.
    """

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        """
        Initialize the OpenAI client.

        Args:
            api_key: OpenAI API key. Defaults to settings.OPENAI_API_KEY.
            model: Model name. Defaults to settings.OPENAI_MODEL.
        """
        self.api_key = api_key or settings.OPENAI_API_KEY
        self.model = model or settings.OPENAI_MODEL
        self._client: Optional[AsyncOpenAI] = None

    def _get_client(self) -> AsyncOpenAI:
        """Lazily initialize the OpenAI async client."""
        if self._client is None:
            if not self.api_key:
                raise LLMError(
                    "OpenAI API key not configured. "
                    "Set OPENAI_API_KEY in your environment or .env file."
                )
            self._client = AsyncOpenAI(api_key=self.api_key)
        return self._client

    def is_available(self) -> bool:
        """Check if the OpenAI API key is configured."""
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
        Generate investment explanation using OpenAI GPT models.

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

        try:
            # Custom prompt mode: use description directly as the prompt
            if use_custom_prompt:
                user_prompt = description
                # Add context chunks if available (for RAG)
                if context_chunks:
                    context_text = "\n\n---\n\n".join(context_chunks)
                    user_prompt = f"**Research Context:**\n{context_text}\n\n---\n\n{description}"

                # Send with minimal system instruction
                response = await client.chat.completions.create(
                    model=model_to_use,
                    messages=[
                        {"role": "system", "content": "You are a helpful assistant."},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=temp_to_use,
                    max_tokens=settings.MAX_TOKENS,
                )
            else:
                # Standard mode: use structured system + user prompts
                system_prompt = SYSTEM_PROMPT_TEMPLATE.format(bullet_count=bullet_count)
                user_prompt = build_user_prompt(description, tags, context_chunks, bullet_count)

                response = await client.chat.completions.create(
                    model=model_to_use,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    temperature=temp_to_use,
                    max_tokens=settings.MAX_TOKENS,
                )

            # Extract the generated text
            content = response.choices[0].message.content

            if not content:
                raise LLMError("OpenAI returned empty response")

            return LLMResponse(
                content=content.strip(),
                model=model_to_use,
                tokens_used=response.usage.total_tokens if response.usage else None,
                raw_response=response.model_dump() if hasattr(response, 'model_dump') else None,
            )

        except Exception as e:
            if isinstance(e, LLMError):
                raise
            raise LLMError(f"OpenAI API call failed: {str(e)}", original_error=e)
