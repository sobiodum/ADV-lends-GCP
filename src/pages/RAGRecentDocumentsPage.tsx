/**
 * RAGRecentDocumentsPage - Dashboard showing recently indexed documents
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ArrowLeft, Loader2, AlertCircle, FileText, ArrowUpDown } from "lucide-react";
import { fetchRecentDocuments, RecentDocument } from "@/lib/api";

type SortKey = "date" | "filename" | "chunk_count" | "file_size_mb";
type SortDir = "asc" | "desc";

export default function RAGRecentDocumentsPage() {
  const [docs, setDocs] = useState<RecentDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetchRecentDocuments(20)
      .then(setDocs)
      .catch((err) => setError(err.message ?? "Failed to load recent documents"))
      .finally(() => setLoading(false));
  }, []);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      // Toggle direction
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      // New key, default to descending
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sortedDocs = [...docs].sort((a, b) => {
    let aVal: string | number;
    let bVal: string | number;

    switch (sortKey) {
      case "date":
        aVal = a.date || "";
        bVal = b.date || "";
        break;
      case "filename":
        aVal = a.filename.toLowerCase();
        bVal = b.filename.toLowerCase();
        break;
      case "chunk_count":
        aVal = a.chunk_count;
        bVal = b.chunk_count;
        break;
      case "file_size_mb":
        aVal = a.file_size_mb ?? 0;
        bVal = b.file_size_mb ?? 0;
        break;
      default:
        return 0;
    }

    if (aVal < bVal) return sortDir === "asc" ? -1 : 1;
    if (aVal > bVal) return sortDir === "asc" ? 1 : -1;
    return 0;
  });

  const formatDate = (dateStr: string | null): string => {
    if (!dateStr) return "–";
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const handleFilenameClick = (filename: string) => {
    // Navigate to RAG page with a hint about the document
    // This is a simple implementation - could be enhanced with actual filtering
    window.location.href = `/rag?doc=${encodeURIComponent(filename)}`;
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center gap-4 mb-2">
            <Link to="/rag">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to RAG
              </Button>
            </Link>
          </div>
          <h1 className="text-3xl font-bold">Recent Documents</h1>
          <p className="text-muted-foreground mt-2">
            View the 20 most recently indexed documents in your corpus
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        {/* Error State */}
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Loading State */}
        {loading && (
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Documents Table */}
        {!loading && !error && (
          <Card>
            <CardHeader>
              <CardTitle>Documents ({docs.length})</CardTitle>
              <CardDescription>
                Click column headers to sort. Click filename to focus on that document.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {docs.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No documents found in the corpus</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 px-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSort("filename")}
                            className="font-semibold"
                          >
                            Filename
                            <ArrowUpDown className="ml-2 h-4 w-4" />
                          </Button>
                        </th>
                        <th className="text-left py-3 px-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSort("date")}
                            className="font-semibold"
                          >
                            Date
                            <ArrowUpDown className="ml-2 h-4 w-4" />
                          </Button>
                        </th>
                        <th className="text-left py-3 px-4">
                          <span className="font-semibold">Topics</span>
                        </th>
                        <th className="text-right py-3 px-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSort("chunk_count")}
                            className="font-semibold"
                          >
                            Chunks
                            <ArrowUpDown className="ml-2 h-4 w-4" />
                          </Button>
                        </th>
                        <th className="text-right py-3 px-4">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSort("file_size_mb")}
                            className="font-semibold"
                          >
                            Size (MB)
                            <ArrowUpDown className="ml-2 h-4 w-4" />
                          </Button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedDocs.map((doc, index) => (
                        <tr key={index} className="border-b hover:bg-muted/50">
                          <td className="py-3 px-4">
                            <button
                              onClick={() => handleFilenameClick(doc.filename)}
                              className="text-left text-primary hover:underline font-medium truncate max-w-md block"
                              title={doc.filename}
                            >
                              {doc.filename}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-muted-foreground">
                            {formatDate(doc.date)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {doc.topics.length > 0 ? (
                                doc.topics.map((topic) => (
                                  <Badge
                                    key={topic}
                                    variant="secondary"
                                    className="text-xs"
                                  >
                                    {topic}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-muted-foreground text-sm">–</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-sm">
                            {doc.chunk_count}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-sm text-muted-foreground">
                            {doc.file_size_mb !== null
                              ? doc.file_size_mb.toFixed(2)
                              : "–"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
