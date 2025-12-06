/**
 * RAGIndexingPage - Corpus indexing control panel
 */
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ArrowLeft, RefreshCw, Play, Loader2, FolderOpen } from "lucide-react";
import { fetchRAGStatus, fetchRAGConfig, triggerIndexing } from "@/lib/api";
import type { RAGStatusResponse, RAGConfig, IndexResponse } from "@/lib/api";

export default function RAGIndexingPage() {
  const [status, setStatus] = useState<RAGStatusResponse | null>(null);
  const [config, setConfig] = useState<RAGConfig | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexResult, setIndexResult] = useState<IndexResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load status and config on mount
  useEffect(() => {
    loadStatusAndConfig();
  }, []);

  const loadStatusAndConfig = async () => {
    setIsLoadingStatus(true);
    setError(null);
    try {
      const [statusData, configData] = await Promise.all([
        fetchRAGStatus(),
        fetchRAGConfig(),
      ]);
      setStatus(statusData);
      setConfig(configData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load status");
    } finally {
      setIsLoadingStatus(false);
    }
  };

  const handleRefreshStatus = async () => {
    await loadStatusAndConfig();
  };

  const handleRunIndexing = async () => {
    setIsIndexing(true);
    setError(null);
    setIndexResult(null);

    try {
      // Trigger indexing without paths - backend will use RESEARCH_CORPUS_PATHS from .env
      const result = await triggerIndexing();
      setIndexResult(result);

      // Refresh status after indexing completes
      await loadStatusAndConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Indexing failed");
    } finally {
      setIsIndexing(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4 mb-2">
            <Link to="/rag">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to RAG
              </Button>
            </Link>
            <h1 className="text-3xl font-bold">Corpus Indexing</h1>
          </div>
          <p className="text-muted-foreground">
            Manage document indexing for your research corpus
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-4xl">
        {/* Error Banner */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Section 1: Configured Paths */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5" />
              Configured Corpus Paths
            </CardTitle>
            <CardDescription>
              These directories will be scanned for research documents when indexing runs
            </CardDescription>
          </CardHeader>
          <CardContent>
            {config && config.corpus_paths.length > 0 ? (
              <ul className="space-y-2">
                {config.corpus_paths.map((path, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-muted-foreground mt-0.5">•</span>
                    <code className="text-sm bg-muted px-2 py-1 rounded flex-1 break-all">
                      {path}
                    </code>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                {isLoadingStatus
                  ? "Loading configuration..."
                  : "No corpus paths configured. Set RESEARCH_CORPUS_PATHS in backend/.env"}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Section 2: Current Status */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Current Index Status</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefreshStatus}
                disabled={isLoadingStatus}
              >
                <RefreshCw className={`mr-2 h-4 w-4 ${isLoadingStatus ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
            <CardDescription>Current state of the vector database</CardDescription>
          </CardHeader>
          <CardContent>
            {status ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Indexed Chunks</p>
                  <p className="text-2xl font-bold">{status.indexed_chunks.toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Indexed Documents</p>
                  <p className="text-2xl font-bold">
                    {typeof status.indexed_documents === 'number'
                      ? status.indexed_documents.toLocaleString()
                      : status.indexed_documents || 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Embedding Model</p>
                  <p className="text-sm font-mono">{status.embedding_model}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Vector Store Size</p>
                  <p className="text-sm font-mono">
                    {status.vector_store_size_mb
                      ? `${status.vector_store_size_mb.toFixed(2)} MB`
                      : 'N/A'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                {isLoadingStatus ? "Loading status..." : "Status unavailable"}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Section 3: Indexing Controls */}
        <Card>
          <CardHeader>
            <CardTitle>Indexing Controls</CardTitle>
            <CardDescription>
              Trigger a full re-index of all configured corpus paths
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={handleRunIndexing}
              disabled={isIndexing || !config || config.corpus_paths.length === 0}
              className="w-full"
              size="lg"
            >
              {isIndexing ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Indexing in progress... this may take several minutes
                </>
              ) : (
                <>
                  <Play className="mr-2 h-5 w-5" />
                  Run Indexing Now
                </>
              )}
            </Button>

            {indexResult && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold mb-2">Indexing Result</h3>
                <pre className="bg-muted p-4 rounded-lg text-xs overflow-auto">
                  {JSON.stringify(indexResult, null, 2)}
                </pre>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
