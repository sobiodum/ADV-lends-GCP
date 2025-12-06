/**
 * RAGModelInfoBox - Static panel with Ollama model recommendations
 */
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Cpu, Zap } from "lucide-react";

const MODEL_RECOMMENDATIONS = [
  {
    name: "llama3.1:8b",
    useCase: "General research queries, balanced speed/quality",
    recommended: true,
    icon: CheckCircle2,
  },
  {
    name: "llama3.1:70b",
    useCase: "Complex analysis, best quality (requires GPU)",
    recommended: false,
    icon: Zap,
  },
  {
    name: "phi3:medium",
    useCase: "Quick summaries, fast on CPU",
    recommended: false,
    icon: Cpu,
  },
];

export function RAGModelInfoBox() {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Recommended Ollama Models</CardTitle>
        <CardDescription>
          Choose a model based on your hardware and use case
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {MODEL_RECOMMENDATIONS.map((model) => {
            const Icon = model.icon;
            return (
              <div
                key={model.name}
                className={`flex items-start gap-3 p-3 rounded-lg border ${
                  model.recommended
                    ? "border-primary bg-primary/5"
                    : "border-border"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mt-0.5 ${
                    model.recommended ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <code className="text-sm font-semibold">{model.name}</code>
                    {model.recommended && (
                      <Badge variant="default" className="text-xs">
                        Recommended
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {model.useCase}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
