/**
 * TradeIdeasPanel - Extract trade ideas from recent research
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Lightbulb, AlertCircle, Calendar, TrendingUp, FileText } from "lucide-react";
import { fetchAvailableTopics, fetchTradeIdeas } from "@/lib/api";
import type { TradeIdea } from "@/lib/api";

export function TradeIdeasPanel() {
  const [daysBack, setDaysBack] = useState(30);
  const [topK, setTopK] = useState(20);
  const [llmSource, setLlmSource] = useState("local");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tradeIdeas, setTradeIdeas] = useState<TradeIdea[] | null>(null);
  const [totalChunks, setTotalChunks] = useState(0);
  const [dateRange, setDateRange] = useState("");
  
  // Topics filter
  const [availableTopics, setAvailableTopics] = useState<string[]>([]);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);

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

  const handleTopicToggle = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic)
        ? prev.filter((t) => t !== topic)
        : [...prev, topic]
    );
  };

  const handleGenerateIdeas = async () => {
    setIsLoading(true);
    setError(null);
    setTradeIdeas(null);

    try {
      const response = await fetchTradeIdeas({
        topics: selectedTopics,
        daysBack,
        topK,
        llmSource,
      });
      
      setTradeIdeas(response.trade_ideas);
      setTotalChunks(response.total_chunks_analyzed);
      setDateRange(response.date_range);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      console.error('Trade ideas extraction error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Pane: Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Generate Trade Ideas</CardTitle>
          <CardDescription>
            Extract actionable investment recommendations from recent research
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Days Back Slider */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="daysBack" className="text-sm font-semibold">
                Time Period
              </Label>
              <span className="text-sm font-mono font-semibold text-primary">
                Last {daysBack} days
              </span>
            </div>
            <Slider
              id="daysBack"
              value={[daysBack]}
              onValueChange={(v) => setDaysBack(v[0])}
              min={7}
              max={180}
              step={1}
              disabled={isLoading}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              Filter documents from the last N days
            </p>
          </div>

          {/* Top K Slider */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label htmlFor="topK" className="text-sm font-semibold">
                Chunks to Analyze
              </Label>
              <span className="text-sm font-mono font-semibold text-primary">
                {topK}
              </span>
            </div>
            <Slider
              id="topK"
              value={[topK]}
              onValueChange={(v) => setTopK(v[0])}
              min={5}
              max={50}
              step={5}
              disabled={isLoading}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              Number of research chunks to process
            </p>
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
                      disabled={isLoading}
                    >
                      Clear ({selectedTopics.length})
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {topicsLoading ? 'Loading topics...' : 'Select topics to focus the analysis'}
                </p>
              </div>
              
              <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
                {availableTopics.map((topic) => (
                  <div key={topic} className="flex items-center space-x-2">
                    <Checkbox
                      id={`topic-${topic}`}
                      checked={selectedTopics.includes(topic)}
                      onCheckedChange={() => handleTopicToggle(topic)}
                      disabled={isLoading || topicsLoading}
                    />
                    <Label
                      htmlFor={`topic-${topic}`}
                      className="text-sm cursor-pointer font-normal"
                    >
                      {topic}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LLM Source */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">LLM Source</Label>
            <RadioGroup
              value={llmSource}
              onValueChange={setLlmSource}
              disabled={isLoading}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="local" id="ideas-local" />
                <Label htmlFor="ideas-local" className="cursor-pointer font-normal">
                  Local (Ollama)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="openai" id="ideas-openai" />
                <Label htmlFor="ideas-openai" className="cursor-pointer font-normal">
                  OpenAI
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="claude" id="ideas-claude" />
                <Label htmlFor="ideas-claude" className="cursor-pointer font-normal">
                  Claude
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerateIdeas}
            disabled={isLoading}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Extracting Trade Ideas...
              </>
            ) : (
              <>
                <Lightbulb className="mr-2 h-4 w-4" />
                Generate Trade Ideas
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Right Pane: Results */}
      <div className="space-y-6">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {tradeIdeas !== null && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Trade Ideas
              </CardTitle>
              <CardDescription>
                {tradeIdeas.length > 0 ? (
                  <>
                    Found {tradeIdeas.length} trade idea{tradeIdeas.length !== 1 ? 's' : ''} from {totalChunks} chunk{totalChunks !== 1 ? 's' : ''} ({dateRange})
                  </>
                ) : (
                  'No trade ideas found'
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {tradeIdeas.length === 0 ? (
                <Alert>
                  <AlertDescription>
                    No trade ideas found for this configuration. Try adjusting the time period, topics filter, or increasing the number of chunks to analyze.
                  </AlertDescription>
                </Alert>
              ) : (
                <div className="space-y-4">
                  {tradeIdeas.map((idea, idx) => (
                    <Card key={idx} className="border-l-4 border-l-blue-500">
                      <CardContent className="pt-6">
                        <div className="space-y-3">
                          {/* Header with label and direction */}
                          <div className="flex items-start justify-between gap-4">
                            <h3 className="font-semibold text-lg flex-1">
                              {idea.label}
                            </h3>
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                                idea.direction.toLowerCase().includes('long') || 
                                idea.direction.toLowerCase().includes('overweight')
                                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                                  : idea.direction.toLowerCase().includes('short') || 
                                    idea.direction.toLowerCase().includes('underweight')
                                  ? 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
                              }`}
                            >
                              {idea.direction}
                            </span>
                          </div>

                          {/* Rationale */}
                          <p className="text-sm text-foreground leading-relaxed">
                            {idea.rationale}
                          </p>

                          {/* Metadata footer */}
                          <div className="flex items-center gap-4 pt-3 border-t text-xs text-muted-foreground">
                            <div className="flex items-center gap-1">
                              <FileText className="h-3 w-3" />
                              <span title={idea.source} className="truncate max-w-[200px]">
                                {idea.source}
                              </span>
                            </div>
                            {idea.date && (
                              <div className="flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                <span>
                                  {new Date(idea.date).toLocaleDateString()}
                                </span>
                              </div>
                            )}
                            {idea.score !== null && idea.score !== undefined && (
                              <div className="ml-auto">
                                <span className="font-mono font-semibold text-primary">
                                  Score: {idea.score.toFixed(2)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!isLoading && tradeIdeas === null && (
          <Card>
            <CardContent className="pt-6">
              <Alert>
                <Lightbulb className="h-4 w-4" />
                <AlertDescription>
                  Configure your filters on the left and click "Generate Trade Ideas" to extract investment recommendations from your research corpus.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
