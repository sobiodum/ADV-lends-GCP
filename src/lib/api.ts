/**
 * API service for the Research Lens Playground
 * 
 * Expected backend response format:
 * {
 *   "explanation": "• Bullet 1...\n• Bullet 2...\n• Bullet 3..."
 * }
 * 
 * The explanation field contains bullet points as a single string,
 * separated by newlines. Each bullet starts with "• " or "- ".
 */

export interface ExplanationRequest {
  description: string;
  tags: string;
  model_source: 'cloud' | 'local';
}

export interface ExplanationResponse {
  explanation: string;
}

/**
 * Fetches an LLM-generated explanation for the given investment description.
 * 
 * @param description - The investment description text from the user
 * @param tags - Optional comma-separated tags (sector, region, theme)
 * @param modelSource - Either 'cloud' (Claude/OpenAI) or 'local' (future)
 * @returns Promise resolving to the explanation response
 */
export async function fetchExplanation(
  description: string,
  tags: string,
  modelSource: 'cloud' | 'local'
): Promise<ExplanationResponse> {
  const response = await fetch('http://localhost:8000/explain-investment', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      description,
      tags,
      model_source: modelSource,
    } as ExplanationRequest),
  });

  if (!response.ok) {
    throw new Error(`API request failed with status ${response.status}`);
  }

  return response.json();
}
