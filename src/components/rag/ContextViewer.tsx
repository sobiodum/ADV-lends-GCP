/**
 * ContextViewer - Display retrieved context chunks with scores
 */
import { Card } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { RAGContextChunk } from '@/lib/api';

interface ContextViewerProps {
  chunks: RAGContextChunk[];
}

export function ContextViewer({ chunks }: ContextViewerProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (!chunks || chunks.length === 0) {
    return null;
  }

  return (
    <div className="mt-6">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-sm font-semibold hover:underline cursor-pointer">
          {isOpen ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
          <span>View Retrieved Context ({chunks.length} chunk{chunks.length !== 1 ? 's' : ''})</span>
        </CollapsibleTrigger>
        
        <CollapsibleContent className="mt-4 space-y-3">
          <p className="text-xs text-muted-foreground mb-4">
            These are the exact text chunks that were sent to the LLM to generate the answer above.
          </p>
          
          {chunks.map((chunk, idx) => (
            <Card key={idx} className="p-4 bg-muted/30 border-l-4 border-l-primary">
              <div className="space-y-3">
                {/* Header with filename and scores */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-sm truncate" title={chunk.filename}>
                      {chunk.filename}
                    </h4>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs px-2 py-0.5 rounded bg-background border">
                        {chunk.doc_type}
                      </span>
                      {chunk.created_at && (
                        <span className="text-xs text-muted-foreground">
                          {new Date(chunk.created_at).toLocaleDateString()}
                        </span>
                      )}
                      <span className="text-xs text-muted-foreground">
                        Chunk #{chunk.chunk_index}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 text-xs shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">Relevance:</span>
                      <span className="font-mono font-semibold text-green-600 dark:text-green-400">
                        {chunk.relevance_score.toFixed(3)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">Recency:</span>
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {chunk.recency_score.toFixed(3)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground">Score:</span>
                      <span className="font-mono font-bold text-primary">
                        {chunk.combined_score.toFixed(3)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Full text content */}
                <div className="bg-background rounded border p-3">
                  <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                    {chunk.text}
                  </p>
                </div>

                {/* Topics */}
                {chunk.topics && chunk.topics.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-muted-foreground">Topics:</span>
                    {chunk.topics.map((topic, topicIdx) => (
                      <span
                        key={topicIdx}
                        className="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
