/**
 * RAGPage - RAG query interface page
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Search, Lightbulb, ShieldAlert, FileText, Database, History } from "lucide-react";
import { RAGModelInfoBox } from "@/components/rag/RAGModelInfoBox";
import { RAGQueryPanel } from "@/components/rag/RAGQueryPanel";
import { TradeIdeasPanel } from "@/components/rag/TradeIdeasPanel";
import { RiskSummaryPanel } from "@/components/rag/RiskSummaryPanel";
import { QueryLedgerTable } from "@/components/rag/QueryLedgerTable";
import { QueryDetailDrawer } from "@/components/rag/QueryDetailDrawer";
import { fetchRAGQuery } from "@/lib/api";
import type { RAGSource, RAGContextChunk, QueryLogEntry } from "@/lib/api";

export default function RAGPage() {
  const [activeTab, setActiveTab] = useState("query");
  const [answer, setAnswer] = useState<string | null>(null);
  const [sources, setSources] = useState<RAGSource[] | null>(null);
  const [contextChunks, setContextChunks] = useState<RAGContextChunk[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avgRelevanceScore, setAvgRelevanceScore] = useState<number | undefined>(undefined);
  const [avgRecencyScore, setAvgRecencyScore] = useState<number | undefined>(undefined);
  const [topicsCovered, setTopicsCovered] = useState<string[] | undefined>(undefined);
  
  // Query ledger state
  const [selectedLogTimestamp, setSelectedLogTimestamp] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const handleLogRowClick = (log: QueryLogEntry) => {
    setSelectedLogTimestamp(log.timestamp);
    setIsDrawerOpen(true);
  };

  const handleDrawerClose = () => {
    setIsDrawerOpen(false);
    setSelectedLogTimestamp(null);
  };

  const handleQuerySubmit = async (
    query: string,
    model: string,
    relevanceWeight: number,
    recencyWeight: number,
    topicsFilter: string[],
    llmSource: string
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetchRAGQuery({
        query,
        model,
        relevance_weight: relevanceWeight,
        recency_weight: recencyWeight,
        topics_filter: topicsFilter.length > 0 ? topicsFilter : undefined,
        llm_source: llmSource,
      });
      setAnswer(response.answer);
      setSources(response.sources);
      setContextChunks(response.context_chunks || null);
      setAvgRelevanceScore(response.avg_relevance_score);
      setAvgRecencyScore(response.avg_recency_score);
      setTopicsCovered(response.topics_covered);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between mb-2">
            <h1 className="text-3xl font-bold">RAG Query Interface</h1>
            <div className="flex gap-2">
              <Link to="/rag/index">
                <Button variant="outline" size="sm">
                  <Database className="mr-2 h-4 w-4" />
                  Index Corpus
                </Button>
              </Link>
              <Link to="/rag/recent">
                <Button variant="outline" size="sm">
                  <FileText className="mr-2 h-4 w-4" />
                  Recent Documents
                </Button>
              </Link>
            </div>
          </div>
          <p className="text-muted-foreground">
            Search your indexed research documents and get AI-powered answers
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <RAGModelInfoBox />
        
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full mt-6">
          <TabsList className="grid w-full grid-cols-4 mb-6">
            <TabsTrigger value="query">
              <Search className="mr-2 h-4 w-4" />
              Query
            </TabsTrigger>
            <TabsTrigger value="trade-ideas">
              <Lightbulb className="mr-2 h-4 w-4" />
              Trade Ideas
            </TabsTrigger>
            <TabsTrigger value="risk-summary">
              <ShieldAlert className="mr-2 h-4 w-4" />
              Risk Summary
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="mr-2 h-4 w-4" />
              Query History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="query">
            <RAGQueryPanel
              onQuerySubmit={handleQuerySubmit}
              isLoading={isLoading}
              answer={answer}
              sources={sources}
              contextChunks={contextChunks}
              error={error}
              avgRelevanceScore={avgRelevanceScore}
              avgRecencyScore={avgRecencyScore}
              topicsCovered={topicsCovered}
            />
          </TabsContent>

          <TabsContent value="trade-ideas">
            <TradeIdeasPanel />
          </TabsContent>

          <TabsContent value="risk-summary">
            <RiskSummaryPanel />
          </TabsContent>

          <TabsContent value="history">
            <QueryLedgerTable
              onRowClick={handleLogRowClick}
              autoRefresh={true}
              refreshInterval={30000}
            />
          </TabsContent>
        </Tabs>

        {/* Query Detail Drawer */}
        <QueryDetailDrawer
          isOpen={isDrawerOpen}
          onClose={handleDrawerClose}
          timestamp={selectedLogTimestamp}
        />
      </main>

      {/* Footer */}
      <footer className="border-t mt-12">
        <div className="container mx-auto px-4 py-6 text-center text-sm text-muted-foreground">
          <p>
            Powered by RAG (Retrieval-Augmented Generation) with ChromaDB and Ollama
          </p>
        </div>
      </footer>
    </div>
  );
}
