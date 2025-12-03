import { Loader2, FileText, AlertCircle } from 'lucide-react';

type OutputState = 'idle' | 'loading' | 'result' | 'error';

interface OutputPanelProps {
  state: OutputState;
  explanation: string | null;
  error: string | null;
}

/**
 * OutputPanel - Right column component for displaying results
 * Shows different states: idle, loading, result, or error
 */
export function OutputPanel({ state, explanation, error }: OutputPanelProps) {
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
              <Loader2 className="h-10 w-10 text-primary animate-spin-slow" />
              <div className="absolute inset-0 h-10 w-10 rounded-full border-2 border-primary/20 animate-pulse-subtle" />
            </div>
            <p className="text-muted-foreground text-sm mt-4">
              Generating explanation from the LLM…
            </p>
          </div>
        )}

        {/* Result State */}
        {state === 'result' && explanation && (
          <div className="flex-1">
            <div className="mb-4 pb-3 border-b border-border">
              <h3 className="text-sm font-medium text-primary">Result</h3>
            </div>
            {renderExplanation(explanation)}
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
