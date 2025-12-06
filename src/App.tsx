import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import RAGPage from "./pages/RAGPage";
import RAGDebugPage from "./pages/RAGDebugPage";
import RAGRecentDocumentsPage from "./pages/RAGRecentDocumentsPage";
import RAGIndexingPage from "./pages/RAGIndexingPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/rag" element={<RAGPage />} />
          <Route path="/rag/debug" element={<RAGDebugPage />} />
          <Route path="/rag/recent" element={<RAGRecentDocumentsPage />} />
          <Route path="/rag/index" element={<RAGIndexingPage />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
