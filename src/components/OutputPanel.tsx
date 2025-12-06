import { useState } from 'react';
import { Loader2, FileText, AlertCircle, Copy, Check, Clock, Cpu } from 'lucide-react';
import { Button } from '@/components/ui/button';

type OutputState = 'idle' | 'loading' | 'result' | 'error';

interface OutputPanelProps {
  state: OutputState;
  explanation: string | null;
  error: string | null;
  model?: string | null;
  generationTimeMs?: number | null;
  tokensUsed?: number | null;
  elapsedSeconds?: number;  // Live counter while loading
}

/**
 * Format milliseconds to human-readable string
 */
function formatTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = (seconds % 60).toFixed(0);
  return `${minutes}m ${remainingSeconds}s`;
}

/**
 * OutputPanel - Right column component for displaying results
 * Shows different states: idle, loading, result, or error
 */
export function OutputPanel({ 
  state, 
  explanation, 
  error, 
  model,
  generationTimeMs,
  tokensUsed,
  elapsedSeconds = 0
}: OutputPanelProps) {
  const [copied, setCopied] = useState(false);

  /**
   * Copy explanation to clipboard
   */
  const handleCopy = async () => {
    if (!explanation) return;
    
    try {
      await navigator.clipboard.writeText(explanation);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  /**
   * Parse the explanation string into bullet points
   * Handles both "• " and "- " prefixed bullets, as well as numbered lists
   */
  const renderExplanation = (text: string) => {
    const lines = text.split('\n').filter((line) => line.trim());
    
    // Check if lines look like bullet points
    const hasBullets = lines.some((line) => 
      line.trim().startsWith('•') || 
      line.trim().startsWith('-') || 
      /^\d+\./.test(line.trim())
    );

    if (hasBullets) {
      return (
        <ul className="space-y-3">
          {lines.map((line, index) => {
            // Remove bullet characters for clean display
            const cleanLine = line
              .trim()
              .replace(/^[•\-]\s*/, '')
              .replace(/^\d+\.\s*/, '');
            return (
              <li key={index} className="flex gap-3 text-foreground">
                <span className="text-primary mt-1.5 flex-shrink-0">•</span>
                <span className="leading-relaxed">{cleanLine}</span>
              </li>
            );
          })}
        </ul>
      );
    }

    // If no bullets detected, render as paragraph
    return <p className="text-foreground leading-relaxed whitespace-pre-wrap">{text}</p>;
  };

  return (
    <div className="card-glow rounded-lg border border-border bg-card p-6 h-full min-h-[300px] flex flex-col">
      <h2 className="mb-6 text-lg font-semibold text-foreground">
        LLM Explanation
      </h2>

      <div className="flex-1 flex flex-col">
        {/* Idle State */}
        {state === 'idle' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <FileText className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground text-sm max-w-[280px]">
              No explanation yet. Describe an investment on the left and click 
              'Generate explanation'.
            </p>
          </div>
        )}

        {/* Loading State */}
        {state === 'loading' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="relative">
              <Loader2 className="h-10 w-10 text-primary animate-spin" />
              <div className="absolute inset-0 h-10 w-10 rounded-full border-2 border-primary/20 animate-pulse" />
            </div>
            <p className="text-muted-foreground text-sm mt-4">
              Generating explanation...
            </p>
            {elapsedSeconds > 0 && (
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                <span>{elapsedSeconds}s elapsed</span>
              </div>
            )}
            <p className="text-xs text-muted-foreground/60 mt-2">
              Local models can take 30-60+ seconds on CPU
            </p>
          </div>
        )}

        {/* Result State */}
        {state === 'result' && explanation && (
          <div className="flex-1 flex flex-col">
            {/* Result Header with metadata */}
            <div className="mb-4 pb-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-4">
                <h3 className="text-sm font-medium text-primary">Result</h3>
                {model && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Cpu className="h-3 w-3" />
                    <span>{model}</span>
                  </div>
                )}
                {generationTimeMs && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    <span>{formatTime(generationTimeMs)}</span>
                  </div>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="h-8 px-2 text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 mr-1 text-green-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 mr-1" />
                    Copy
                  </>
                )}
              </Button>
            </div>
            
            {/* Explanation content */}
            <div className="flex-1">
              {renderExplanation(explanation)}
            </div>

            {/* Footer with token info */}
            {tokensUsed && (
              <div className="mt-4 pt-3 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  {tokensUsed} tokens generated
                </p>
              </div>
            )}
          </div>
        )}

        {/* Error State */}
        {state === 'error' && (
          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-center max-w-sm">
              <AlertCircle className="h-8 w-8 text-destructive mx-auto mb-3" />
              <p className="text-sm text-destructive">
                {error || 'Something went wrong while calling the backend. Please try again.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
