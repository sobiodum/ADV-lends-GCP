/**
 * RAGIndexingPage - Corpus indexing control panel
 */
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, RefreshCw, Play, Loader2, FolderOpen, AlertTriangle } from "lucide-react";
import { fetchRAGStatus, fetchRAGConfig, triggerIndexing, fetchEmbeddingModels, fetchIndexStatus, resetRAGIndex, setEmbeddingModelIndexed } from "@/lib/api";
import type { RAGStatusResponse, RAGConfig, IndexResponse, EmbeddingModel, IndexStatus, ResetIndexResponse, SetEmbeddingModelResponse } from "@/lib/api";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

export default function RAGIndexingPage() {
  const [status, setStatus] = useState<RAGStatusResponse | null>(null);
  const [config, setConfig] = useState<RAGConfig | null>(null);
  const [embeddingModels, setEmbeddingModels] = useState<EmbeddingModel[]>([]);
  const [selectedEmbeddingModel, setSelectedEmbeddingModel] = useState<string>("");
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isIndexing, setIsIndexing] = useState(false);
  const [indexResult, setIndexResult] = useState<IndexResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [indexStatus, setIndexStatus] = useState<IndexStatus | null>(null);
  const [isResetting, setIsResetting] = useState(false);
  const [isSettingMetadata, setIsSettingMetadata] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Load status, config, and embedding models on mount
  useEffect(() => {
    const initializePage = async () => {
      await loadEmbeddingModels();
      await loadStatusAndConfig();
      await loadInitialIndexStatus();
    };
    initializePage();
  }, []);

  // Load initial index status
  const loadInitialIndexStatus = async () => {
    try {
      const indexStatusData = await fetchIndexStatus();
      setIndexStatus(indexStatusData);
      setIsIndexing(indexStatusData.in_progress);
    } catch (err) {
      console.error('Failed to load index status', err);
    }
  };

  // Poll index status while indexing is in progress
  useEffect(() => {
    if (!isIndexing) return;

    const interval = setInterval(async () => {
      try {
        const indexStatusData = await fetchIndexStatus();
        setIndexStatus(indexStatusData);

        if (!indexStatusData.in_progress) {
          setIsIndexing(false);
          clearInterval(interval);
          // Refresh main RAG status/config after indexing completes
          await loadStatusAndConfig();
        }
      } catch (err) {
        console.error('Failed to poll index status', err);
      }
    }, 3000); // Poll every 3 seconds

    return () => clearInterval(interval);
  }, [isIndexing]);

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
      
      // Initialize selected embedding model if not already set
      // Prefer the configured model, but ensure it exists in the available models list
      if (!selectedEmbeddingModel && statusData.embedding_model_configured) {
        const configuredId = statusData.embedding_model_configured;
        const matchingModel = embeddingModels.find(m => m.id === configuredId);
        if (matchingModel) {
          setSelectedEmbeddingModel(configuredId);
        } else if (embeddingModels.length > 0) {
          // Fallback to first available model if configured model not in list
          setSelectedEmbeddingModel(embeddingModels[0].id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load status");
    } finally {
      setIsLoadingStatus(false);
    }
  };

  const loadEmbeddingModels = async () => {
    try {
      const models = await fetchEmbeddingModels();
      setEmbeddingModels(models);
    } catch (err) {
      console.error("Failed to load embedding models:", err);
    }
  };

  const handleRefreshStatus = async () => {
    await loadStatusAndConfig();
  };

  const handleRunIndexing = async () => {
    if (!selectedEmbeddingModel) {
      setError("Please select an embedding model before indexing");
      return;
    }

    setError(null);
    setIndexResult(null);

    try {
      // Trigger indexing with selected embedding model
      // paths: null means backend will use RESEARCH_CORPUS_PATHS from .env
      // Note: This is async but we don't await it - we let polling handle progress
      triggerIndexing({
        paths: null,
        embedding_model: selectedEmbeddingModel,
      }).then(result => {
        setIndexResult(result);
      }).catch(err => {
        setError(err instanceof Error ? err.message : "Indexing failed");
        setIsIndexing(false);
      });

      // Immediately set indexing flag and fetch initial status
      setIsIndexing(true);
      const initialStatus = await fetchIndexStatus();
      setIndexStatus(initialStatus);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start indexing");
      setIsIndexing(false);
    }
  };

  const handleResetIndex = async () => {
    if (!confirm(
      'WARNING: This will permanently delete all indexed documents and embeddings.\n\n' +
      'You will need to re-index your corpus after this operation.\n\n' +
      'Continue?'
    )) {
      return;
    }

    setIsResetting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await resetRAGIndex();
      setSuccessMessage(
        `Index reset successfully! ${result.message}\n` +
        `Indexed chunks: ${result.indexed_chunks}, Documents: ${result.indexed_documents}`
      );
      
      // Refresh status to show empty index
      await loadStatusAndConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset index');
    } finally {
      setIsResetting(false);
    }
  };

  const handleSetEmbeddingMetadata = async () => {
    if (!selectedEmbeddingModel) {
      setError('Please select an embedding model first');
      return;
    }

    if (!confirm(
      `Set the indexed embedding model metadata to:\n\n${selectedEmbeddingModel}\n\n` +
      'This should only be used if you recently completed indexing with this model\n' +
      'but the metadata was not saved correctly.\n\n' +
      'Continue?'
    )) {
      return;
    }

    setIsSettingMetadata(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const result = await setEmbeddingModelIndexed(selectedEmbeddingModel);
      setSuccessMessage(
        `Embedding model metadata updated successfully!\n` +
        `Indexed model set to: ${result.embedding_model_indexed}`
      );
      
      // Refresh status to show updated metadata
      await loadStatusAndConfig();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set embedding metadata');
    } finally {
      setIsSettingMetadata(false);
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

        {/* Embedding Mismatch Warning */}
        {status && status.embedding_mismatch && (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Embedding Model Mismatch Detected</AlertTitle>
            <AlertDescription>
              <p className="mb-2">{status.embedding_mismatch_warning}</p>
              <p className="text-sm">
                Index built with: <code className="bg-destructive/20 px-1 rounded">{status.embedding_model_indexed}</code>
              </p>
              <p className="text-sm">
                Configured model: <code className="bg-destructive/20 px-1 rounded">{status.embedding_model_configured}</code>
              </p>
              <p className="text-sm mt-2 font-semibold">
                Re-indexing is required to use the new embedding model.
              </p>
            </AlertDescription>
          </Alert>
        )}

        {/* Indexing Progress Card */}
        {indexStatus?.in_progress && (
          <Card className="mb-6 border-blue-200 dark:border-blue-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
                Indexing in Progress
              </CardTitle>
              <CardDescription>
                Processing documents and building vector index
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Phase Badge */}
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Phase:</span>
                <Badge variant="secondary" className="capitalize">
                  {indexStatus.phase ?? '—'}
                </Badge>
              </div>

              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Progress</span>
                  <span className="text-muted-foreground">
                    {indexStatus.progress_percent.toFixed(1)}%
                  </span>
                </div>
                <Progress value={indexStatus.progress_percent} className="h-2" />
              </div>

              {/* Current Document */}
              <div className="text-sm">
                <span className="text-muted-foreground">Current document:</span>
                <div className="mt-1">
                  <code className="bg-muted px-2 py-1 rounded text-xs break-all">
                    {indexStatus.current_document || '—'}
                  </code>
                </div>
              </div>

              {/* Document Count */}
              <div className="text-sm text-muted-foreground">
                {indexStatus.processed_documents} / {indexStatus.total_documents} documents processed
              </div>

              {/* Embedding Batch Details (only show during embedding phase) */}
              {indexStatus.phase === "embedding" && indexStatus.embedding_batches_total != null && (
                <div className="mt-4 pt-4 border-t space-y-2">
                  <div className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    Embedding Progress
                  </div>
                  <div className="text-sm text-muted-foreground space-y-1">
                    <div>
                      Embedding batches:{" "}
                      <span className="font-mono">
                        {indexStatus.embedding_batches_completed ?? 0} / {indexStatus.embedding_batches_total}
                      </span>
                    </div>
                    {indexStatus.embedding_last_batch_duration_seconds != null && (
                      <div>
                        Last batch duration:{" "}
                        <span className="font-mono">
                          {indexStatus.embedding_last_batch_duration_seconds.toFixed(2)}s
                        </span>
                      </div>
                    )}
                    {indexStatus.embedding_total_duration_seconds != null && (
                      <div>
                        Embedding time so far:{" "}
                        <span className="font-mono">
                          {indexStatus.embedding_total_duration_seconds.toFixed(1)}s
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Section 1: Indexing Configuration */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5" />
              Indexing Configuration
            </CardTitle>
            <CardDescription>
              Configure corpus paths and embedding model for document indexing
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Embedding Model Selector */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Embedding Model</label>
              <Select
                value={selectedEmbeddingModel}
                onValueChange={setSelectedEmbeddingModel}
                disabled={isIndexing}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select embedding model" />
                </SelectTrigger>
                <SelectContent>
                  {embeddingModels.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      {model.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {status && (() => {
                const hasKnownIndexedModel = 
                  status.embedding_model_indexed && 
                  status.embedding_model_indexed !== 'unknown';
                
                return (
                  <div className="text-xs space-y-1 text-muted-foreground">
                    <p>
                      Configured: <code className="bg-muted px-1 rounded">{status.embedding_model_configured}</code>
                    </p>
                    <p>
                      Current index built with: <code className="bg-muted px-1 rounded">{status.embedding_model_indexed}</code>
                    </p>
                    {!hasKnownIndexedModel ? (
                      <p className="text-xs text-muted-foreground">
                        Embedding model for the current index is unknown (no metadata stored yet).
                      </p>
                    ) : status.embedding_mismatch ? (
                      <p className="text-orange-600 dark:text-orange-400">⚠ Models mismatch - re-indexing recommended</p>
                    ) : (
                      <p className="text-green-600 dark:text-green-400">✓ Models match</p>
                    )}
                  </div>
                );
              })()}
              <p className="text-xs text-muted-foreground">
                Note: Changing the embedding model here affects new indexing runs.
                To apply a change, select a model and click "Run Indexing Now" below.
                The EMBEDDING_MODEL in backend/.env is only used as the default if no model is specified.
              </p>
            </div>

            {/* Corpus Paths */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Configured Corpus Paths</label>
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
            </div>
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
                  <p className="text-sm text-muted-foreground">Indexed With Model</p>
                  <p className="text-xs font-mono break-all">{status.embedding_model_indexed}</p>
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
            
            {/* Last Run Stats */}
            {!indexStatus?.in_progress && indexStatus?.last_run_completed_at && (
              <div className="mt-4 pt-4 border-t text-sm text-muted-foreground">
                <p>
                  <span className="font-medium">Last indexing run:</span>{' '}
                  {new Date(indexStatus.last_run_completed_at).toLocaleString()}
                  {indexStatus.last_run_duration_seconds != null && (
                    <span className="ml-2">
                      ({indexStatus.last_run_duration_seconds.toFixed(1)}s)
                    </span>
                  )}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 3: Admin Tools */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Admin Tools</CardTitle>
            <CardDescription>
              Advanced operations for embedding model migration and metadata repair
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Success Message Banner */}
            {successMessage && (
              <Alert className="border-green-200 bg-green-50 dark:bg-green-950 dark:border-green-800">
                <AlertDescription className="whitespace-pre-line">
                  {successMessage}
                </AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Reset Index Button */}
              <div className="space-y-2">
                <Button
                  onClick={handleResetIndex}
                  disabled={isResetting || isIndexing}
                  variant="destructive"
                  className="w-full"
                >
                  {isResetting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Resetting...
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="mr-2 h-4 w-4" />
                      Reset Index
                    </>
                  )}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Wipe the entire vector store. Use when switching embedding models
                  (e.g., from MiniLM to BGE Large). Requires re-indexing afterwards.
                </p>
              </div>

              {/* Set Embedding Metadata Button */}
              <div className="space-y-2">
                <Button
                  onClick={handleSetEmbeddingMetadata}
                  disabled={isSettingMetadata || isIndexing || !selectedEmbeddingModel}
                  variant="outline"
                  className="w-full"
                >
                  {isSettingMetadata ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Setting...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4" />
                      Fix Embedding Metadata
                    </>
                  )}
                </Button>
                <p className="text-xs text-muted-foreground">
                  Manually set the embedding model metadata if it wasn't saved correctly
                  after indexing. Does not modify vectors.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Indexing Controls */}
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
              disabled={isIndexing || !config || config.corpus_paths.length === 0 || !selectedEmbeddingModel}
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
