/**
 * API service for the Research Lens Playground
 * 
 * Expected backend response format:
 * {
 *   "explanation": "• Bullet 1...\n• Bullet 2...\n• Bullet 3...",
 *   "model": "llama3.1:8b",
 *   "generation_time_ms": 45230
 * }
 */

const API_BASE = 'http://localhost:5174';

export interface ExplanationRequest {
  description: string;
  tags: string;
  model_source: 'cloud' | 'local';
  model?: string;  // Specific model to use (e.g., "llama3.1:8b")
  temperature?: number;
  bullet_count?: number;  // 3 or 5
  use_custom_prompt?: boolean;  // If true, bypasses investment analyst system prompt
  corpus_paths?: string[];  // Folders to search for research documents
}

export interface ExplanationResponse {
  explanation: string;
  model: string;
  generation_time_ms: number;
  tokens_used?: number;
}

export interface HealthResponse {
  status: string;
  cloud_llm_available: boolean;
  local_llm_available: boolean;
  local_llm_model: string | null;
  local_llm_status: string | null;
  retrieval_available: boolean;
}

export interface ModelInfo {
  id: string;
  name: string;
  source: 'cloud' | 'local';
  size: string | null;
}

export interface ModelsResponse {
  models: ModelInfo[];
}

/**
 * Fetches an LLM-generated explanation for the given investment description.
 */
export async function fetchExplanation(
  request: ExplanationRequest
): Promise<ExplanationResponse> {
  const response = await fetch(`${API_BASE}/explain-investment`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `API request failed with status ${response.status}`);
  }

  return response.json();
}

/**
 * Fetches available models from the backend.
 */
export async function fetchModels(): Promise<ModelsResponse> {
  const response = await fetch(`${API_BASE}/models`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch models');
  }

  return response.json();
}

/**
 * Fetches health status from the backend.
 */
export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/health`);
  
  if (!response.ok) {
    throw new Error('Failed to fetch health status');
  }

  return response.json();
}

// ============================================================================
// RAG API Interfaces and Functions
// ============================================================================

export interface RAGQueryRequest {
  query: string;
  model: string;
  tags?: string;
  top_k?: number;
  relevance_weight?: number;
  recency_weight?: number;
  topics_filter?: string[];
  llm_source?: string;  // 'local' | 'openai' | 'claude'
}

export interface RAGQueryResponse {
  answer: string;
  sources: RAGSource[];
  retrieval_time_ms: number;
  generation_time_ms: number;
  context_chunks?: RAGContextChunk[];
  avg_relevance_score?: number;
  avg_recency_score?: number;
  topics_covered?: string[];
}

export interface RAGSource {
  filename: string;
  date: string;
  snippet: string;
  citation: string;
  relevance_score?: number;
  recency_score?: number;
  combined_score?: number;
  topics?: string[];
  created_at?: string;
}

export interface RAGContextChunk {
  filename: string;
  text: string;
  text_preview: string;
  relevance_score: number;
  recency_score: number;
  combined_score: number;
  topics: string[];
  created_at: string | null;
  doc_type: string;
  chunk_index: number;
}

export interface IndexRequest {
  paths: string[];
}

export interface IndexResponse {
  status: string;
  documents_processed: number;
  chunks_created: number;
  time_elapsed_seconds: number;
}

export interface RAGStatusResponse {
  indexed_documents: string;
  indexed_chunks: number;
  embedding_model: string;
  vector_store_size_mb: number;
}

/**
 * Queries the RAG system with a user question.
 */
export async function fetchRAGQuery(request: RAGQueryRequest): Promise<RAGQueryResponse> {
  const response = await fetch(`${API_BASE}/api/rag/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'RAG query failed');
  }

  return response.json();
}

/**
 * Triggers document indexing.
 * If paths is not provided, uses RESEARCH_CORPUS_PATHS from backend .env
 */
export async function triggerIndexing(paths?: string[]): Promise<IndexResponse> {
  const response = await fetch(`${API_BASE}/api/rag/index`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths: paths || null }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Indexing failed');
  }

  return response.json();
}

/**
 * Fetches the current RAG system status.
 */
export async function fetchRAGStatus(): Promise<RAGStatusResponse> {
  const response = await fetch(`${API_BASE}/api/rag/status`);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch RAG status');
  }

  return response.json();
}

/**
 * RAG Config Interface
 */
export interface RAGConfig {
  corpus_paths: string[];
  embedding_model: string;
  chroma_persist_dir: string;
}

/**
 * Fetches RAG configuration including corpus paths.
 */
export async function fetchRAGConfig(): Promise<RAGConfig> {
  const response = await fetch(`${API_BASE}/api/rag/config`);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch RAG config');
  }

  return response.json();
}

/**
 * Fetches all available topics from indexed documents.
 */
export async function fetchAvailableTopics(): Promise<string[]> {
  const response = await fetch(`${API_BASE}/api/rag/topics`);

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch topics');
  }

  const data = await response.json();
  return data.topics;
}

/**
 * Trade Ideas API
 */
export interface TradeIdea {
  label: string;
  direction: string;
  rationale: string;
  source: string;
  date: string | null;
  score: number | null;
}

export interface TradeIdeasRequest {
  topics: string[];
  daysBack: number;
  topK: number;
  llmSource?: string;
}

export interface TradeIdeasResponse {
  trade_ideas: TradeIdea[];
  total_chunks_analyzed: number;
  date_range: string;
}

/**
 * Fetches trade ideas from recent research documents.
 */
export async function fetchTradeIdeas(params: TradeIdeasRequest): Promise<TradeIdeasResponse> {
  const response = await fetch(`${API_BASE}/api/rag/trade-ideas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topics: params.topics.length > 0 ? params.topics : null,
      days_back: params.daysBack,
      top_k: params.topK,
      llm_source: params.llmSource || 'local',
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to fetch trade ideas');
  }

  return response.json();
}

/**
 * Risk Summary API
 */
export interface RiskSummaryRequest {
  topic: string;
  investmentDescription: string;
  llmSource?: string;
}

export interface RiskSummaryResponse {
  risk_summary: string;
  topic: string;
  investment_description: string;
  chunks_analyzed: number;
}

/**
 * Fetches a risk summary for an investment thesis filtered by topic.
 */
export async function fetchRiskSummary(params: RiskSummaryRequest): Promise<RiskSummaryResponse> {
  const response = await fetch(`${API_BASE}/api/rag/risk-summary`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: params.topic,
      investment_description: params.investmentDescription,
      llm_source: params.llmSource || 'local',
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || 'Failed to generate risk summary');
  }

  return response.json();
}

/**
 * Recent Documents API
 */
export interface RecentDocument {
  filename: string;
  date: string | null;
  topics: string[];
  chunk_count: number;
  file_size_mb: number | null;
}

export interface RecentDocumentsResponse {
  documents: RecentDocument[];
}

/**
 * Fetches list of most recently indexed documents.
 */
export async function fetchRecentDocuments(limit: number = 20): Promise<RecentDocument[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  const response = await fetch(`${API_BASE}/api/rag/recent-documents?${params.toString()}`);

  if (!response.ok) {
    throw new Error('Failed to fetch recent documents');
  }

  const data: RecentDocumentsResponse = await response.json();
  return data.documents ?? [];
}
