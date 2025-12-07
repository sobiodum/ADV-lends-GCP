/**
 * RAGQueryPanel - Main RAG query interface
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Search, AlertCircle, ChevronDown, ChevronRight, Mail, Check } from "lucide-react";
import { RAGSourceList } from "./RAGSourceList";
import { ContextViewer } from "./ContextViewer";
import { MarkdownAnswer } from "./MarkdownAnswer";
import { fetchAvailableTopics, fetchModels } from "@/lib/api";
import type { RAGSource, RAGContextChunk, ModelInfo } from "@/lib/api";

interface RAGQueryPanelProps {
  onQuerySubmit: (
    query: string,
    model: string,
    relevanceWeight: number,
    recencyWeight: number,
    topicsFilter: string[],
    llmSource: string
  ) => void;
  isLoading: boolean;
  answer: string | null;
  sources: RAGSource[] | null;
  contextChunks: RAGContextChunk[] | null;
  error: string | null;
  avgRelevanceScore?: number;
  avgRecencyScore?: number;
  topicsCovered?: string[];
}

export function RAGQueryPanel({
  onQuerySubmit,
  isLoading,
  answer,
  sources,
  contextChunks,
  error,
  avgRelevanceScore,
  avgRecencyScore,
  topicsCovered,
}: RAGQueryPanelProps) {
  const [query, setQuery] = useState("");
  const [selectedModel, setSelectedModel] = useState("llama3.1:8b");
  const [llmSource, setLlmSource] = useState("local");
  const [relevanceWeight, setRelevanceWeight] = useState(0.7);
  const [recencyWeight, setRecencyWeight] = useState(0.3);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [availableTopics, setAvailableTopics] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [emailCopied, setEmailCopied] = useState(false);

  // Fetch available topics on mount
  useEffect(() => {
    const loadTopics = async () => {
      setTopicsLoading(true);
      try {
        const topics = await fetchAvailableTopics();
        setAvailableTopics(topics);
      } catch (err) {
        console.error('Failed to load topics:', err);
      } finally {
        setTopicsLoading(false);
      }
    };
    loadTopics();
  }, []);

  // Fetch available models on mount
  useEffect(() => {
    const loadModels = async () => {
      setModelsLoading(true);
      try {
        const response = await fetchModels();
        setAvailableModels(response.models);
        
        // Set default model based on source
        if (response.models.length > 0) {
          const localModels = response.models.filter(m => m.source === 'local');
          
          if (llmSource === 'local' && localModels.length > 0) {
            // Prefer finance-tuned models for local
            const financeQ4 = localModels.find(m => m.id === 'llama3-8b-finance-rag-q4');
            const financeQ6 = localModels.find(m => m.id === 'llama3-8b-finance-rag-q6');
            const llama8b = localModels.find(m => m.id === 'llama3.1:8b');
            
            const defaultLocal = financeQ4 || financeQ6 || llama8b || localModels[0];
            setSelectedModel(defaultLocal.id);
          } else {
            // For cloud, use first available
            setSelectedModel(response.models[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load models:', err);
      } finally {
        setModelsLoading(false);
      }
    };
    loadModels();
  }, []);

  // Update selected model when LLM source changes
  useEffect(() => {
    if (availableModels.length === 0) return;
    
    // Find available models for the selected source
    const filteredModels = availableModels.filter(model => {
      if (llmSource === 'local') return model.source === 'local';
      if (llmSource === 'openai') return model.id.startsWith('gpt-');
      if (llmSource === 'claude') return model.id.startsWith('claude-');
      return false;
    });
    
    // If current model is not compatible with new source, switch to appropriate default
    if (filteredModels.length > 0 && !filteredModels.find(m => m.id === selectedModel)) {
      if (llmSource === 'local') {
        // Prefer finance-tuned models for local
        const financeQ4 = filteredModels.find(m => m.id === 'llama3-8b-finance-rag-q4');
        const financeQ6 = filteredModels.find(m => m.id === 'llama3-8b-finance-rag-q6');
        const llama8b = filteredModels.find(m => m.id === 'llama3.1:8b');
        const defaultModel = financeQ4 || financeQ6 || llama8b || filteredModels[0];
        setSelectedModel(defaultModel.id);
      } else {
        // For cloud models, use first available
        setSelectedModel(filteredModels[0].id);
      }
    }
  }, [llmSource, availableModels]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim() && !isLoading) {
      onQuerySubmit(query, selectedModel, relevanceWeight, recencyWeight, selectedTopics, llmSource);
    }
  };

  const handleTopicToggle = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic)
        ? prev.filter((t) => t !== topic)
        : [...prev, topic]
    );
  };

  const handleRelevanceChange = (value: number[]) => {
    const newRelevance = value[0];
    setRelevanceWeight(newRelevance);
    setRecencyWeight(1.0 - newRelevance);
  };

  const handleRecencyChange = (value: number[]) => {
    const newRecency = value[0];
    setRecencyWeight(newRecency);
    setRelevanceWeight(1.0 - newRecency);
  };

  /**
   * Format RAG answer as client-ready email draft
   */
  const formatAsEmail = (
    answerText: string,
    sourcesData: RAGSource[],
    queryText: string
  ): string => {
    const subject = `Subject: Investment Insight - ${queryText || "Query"}`;
    const greeting = "Dear [Client],";
    
    // Build research citations list
    const researchLines: string[] = [];
    if (sourcesData && sourcesData.length > 0) {
      researchLines.push("This analysis is based on the following research:");
      sourcesData.forEach((source) => {
        // Priority: citation > filename > fallback
        const label = source.citation || source.filename || "Unknown source";
        researchLines.push(`- ${label}`);
      });
    }
    
    // Standard closing
    const closing = [
      "",
      "Please let me know if you have any questions.",
      "",
      "Best regards,",
      "[Your Name]"
    ];
    
    // Assemble all parts
    const parts = [
      subject,
      "",
      greeting,
      "",
      answerText || "",
      ""
    ];
    
    if (researchLines.length > 0) {
      parts.push(...researchLines, "");
    }
    
    parts.push(...closing);
    
    return parts.join("\n");
  };

  /**
   * Copy answer as formatted email to clipboard
   */
  const handleCopyAsEmail = async () => {
    if (!answer || !sources) return;
    
    try {
      const emailText = formatAsEmail(answer, sources, query);
      await navigator.clipboard.writeText(emailText);
      setEmailCopied(true);
      setTimeout(() => setEmailCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy email draft:', err);
      // Optionally show error state
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Pane: Query Input */}
      <Card>
        <CardHeader>
          <CardTitle>Query Research Corpus</CardTitle>
          <CardDescription>
            Ask questions about your indexed research documents
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="query">Your Question</Label>
              <Textarea
                id="query"
                placeholder="e.g., What are the key risks to the dollar outlook?"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                rows={6}
                disabled={isLoading}
                className="resize-none"
              />
            </div>

            <div className="space-y-2">
              <Label>LLM Source</Label>
              <RadioGroup
                value={llmSource}
                onValueChange={setLlmSource}
                disabled={isLoading}
                className="flex gap-4"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="local" id="local" />
                  <Label htmlFor="local" className="cursor-pointer font-normal">
                    Local (Ollama)
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="openai" id="openai" />
                  <Label htmlFor="openai" className="cursor-pointer font-normal">
                    OpenAI
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="claude" id="claude" />
                  <Label htmlFor="claude" className="cursor-pointer font-normal">
                    Claude
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-2">
              <Label htmlFor="model">Model</Label>
              <Select
                value={selectedModel}
                onValueChange={setSelectedModel}
                disabled={isLoading || modelsLoading}
              >
                <SelectTrigger id="model">
                  <SelectValue placeholder={modelsLoading ? "Loading models..." : "Select a model"} />
                </SelectTrigger>
                <SelectContent>
                  {availableModels
                    .filter(model => {
                      // Filter models based on selected LLM source
                      if (llmSource === 'local') return model.source === 'local';
                      if (llmSource === 'openai') return model.id.startsWith('gpt-');
                      if (llmSource === 'claude') return model.id.startsWith('claude-');
                      return false;
                    })
                    .map(model => (
                      <SelectItem key={model.id} value={model.id}>
                        <div className="flex items-center gap-2">
                          <span>{model.name}</span>
                          {model.recommended && (
                            <Badge variant="secondary" className="text-xs">
                              {model.recommended === 'finance' && 'Finance'}
                              {model.recommended === 'speed' && 'Fast'}
                              {model.recommended === 'quality' && 'High Quality'}
                              {model.recommended === 'general' && 'General'}
                            </Badge>
                          )}
                          {model.size && <span className="text-muted-foreground text-xs">({model.size})</span>}
                        </div>
                      </SelectItem>
                    ))}
                  {availableModels.filter(model => {
                    if (llmSource === 'local') return model.source === 'local';
                    if (llmSource === 'openai') return model.id.startsWith('gpt-');
                    if (llmSource === 'claude') return model.id.startsWith('claude-');
                    return false;
                  }).length === 0 && (
                    <SelectItem value="none" disabled>
                      No models available for {llmSource}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* Advanced Options */}
            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium hover:text-primary transition-colors">
                {advancedOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <span>Advanced Options</span>
              </CollapsibleTrigger>
              
              <CollapsibleContent className="mt-4 space-y-4 pt-2">
                <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">Relevance Weight</Label>
                      <span className="text-sm font-mono font-semibold text-primary">
                        {(relevanceWeight * 100).toFixed(0)}%
                      </span>
                    </div>
                    <Slider
                      value={[relevanceWeight]}
                      onValueChange={handleRelevanceChange}
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={isLoading}
                      className="cursor-pointer"
                    />
                    <p className="text-xs text-muted-foreground">
                      Weight for semantic similarity matching
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm">Recency Weight</Label>
                      <span className="text-sm font-mono font-semibold text-primary">
                        {(recencyWeight * 100).toFixed(0)}%
                      </span>
                    </div>
                    <Slider
                      value={[recencyWeight]}
                      onValueChange={handleRecencyChange}
                      min={0}
                      max={1}
                      step={0.05}
                      disabled={isLoading}
                      className="cursor-pointer"
                    />
                    <p className="text-xs text-muted-foreground">
                      Weight for document recency (newer = higher)
                    </p>
                  </div>

                  <div className="pt-2 border-t">
                    <p className="text-xs text-muted-foreground">
                      The two weights are linked and always sum to 100%.
                      Default: 70% relevance, 30% recency.
                    </p>
                  </div>
                </div>

                {/* Topics Filter */}
                {availableTopics.length > 0 && (
                  <div className="space-y-3 p-4 border rounded-lg bg-muted/30">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm font-semibold">Filter by Topics</Label>
                        {selectedTopics.length > 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedTopics([])}
                            className="h-6 text-xs"
                          >
                            Clear ({selectedTopics.length})
                          </Button>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Select topics to filter documents (empty = no filter)
                      </p>
                    </div>

                    <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                      {topicsLoading ? (
                        <div className="flex items-center justify-center py-4">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      ) : (
                        availableTopics.map((topic) => (
                          <div key={topic} className="flex items-center space-x-2">
                            <Checkbox
                              id={`topic-${topic}`}
                              checked={selectedTopics.includes(topic)}
                              onCheckedChange={() => handleTopicToggle(topic)}
                              disabled={isLoading}
                            />
                            <label
                              htmlFor={`topic-${topic}`}
                              className="text-sm cursor-pointer hover:text-primary transition-colors"
                            >
                              {topic}
                            </label>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>

            <Button
              type="submit"
              className="w-full"
              disabled={isLoading || !query.trim()}
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Search & Generate Answer
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Right Pane: Results */}
      <div className="space-y-6">
        {/* Error State */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Loading State */}
        {isLoading && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Answer Display */}
        {answer && !isLoading && (
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <CardTitle>Answer</CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCopyAsEmail}
                  disabled={!answer || !sources}
                  className="flex-shrink-0"
                >
                  {emailCopied ? (
                    <>
                      <Check className="w-4 h-4 mr-2" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Mail className="w-4 h-4 mr-2" />
                      Copy as Email
                    </>
                  )}
                </Button>
              </div>
              {/* Metadata badges */}
              {(avgRelevanceScore !== undefined || avgRecencyScore !== undefined || (topicsCovered && topicsCovered.length > 0)) && (
                <CardDescription className="mt-2">
                  <div className="flex items-center gap-3 flex-wrap text-xs">
                    {avgRelevanceScore !== undefined && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800">
                        <span className="text-muted-foreground">Avg Relevance:</span>
                        <span className="font-mono font-semibold text-green-700 dark:text-green-400">
                          {avgRelevanceScore.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {avgRecencyScore !== undefined && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                        <span className="text-muted-foreground">Avg Recency:</span>
                        <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                          {avgRecencyScore.toFixed(2)}
                        </span>
                      </div>
                    )}
                    {topicsCovered && topicsCovered.length > 0 && (
                      <div className="flex items-center gap-2 px-2 py-1 rounded bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800">
                        <span className="text-muted-foreground">Topics:</span>
                        <span className="font-medium text-purple-700 dark:text-purple-400">
                          {topicsCovered.join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                </CardDescription>
              )}
            </CardHeader>
            <CardContent>
              <MarkdownAnswer content={answer} />
              
              {/* Context Chunks Viewer */}
              {contextChunks && contextChunks.length > 0 && (
                <ContextViewer chunks={contextChunks} />
              )}
            </CardContent>
          </Card>
        )}

        {/* Sources Display */}
        {sources && sources.length > 0 && !isLoading && (
          <RAGSourceList sources={sources} />
        )}

        {/* Empty State */}
        {!answer && !isLoading && !error && (
          <Card>
            <CardContent className="pt-6">
              <div className="text-center py-8 text-muted-foreground">
                <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p className="text-sm">
                  Enter a question above to search your research corpus
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
