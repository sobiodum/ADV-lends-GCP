import { useState } from 'react';
import { InputPanel } from '@/components/InputPanel';
import { OutputPanel } from '@/components/OutputPanel';
import { fetchExplanation } from '@/lib/api';
import { FlaskConical } from 'lucide-react';

type OutputState = 'idle' | 'loading' | 'result' | 'error';

/**
 * Research Lens Playground - Main Page
 * 
 * A single-page app for testing LLM-based investment explanations.
 * Users enter an investment description and optional tags,
 * then the app calls a backend API to generate bullet-point explanations.
 */
const Index = () => {
  const [outputState, setOutputState] = useState<OutputState>('idle');
  const [explanation, setExplanation] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (
    description: string,
    tags: string,
    modelSource: 'cloud' | 'local'
  ) => {
    // Reset state and show loading
    setOutputState('loading');
    setExplanation(null);
    setError(null);

    try {
      const response = await fetchExplanation(description, tags, modelSource);
      setExplanation(response.explanation);
      setOutputState('result');
    } catch (err) {
      console.error('API call failed:', err);
      setError(
        err instanceof Error 
          ? err.message 
          : 'Something went wrong while calling the backend. Please try again.'
      );
      setOutputState('error');
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
              <FlaskConical className="h-5 w-5 text-primary" />
            </div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Research Lens Playground
            </h1>
          </div>
          <p className="text-muted-foreground text-sm pl-12">
            Prototype to test LLM-based investment explanations.
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column - Input */}
          <InputPanel onGenerate={handleGenerate} isLoading={outputState === 'loading'} />

          {/* Right Column - Output */}
          <OutputPanel state={outputState} explanation={explanation} error={error} />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-auto">
        <div className="container mx-auto px-4 py-4 max-w-6xl">
          <p className="text-xs text-muted-foreground text-center">
            Research Lens Playground • Frontend prototype • API endpoint: localhost:8000/explain-investment
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
