import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sparkles, Loader2 } from 'lucide-react';

interface InputPanelProps {
  onGenerate: (description: string, tags: string, modelSource: 'cloud' | 'local') => void;
  isLoading: boolean;
}

/**
 * InputPanel - Left column component for user input
 * Contains: textarea for description, tags input, model selector, and generate button
 */
export function InputPanel({ onGenerate, isLoading }: InputPanelProps) {
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [modelSource, setModelSource] = useState<'cloud' | 'local'>('cloud');
  const [error, setError] = useState('');

  const handleGenerate = () => {
    // Validate that description is not empty
    if (!description.trim()) {
      setError('Please enter an investment description');
      return;
    }
    setError('');
    onGenerate(description, tags, modelSource);
  };

  return (
    <div className="card-glow rounded-lg border border-border bg-card p-6">
      <h2 className="mb-6 text-lg font-semibold text-foreground">
        Describe the investment
      </h2>

      <div className="space-y-5">
        {/* Investment Description Textarea */}
        <div className="space-y-2">
          <Label htmlFor="description" className="text-sm font-medium text-foreground">
            Investment description
          </Label>
          <Textarea
            id="description"
            placeholder="Example: European bank ETF focused on large-cap core holdings benefiting from higher rates and capital returns."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="min-h-[120px] resize-none bg-muted/50 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30"
          />
          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}
        </div>

        {/* Optional Tags Input */}
        <div className="space-y-2">
          <Label htmlFor="tags" className="text-sm font-medium text-foreground">
            Optional tags (sector, region, theme)
          </Label>
          <Input
            id="tags"
            placeholder="e.g. Banks, Europe, Financials, Core"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            className="bg-muted/50 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/30"
          />
        </div>

        {/* Model Source Dropdown */}
        <div className="space-y-2">
          <Label htmlFor="model-source" className="text-sm font-medium text-foreground">
            Model source
          </Label>
          <Select
            value={modelSource}
            onValueChange={(value: 'cloud' | 'local') => setModelSource(value)}
          >
            <SelectTrigger className="bg-muted/50 text-foreground">
              <SelectValue placeholder="Select model source" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="cloud">Cloud LLM (Claude/OpenAI)</SelectItem>
              <SelectItem value="local" disabled>
                Local LLM (coming later)
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Generate Button */}
        <Button
          onClick={handleGenerate}
          disabled={isLoading}
          className="w-full gap-2 bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-200"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Generate explanation
            </>
          )}
        </Button>

        {/* Helper Text */}
        <p className="text-xs text-muted-foreground leading-relaxed">
          This is a prototype. The backend will use your description plus my research 
          corpus to generate 3–5 client-friendly bullet points.
        </p>
      </div>
    </div>
  );
}
