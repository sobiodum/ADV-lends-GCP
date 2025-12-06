import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Search, AlertCircle, History, Clock } from 'lucide-react';

interface DebugChunk {
  filename: string;
  text_preview: string;
  full_text: string;
  relevance_score: number;
  recency_score: number;
  combined_score: number;
  topics: string[];
  created_at: string | null;
  doc_type: string;
  chunk_index: number;
}

interface DebugResponse {
  query: string;
  chunks: DebugChunk[];
  retrieval_time_ms: number;
}

interface QueryLog {
  timestamp: string;
  query: string;
  model: string;
  num_chunks_retrieved: number;
  answer_preview: string;
  retrieval_time_ms: number;
  generation_time_ms: number;
  total_time_ms: number;
  retrieved_sources: string[];
}

interface LogsResponse {
  logs: QueryLog[];
  total: number;
  limit: number;
  offset: number;
}

export default function RAGDebugPage() {
  const [activeTab, setActiveTab] = useState('retrieval');
  const [query, setQuery] = useState('');
  const [topK, setTopK] = useState(10);
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<DebugResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  // History tab state
  const [historyLogs, setHistoryLogs] = useState<QueryLog[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyTotal, setHistoryTotal] = useState(0);

  const handleDebugRetrieval = async () => {
    if (!query.trim()) {
      setError('Please enter a query');
      return;
    }

    setIsLoading(true);
    setError(null);
    setResults(null);

    try {
      const response = await fetch('http://127.0.0.1:8000/api/rag/debug-retrieval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: query.trim(),
          top_k: topK,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to retrieve chunks');
      }

      const data: DebugResponse = await response.json();
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      console.error('Debug retrieval error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && e.ctrlKey) {
      handleDebugRetrieval();
    }
  };

  const fetchQueryHistory = async () => {
    setHistoryLoading(true);
    setHistoryError(null);

    try {
      const response = await fetch('http://127.0.0.1:8000/api/rag/logs?limit=50&offset=0');

      if (!response.ok) {
        throw new Error('Failed to fetch query history');
      }

      const data: LogsResponse = await response.json();
      setHistoryLogs(data.logs);
      setHistoryTotal(data.total);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'An error occurred');
      console.error('Failed to fetch query history:', err);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Fetch history when History tab is activated
  useEffect(() => {
    if (activeTab === 'history') {
      fetchQueryHistory();
    }
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-8 max-w-7xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">RAG Debug: Retrieval Inspector</h1>
          <p className="text-muted-foreground">
            Inspect retrieved chunks and scores, or view query history
          </p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="retrieval">
              <Search className="mr-2 h-4 w-4" />
              Debug Retrieval
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="mr-2 h-4 w-4" />
              Query History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="retrieval" className="space-y-6">
            <Card className="p-6">
          <div className="space-y-4">
            <div>
              <Label htmlFor="query" className="text-base font-semibold">
                Query
              </Label>
              <Textarea
                id="query"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Enter your search query... (Ctrl+Enter to submit)"
                className="mt-2 min-h-[100px]"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="topK" className="text-sm font-medium">
                Top K Results: {topK}
              </Label>
              <Slider
                id="topK"
                value={[topK]}
                onValueChange={(v) => setTopK(v[0])}
                min={1}
                max={50}
                step={1}
                className="mt-2"
              />
              <p className="text-xs text-muted-foreground">
                Number of chunks to retrieve (1-50)
              </p>
            </div>

            <Button
              onClick={handleDebugRetrieval}
              disabled={isLoading || !query.trim()}
              className="w-full"
              size="lg"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Retrieving...
                </>
              ) : (
                <>
                  <Search className="mr-2 h-4 w-4" />
                  Debug Retrieval
                </>
              )}
            </Button>
            </div>
            </Card>

            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {results && (
          <Card className="p-6">
            <div className="mb-6">
              <h2 className="text-xl font-semibold mb-2">
                Retrieved {results.chunks.length} chunk{results.chunks.length !== 1 ? 's' : ''}
              </h2>
              <p className="text-sm text-muted-foreground">
                Retrieval time: {results.retrieval_time_ms}ms
              </p>
            </div>

            {results.chunks.length === 0 ? (
              <Alert>
                <AlertDescription>
                  No chunks found matching your query. Try indexing documents first.
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-4">
                {results.chunks.map((chunk, idx) => (
                  <Card key={idx} className="p-4 border-l-4 border-l-primary">
                    <div className="space-y-3">
                      {/* Header with filename and scores */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-sm truncate" title={chunk.filename}>
                            {chunk.filename}
                          </h3>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs px-2 py-0.5 rounded bg-muted">
                              {chunk.doc_type}
                            </span>
                            {chunk.created_at && (
                              <span className="text-xs text-muted-foreground">
                                {new Date(chunk.created_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 text-xs shrink-0">
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Relevance:</span>
                            <span className="font-mono font-semibold text-green-600">
                              {chunk.relevance_score.toFixed(3)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Recency:</span>
                            <span className="font-mono font-semibold text-blue-600">
                              {chunk.recency_score.toFixed(3)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Combined:</span>
                            <span className="font-mono font-bold text-primary">
                              {chunk.combined_score.toFixed(3)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Text preview */}
                      <div className="bg-muted/30 rounded p-3">
                        <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                          {chunk.text_preview}
                        </p>
                      </div>

                      {/* Topics */}
                      {chunk.topics && chunk.topics.length > 0 && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium text-muted-foreground">Topics:</span>
                          {chunk.topics.map((topic, topicIdx) => (
                            <span
                              key={topicIdx}
                              className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary"
                            >
                              {topic}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Metadata footer */}
                      <div className="text-xs text-muted-foreground pt-2 border-t">
                        Chunk #{chunk.chunk_index}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
            </Card>
            )}
          </TabsContent>

          <TabsContent value="history" className="space-y-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-semibold">Query History</h2>
                <p className="text-sm text-muted-foreground">
                  {historyTotal > 0 ? `Showing ${historyLogs.length} of ${historyTotal} queries` : 'No query history yet'}
                </p>
              </div>
              <Button
                onClick={fetchQueryHistory}
                disabled={historyLoading}
                variant="outline"
                size="sm"
              >
                {historyLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <History className="mr-2 h-4 w-4" />
                    Refresh
                  </>
                )}
              </Button>
            </div>

            {historyError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{historyError}</AlertDescription>
              </Alert>
            )}

            {historyLoading && historyLogs.length === 0 ? (
              <Card className="p-8">
                <div className="flex items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              </Card>
            ) : historyLogs.length === 0 ? (
              <Card className="p-8">
                <Alert>
                  <AlertDescription>
                    No query history found. Run some queries from the main RAG page to see them here.
                  </AlertDescription>
                </Alert>
              </Card>
            ) : (
              <div className="space-y-4">
                {historyLogs.map((log, idx) => (
                  <Card key={`${log.timestamp}-${idx}`} className="p-5 border-l-4 border-l-blue-500">
                    <div className="space-y-3">
                      {/* Header with timestamp and timing */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-base mb-1">{log.query}</h3>
                          <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {new Date(log.timestamp).toLocaleString()}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-muted">
                              {log.model}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 text-xs shrink-0">
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Total:</span>
                            <span className="font-mono font-semibold text-primary">
                              {log.total_time_ms}ms
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Retrieval:</span>
                            <span className="font-mono text-green-600">
                              {log.retrieval_time_ms}ms
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">Generation:</span>
                            <span className="font-mono text-blue-600">
                              {log.generation_time_ms}ms
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Answer preview */}
                      {log.answer_preview && (
                        <div className="bg-muted/30 rounded p-3">
                          <p className="text-sm text-foreground line-clamp-2">
                            {log.answer_preview}
                          </p>
                        </div>
                      )}

                      {/* Retrieved sources */}
                      {log.retrieved_sources && log.retrieved_sources.length > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              Retrieved Sources ({log.num_chunks_retrieved} chunks):
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {log.retrieved_sources.map((source, sourceIdx) => (
                              <span
                                key={sourceIdx}
                                className="text-xs px-2 py-1 rounded bg-primary/10 text-primary truncate max-w-xs"
                                title={source}
                              >
                                {source}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-6 text-center">
          <a
            href="/rag"
            className="text-sm text-muted-foreground hover:text-foreground underline"
          >
            ← Back to RAG Query Page
          </a>
        </div>
      </div>
    </div>
  );
}
