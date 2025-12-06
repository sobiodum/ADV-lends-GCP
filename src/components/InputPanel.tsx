import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sparkles, Loader2, FolderOpen, X, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import { fetchModels, ModelInfo } from '@/lib/api';

export interface GenerateOptions {
  description: string;
  tags: string;
  modelSource: 'cloud' | 'local';
  model: string;
  temperature: number;
  bulletCount: number;
  useCustomPrompt: boolean;
  corpusPaths: string[];
}

interface InputPanelProps {
  onGenerate: (options: GenerateOptions) => void;
  isLoading: boolean;
}

/**
 * InputPanel - Left column component for user input
 * Contains: textarea for description, tags input, model selector, advanced options, and generate button
 */
export function InputPanel({ onGenerate, isLoading }: InputPanelProps) {
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [modelSource, setModelSource] = useState<'cloud' | 'local'>('local');
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [temperature, setTemperature] = useState(0.3);
  const [bulletCount, setBulletCount] = useState(5);
  const [useCustomPrompt, setUseCustomPrompt] = useState(false);
  const [corpusPaths, setCorpusPaths] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  // Available models from backend
  const [allModels, setAllModels] = useState<ModelInfo[]>([]);
  const [modelsLoading, setModelsLoading] = useState(true);

  // Fetch available models on mount
  useEffect(() => {
    const loadModels = async () => {
      try {
        const response = await fetchModels();
        setAllModels(response.models);

        // Set default model based on source
        const filteredModels = response.models.filter(m => m.source === modelSource);
        if (filteredModels.length > 0) {
          setSelectedModel(filteredModels[0].id);
        }
      } catch (err) {
        console.error('Failed to fetch models:', err);
      } finally {
        setModelsLoading(false);
      }
    };
    loadModels();
  }, []);

  // Update selected model when source changes
  useEffect(() => {
    const models = allModels.filter(m => m.source === modelSource);
    if (models.length > 0 && !models.find(m => m.id === selectedModel)) {
      setSelectedModel(models[0].id);
    }
  }, [modelSource, allModels]);

  const currentModels = allModels.filter(m => m.source === modelSource);

  const handleGenerate = () => {
    if (!description.trim()) {
      setError('Please enter an investment description');
      return;
    }
    setError('');
    onGenerate({
      description,
      tags,
      modelSource,
      model: selectedModel,
      temperature,
      bulletCount,
      useCustomPrompt,
      corpusPaths,
    });
  };

  // Handle folder selection (uses File System Access API where available)
  const handleAddFolder = async () => {
    try {
      // Check if the File System Access API is available
      if ('showDirectoryPicker' in window) {
        const dirHandle = await (window as any).showDirectoryPicker();
        const path = dirHandle.name;
        if (!corpusPaths.includes(path)) {
          setCorpusPaths([...corpusPaths, path]);
        }
      } else {
        // Fallback: prompt for path
        const path = prompt('Enter folder path (e.g., C:\\Research\\Reports):');
        if (path && !corpusPaths.includes(path)) {
          setCorpusPaths([...corpusPaths, path]);
        }
      }
    } catch (err) {
      // User cancelled or error
      console.log('Folder selection cancelled');
    }
  };

  const handleRemoveFolder = (path: string) => {
    setCorpusPaths(corpusPaths.filter(p => p !== path));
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
              <SelectItem value="cloud">Cloud LLM (Claude)</SelectItem>
              <SelectItem value="local">Local LLM (Ollama)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Model Selection Dropdown */}
        <div className="space-y-2">
          <Label htmlFor="model" className="text-sm font-medium text-foreground">
            Model
          </Label>
          <Select
            value={selectedModel}
            onValueChange={setSelectedModel}
            disabled={modelsLoading || currentModels.length === 0}
          >
            <SelectTrigger className="bg-muted/50 text-foreground">
              <SelectValue placeholder={modelsLoading ? "Loading models..." : "Select model"} />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              {currentModels.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  {model.name} {model.size && `(${model.size})`}
                </SelectItem>
              ))}
              {currentModels.length === 0 && !modelsLoading && (
                <SelectItem value="none" disabled>
                  No models available
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Advanced Options Toggle */}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="w-full justify-between text-muted-foreground hover:text-foreground"
        >
          <span className="flex items-center gap-2">
            <Settings2 className="h-4 w-4" />
            Advanced options
          </span>
          {showAdvanced ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>

        {/* Advanced Options Panel */}
        {showAdvanced && (
          <div className="space-y-4 p-4 rounded-lg bg-muted/30 border border-border">
            {/* Custom Prompt Checkbox */}
            <div className="flex items-start space-x-3 p-3 rounded-lg bg-muted/50 border border-border">
              <Checkbox
                id="custom-prompt"
                checked={useCustomPrompt}
                onCheckedChange={(checked) => setUseCustomPrompt(checked === true)}
                className="mt-0.5"
              />
              <div className="flex-1 space-y-1">
                <Label
                  htmlFor="custom-prompt"
                  className="text-sm font-medium text-foreground cursor-pointer"
                >
                  Advanced: Use custom prompt
                </Label>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Bypasses the investment analyst system prompt. Enter your own custom instructions in the description field.
                  Use this for freeform queries like "analyze documents and list trade ideas".
                </p>
              </div>
            </div>

            {/* Temperature Slider */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <Label className="text-sm font-medium text-foreground">
                  Temperature
                </Label>
                <span className="text-sm text-muted-foreground">{temperature.toFixed(2)}</span>
              </div>
              <Slider
                value={[temperature]}
                onValueChange={([value]) => setTemperature(value)}
                min={0}
                max={1}
                step={0.05}
                className="w-full"
              />
              <p className="text-xs text-muted-foreground">
                Lower = more focused & consistent. Higher = more creative.
              </p>
            </div>

            {/* Bullet Count Selector */}
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Number of bullet points
              </Label>
              <Select
                value={bulletCount.toString()}
                onValueChange={(value) => setBulletCount(parseInt(value))}
                disabled={useCustomPrompt}
              >
                <SelectTrigger className="bg-muted/50 text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="3">3 bullets (concise)</SelectItem>
                  <SelectItem value="5">5 bullets (detailed)</SelectItem>
                </SelectContent>
              </Select>
              {useCustomPrompt && (
                <p className="text-xs text-muted-foreground">
                  (Disabled in custom prompt mode)
                </p>
              )}
            </div>

            {/* Research Folders */}
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">
                Research folders (for RAG)
              </Label>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAddFolder}
                className="w-full justify-start gap-2 text-muted-foreground"
              >
                <FolderOpen className="h-4 w-4" />
                Add folder...
              </Button>
              {corpusPaths.length > 0 && (
                <div className="space-y-1 mt-2">
                  {corpusPaths.map((path) => (
                    <div
                      key={path}
                      className="flex items-center justify-between p-2 rounded bg-muted/50 text-sm"
                    >
                      <span className="truncate text-foreground">{path}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveFolder(path)}
                        className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Select folders containing research PDFs and documents. (RAG coming in Stage 2)
              </p>
            </div>
          </div>
        )}

        {/* Generate Button */}
        <Button
          onClick={handleGenerate}
          disabled={isLoading || !selectedModel}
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
          Using <strong>{selectedModel || 'no model selected'}</strong> via {modelSource === 'cloud' ? 'Anthropic API' : 'Ollama'}.
          {modelSource === 'local' && ' Local models may take 30-60+ seconds on CPU.'}
        </p>
      </div>
    </div>
  );
}
