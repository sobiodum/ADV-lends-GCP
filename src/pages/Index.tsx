import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { InputPanel, GenerateOptions } from '@/components/InputPanel';
import { OutputPanel } from '@/components/OutputPanel';
import { fetchExplanation } from '@/lib/api';
import { FlaskConical, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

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
  const [model, setModel] = useState<string | null>(null);
  const [generationTimeMs, setGenerationTimeMs] = useState<number | null>(null);
  const [tokensUsed, setTokensUsed] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  
  // Timer ref for cleanup
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  const handleGenerate = async (options: GenerateOptions) => {
    // Reset state and show loading
    setOutputState('loading');
    setExplanation(null);
    setError(null);
    setModel(null);
    setGenerationTimeMs(null);
    setTokensUsed(null);
    setElapsedSeconds(0);

    // Start elapsed time counter
    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    try {
      const response = await fetchExplanation({
        description: options.description,
        tags: options.tags,
        model_source: options.modelSource,
        model: options.model,
        temperature: options.temperature,
        bullet_count: options.bulletCount,
        use_custom_prompt: options.useCustomPrompt,
        corpus_paths: options.corpusPaths.length > 0 ? options.corpusPaths : undefined,
      });
      
      setExplanation(response.explanation);
      setModel(response.model);
      setGenerationTimeMs(response.generation_time_ms);
      setTokensUsed(response.tokens_used || null);
      setOutputState('result');
    } catch (err) {
      console.error('API call failed:', err);
      setError(
        err instanceof Error 
          ? err.message 
          : 'Something went wrong while calling the backend. Please try again.'
      );
      setOutputState('error');
    } finally {
      // Stop the timer
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-6 max-w-6xl">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
                <FlaskConical className="h-5 w-5 text-primary" />
              </div>
              <h1 className="text-2xl font-bold text-foreground tracking-tight">
                Research Lens Playground
              </h1>
            </div>
            <Link to="/rag">
              <Button size="lg" className="gap-2 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg hover:shadow-xl transition-all">
                <Sparkles className="h-5 w-5" />
                <Search className="h-5 w-5" />
                <span className="font-semibold">RAG Query Interface</span>
              </Button>
            </Link>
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
          <OutputPanel 
            state={outputState} 
            explanation={explanation} 
            error={error}
            model={model}
            generationTimeMs={generationTimeMs}
            tokensUsed={tokensUsed}
            elapsedSeconds={elapsedSeconds}
          />
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-border mt-auto">
        <div className="container mx-auto px-4 py-4 max-w-6xl">
          <p className="text-xs text-muted-foreground text-center">
            Research Lens Playground • API: localhost:8001 • Cloud (Claude) or Local (Ollama)
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Index;
