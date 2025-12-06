/**
 * RiskSummaryPanel - Generate risk summary for investment thesis
 */
import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, AlertTriangle, AlertCircle, ShieldAlert } from "lucide-react";
import { fetchRiskSummary } from "@/lib/api";
import { MarkdownAnswer } from "./MarkdownAnswer";

export function RiskSummaryPanel() {
  const [topic, setTopic] = useState("");
  const [investmentDescription, setInvestmentDescription] = useState("");
  const [llmSource, setLlmSource] = useState("local");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [riskSummary, setRiskSummary] = useState<string | null>(null);
  const [chunksAnalyzed, setChunksAnalyzed] = useState(0);

  const handleGenerateSummary = async () => {
    // Validation
    if (!topic.trim()) {
      setError("Please enter a topic");
      return;
    }
    if (!investmentDescription.trim()) {
      setError("Please enter an investment description");
      return;
    }

    setIsLoading(true);
    setError(null);
    setRiskSummary(null);

    try {
      const response = await fetchRiskSummary({
        topic: topic.trim(),
        investmentDescription: investmentDescription.trim(),
        llmSource,
      });
      
      setRiskSummary(response.risk_summary);
      setChunksAnalyzed(response.chunks_analyzed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      console.error('Risk summary generation error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Clear error when inputs change
  useEffect(() => {
    if (error && (topic || investmentDescription)) {
      setError(null);
    }
  }, [topic, investmentDescription, error]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left Pane: Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Generate Risk Summary</CardTitle>
          <CardDescription>
            Identify key risks for an investment thesis filtered by topic/sector
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Topic Input */}
          <div className="space-y-2">
            <Label htmlFor="topic" className="text-sm font-semibold">
              Topic / Sector
            </Label>
            <Input
              id="topic"
              type="text"
              placeholder="e.g., European Banks, US Tech, FX Markets"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={isLoading}
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              The sector or market segment to analyze for risks
            </p>
          </div>

          {/* Investment Description */}
          <div className="space-y-2">
            <Label htmlFor="investment" className="text-sm font-semibold">
              Investment Thesis
            </Label>
            <Textarea
              id="investment"
              placeholder="e.g., Long European bank equities, Short USD/JPY, Overweight Technology"
              value={investmentDescription}
              onChange={(e) => setInvestmentDescription(e.target.value)}
              disabled={isLoading}
              className="font-mono min-h-20 resize-y"
            />
            <p className="text-xs text-muted-foreground">
              Describe your investment position or thesis
            </p>
          </div>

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
                <RadioGroupItem value="local" id="risk-local" />
                <Label htmlFor="risk-local" className="cursor-pointer font-normal">
                  Local (Ollama)
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="openai" id="risk-openai" />
                <Label htmlFor="risk-openai" className="cursor-pointer font-normal">
                  OpenAI
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="claude" id="risk-claude" />
                <Label htmlFor="risk-claude" className="cursor-pointer font-normal">
                  Claude
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Generate Button */}
          <Button
            onClick={handleGenerateSummary}
            disabled={isLoading || !topic.trim() || !investmentDescription.trim()}
            className="w-full"
            size="lg"
          >
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Generating Risk Summary...
              </>
            ) : (
              <>
                <ShieldAlert className="mr-2 h-4 w-4" />
                Generate Risk Summary
              </>
            )}
          </Button>

          {/* Error Display */}
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* Right Pane: Results */}
      <Card>
        <CardHeader>
          <CardTitle>Risk Summary</CardTitle>
          <CardDescription>
            {riskSummary
              ? `Analysis based on ${chunksAnalyzed} document chunk${chunksAnalyzed !== 1 ? 's' : ''}`
              : "Results will appear here after generation"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">
                Analyzing research documents for risks...
              </p>
            </div>
          ) : riskSummary ? (
            <div className="space-y-4">
              {/* Summary Header */}
              <div className="border-l-4 border-orange-500 bg-orange-50 dark:bg-orange-950/20 px-4 py-3 rounded-r">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-orange-600 dark:text-orange-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-orange-900 dark:text-orange-100">
                      Risk Analysis for: {investmentDescription}
                    </p>
                    <p className="text-xs text-orange-700 dark:text-orange-300 mt-1">
                      Topic: {topic}
                    </p>
                  </div>
                </div>
              </div>

              {/* Markdown Risk Summary */}
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <MarkdownAnswer content={riskSummary} />
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between pt-4 border-t">
                <p className="text-xs text-muted-foreground">
                  Generated using {llmSource === "local" ? "Local (Ollama)" : llmSource === "openai" ? "OpenAI" : "Claude"}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRiskSummary(null);
                    setChunksAnalyzed(0);
                  }}
                >
                  Clear Results
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
              <div className="rounded-full bg-muted p-3">
                <ShieldAlert className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="text-sm font-medium">No risk summary yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Enter a topic and investment thesis, then click "Generate Risk Summary"
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
