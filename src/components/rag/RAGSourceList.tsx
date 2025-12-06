/**
 * RAGSourceList - Display retrieved sources with metadata
 */
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Copy, Check, FileText } from "lucide-react";
import type { RAGSource } from "@/lib/api";

interface RAGSourceListProps {
  sources: RAGSource[];
}

export function RAGSourceList({ sources }: RAGSourceListProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyCitation = (citation: string, index: number) => {
    navigator.clipboard.writeText(citation);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  if (!sources || sources.length === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold">Sources ({sources.length})</h3>
      <div className="space-y-3">
        {sources.map((source, index) => (
          <Card key={index}>
            <CardHeader className="pb-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  <FileText className="w-4 h-4 mt-1 text-muted-foreground flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-base truncate">
                      {source.filename}
                    </CardTitle>
                    <CardDescription className="text-xs mt-1">
                      {source.date}
                    </CardDescription>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleCopyCitation(source.citation, index)}
                  className="flex-shrink-0"
                >
                  {copiedIndex === index ? (
                    <>
                      <Check className="w-4 h-4 mr-1" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1" />
                      Copy Citation
                    </>
                  )}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <p className="text-sm text-muted-foreground mb-2">
                {source.snippet}
              </p>
              
              {/* Metadata scores */}
              {(source.relevance_score !== undefined || source.recency_score !== undefined || source.combined_score !== undefined) && (
                <div className="flex items-center gap-3 mb-2 text-xs">
                  {source.combined_score !== undefined && (
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">Score:</span>
                      <span className="font-mono font-semibold text-primary">
                        {source.combined_score.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {source.relevance_score !== undefined && (
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">Rel:</span>
                      <span className="font-mono text-green-600 dark:text-green-400">
                        {source.relevance_score.toFixed(2)}
                      </span>
                    </div>
                  )}
                  {source.recency_score !== undefined && (
                    <div className="flex items-center gap-1">
                      <span className="text-muted-foreground">Rec:</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">
                        {source.recency_score.toFixed(2)}
                      </span>
                    </div>
                  )}
                </div>
              )}
              
              {/* Topics */}
              {source.topics && source.topics.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-xs font-medium text-muted-foreground">Topics:</span>
                  {source.topics.map((topic, topicIdx) => (
                    <Badge key={topicIdx} variant="secondary" className="text-xs">
                      {topic}
                    </Badge>
                  ))}
                </div>
              )}
              
              <div className="mt-2">
                <Badge variant="outline" className="text-xs font-mono">
                  {source.citation}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
