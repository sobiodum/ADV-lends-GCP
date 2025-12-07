/**
 * QueryDetailDrawer - Full query log details in a drawer/sheet
 * 
 * Features:
 * - Complete query and answer display
 * - Collapsible sections (prompt, context, sources, metadata)
 * - Performance metrics visualization
 * - Error display for failed queries
 * - Copy functionality for query/answer
 */
import { useEffect, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Separator } from "@/components/ui/separator";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Loader2,
} from "lucide-react";
import { fetchQueryLogDetail, type QueryLogEntry } from "@/lib/api";

interface QueryDetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  timestamp: string | null;
}

export function QueryDetailDrawer({ isOpen, onClose, timestamp }: QueryDetailDrawerProps) {
  const [log, setLog] = useState<QueryLogEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Collapsible section states
  const [promptOpen, setPromptOpen] = useState(true);
  const [contextOpen, setContextOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);

  useEffect(() => {
    if (isOpen && timestamp) {
      loadLogDetail();
    }
  }, [isOpen, timestamp]);

  const loadLogDetail = async () => {
    if (!timestamp) return;

    try {
      setLoading(true);
      setError(null);
      const detail = await fetchQueryLogDetail(timestamp);
      setLog(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load query details");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const formatTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <Sheet open={isOpen} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && (
          <div className="space-y-4">
            <SheetHeader>
              <SheetTitle>Error Loading Query</SheetTitle>
            </SheetHeader>
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="w-4 h-4" />
              <span>{error}</span>
            </div>
            <Button onClick={loadLogDetail} variant="outline">
              Retry
            </Button>
          </div>
        )}

        {log && !loading && !error && (
          <div className="space-y-6">
            {/* Header */}
            <SheetHeader>
              <div className="flex items-center gap-2">
                <SheetTitle>Query Details</SheetTitle>
                {log.status === "success" ? (
                  <Badge variant="default" className="gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Success
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <AlertCircle className="w-3 h-3" />
                    Error
                  </Badge>
                )}
              </div>
              <SheetDescription className="text-xs">
                {formatTimestamp(log.timestamp)}
              </SheetDescription>
            </SheetHeader>

            {/* Query */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold">Query</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCopy(log.query, 'query')}
                  >
                    {copiedField === 'query' ? (
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-wrap">{log.query}</p>
                {log.tags && (
                  <div className="mt-2">
                    <Badge variant="outline">{log.tags}</Badge>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Answer or Error */}
            {log.status === "error" && log.error_message ? (
              <Card className="border-destructive">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-semibold text-destructive flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" />
                    Error Details
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-destructive">{log.error_message}</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold">Answer</CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy(log.answer_preview, 'answer')}
                    >
                      {copiedField === 'answer' ? (
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm whitespace-pre-wrap">{log.answer_preview}</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Length: {log.answer_length.toLocaleString()} characters
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Performance Metrics */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Retrieval</p>
                    <p className="font-semibold">{formatTime(log.retrieval_time_ms)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Generation</p>
                    <p className="font-semibold">{formatTime(log.generation_time_ms)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Total Time</p>
                    <p className="font-semibold">{formatTime(log.total_time_ms)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Tokens Used</p>
                    <p className="font-semibold">
                      {log.token_count ? log.token_count.toLocaleString() : 'N/A'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Model Info */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold">Model Configuration</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">LLM Model:</span>
                  <span className="font-medium">{log.model}</span>
                </div>
                {log.llm_source && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">LLM Source:</span>
                    <Badge variant="outline">{log.llm_source}</Badge>
                  </div>
                )}
                {log.embedding_model && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Embedding Model:</span>
                    <span className="font-mono text-xs">{log.embedding_model}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Prompt Details */}
            {log.prompt_details && (
              <Collapsible open={promptOpen} onOpenChange={setPromptOpen}>
                <Card>
                  <CardHeader className="pb-3">
                    <CollapsibleTrigger className="flex items-center gap-2 hover:underline cursor-pointer w-full">
                      {promptOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      <CardTitle className="text-sm font-semibold">
                        Prompt Details
                      </CardTitle>
                    </CollapsibleTrigger>
                  </CardHeader>
                  <CollapsibleContent>
                    <CardContent className="space-y-3 text-sm">
                      <div>
                        <p className="text-muted-foreground mb-1">Enhanced Query:</p>
                        <p className="font-mono text-xs bg-muted p-2 rounded">
                          {log.prompt_details.enhanced_query}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-muted-foreground">Context Chunks:</p>
                          <p className="font-semibold">
                            {log.prompt_details.num_context_chunks}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Total Context:</p>
                          <p className="font-semibold">
                            {log.prompt_details.total_context_length.toLocaleString()} chars
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            )}

            {/* Context Chunks Preview */}
            {log.prompt_details?.context_chunks_preview && (
              <Collapsible open={contextOpen} onOpenChange={setContextOpen}>
                <Card>
                  <CardHeader className="pb-3">
                    <CollapsibleTrigger className="flex items-center gap-2 hover:underline cursor-pointer w-full">
                      {contextOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      <CardTitle className="text-sm font-semibold">
                        Context Chunks ({log.prompt_details.context_chunks_preview.length})
                      </CardTitle>
                    </CollapsibleTrigger>
                  </CardHeader>
                  <CollapsibleContent>
                    <CardContent className="space-y-3">
                      {log.prompt_details.context_chunks_preview.map((chunk, idx) => (
                        <div
                          key={idx}
                          className="border rounded-lg p-3 bg-muted/30 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                              <span className="text-xs font-medium truncate" title={chunk.filename}>
                                {chunk.filename}
                              </span>
                            </div>
                            <span className="text-xs text-muted-foreground whitespace-nowrap">
                              Chunk {chunk.chunk_index}
                            </span>
                          </div>
                          <p className="text-xs font-mono bg-background p-2 rounded border">
                            {chunk.text_preview}
                          </p>
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>{chunk.full_text_length.toLocaleString()} chars total</span>
                            {chunk.topics.length > 0 && (
                              <div className="flex gap-1 flex-wrap">
                                {chunk.topics.map((topic, i) => (
                                  <Badge key={i} variant="outline" className="text-xs">
                                    {topic}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            )}

            {/* Retrieved Sources */}
            {log.top_scores && log.top_scores.length > 0 && (
              <Collapsible open={sourcesOpen} onOpenChange={setSourcesOpen}>
                <Card>
                  <CardHeader className="pb-3">
                    <CollapsibleTrigger className="flex items-center gap-2 hover:underline cursor-pointer w-full">
                      {sourcesOpen ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      <CardTitle className="text-sm font-semibold">
                        Top Sources ({log.top_scores.length})
                      </CardTitle>
                    </CollapsibleTrigger>
                  </CardHeader>
                  <CollapsibleContent>
                    <CardContent className="space-y-2">
                      {log.top_scores.map((source, idx) => (
                        <div
                          key={idx}
                          className="border rounded p-3 space-y-2 text-sm"
                        >
                          <p className="font-medium truncate" title={source.filename}>
                            {source.filename}
                          </p>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-muted-foreground">Relevance</p>
                              <p className="font-semibold">{source.relevance_score.toFixed(3)}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Recency</p>
                              <p className="font-semibold">{source.recency_score.toFixed(3)}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Combined</p>
                              <p className="font-semibold">{source.combined_score.toFixed(3)}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </CollapsibleContent>
                </Card>
              </Collapsible>
            )}

            {/* Query Metadata */}
            <Collapsible open={metadataOpen} onOpenChange={setMetadataOpen}>
              <Card>
                <CardHeader className="pb-3">
                  <CollapsibleTrigger className="flex items-center gap-2 hover:underline cursor-pointer w-full">
                    {metadataOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                    <CardTitle className="text-sm font-semibold">
                      Query Metadata
                    </CardTitle>
                  </CollapsibleTrigger>
                </CardHeader>
                <CollapsibleContent>
                  <CardContent className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Chunks Retrieved:</span>
                      <span className="font-medium">{log.num_chunks_retrieved}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Relevance Weight:</span>
                      <span className="font-medium">{log.relevance_weight}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Recency Weight:</span>
                      <span className="font-medium">{log.recency_weight}</span>
                    </div>
                    {log.topics_filter && log.topics_filter.length > 0 && (
                      <div>
                        <p className="text-muted-foreground mb-1">Topics Filter:</p>
                        <div className="flex gap-1 flex-wrap">
                          {log.topics_filter.map((topic, i) => (
                            <Badge key={i} variant="outline">
                              {topic}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                    <Separator className="my-2" />
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Timestamp:</span>
                      <span className="font-mono text-xs">{log.timestamp}</span>
                    </div>
                  </CardContent>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
