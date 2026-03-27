import { motion } from 'framer-motion';
import { Lightbulb, FlaskConical, Database, Tag, Quote } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { KeyInsight } from '@/types/paper';

interface InsightsPanelProps {
  insights: KeyInsight[];
}

const typeConfig: Record<string, { icon: React.ReactNode; color: string }> = {
  method: { icon: <FlaskConical className="w-3.5 h-3.5" />, color: 'bg-accent/15 text-accent border-accent/20' },
  dataset: { icon: <Database className="w-3.5 h-3.5" />, color: 'bg-info/15 text-info border-info/20' },
  finding: { icon: <Lightbulb className="w-3.5 h-3.5" />, color: 'bg-success/15 text-success border-success/20' },
  term: { icon: <Tag className="w-3.5 h-3.5" />, color: 'bg-primary/15 text-primary border-primary/20' },
};

export function InsightsPanel({ insights }: InsightsPanelProps) {
  const grouped = insights.reduce((acc, insight) => {
    acc[insight.type] = acc[insight.type] || [];
    acc[insight.type].push(insight);
    return acc;
  }, {} as Record<string, KeyInsight[]>);

  return (
    <div className="space-y-4 h-full">
      <div className="flex items-center gap-2">
        <Lightbulb className="w-5 h-5 text-accent" />
        <h2 className="font-display text-lg font-semibold">Key Insights</h2>
      </div>

      <ScrollArea className="h-[calc(100vh-320px)]">
        <div className="space-y-4 pr-4">
          {Object.entries(grouped).map(([type, items], gi) => {
            const config = typeConfig[type] || typeConfig.term;
            return (
              <motion.div
                key={type}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: gi * 0.1 }}
              >
                <h3 className="font-display font-semibold text-sm mb-2 capitalize flex items-center gap-1.5">
                  {config.icon}
                  {type === 'method' ? 'Methods & Techniques' : type === 'dataset' ? 'Datasets' : type === 'finding' ? 'Key Findings' : 'Key Terms'}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {items.map((insight, i) => (
                    <Badge
                      key={i}
                      variant="outline"
                      className={`text-xs font-body ${config.color}`}
                      title={insight.context}
                    >
                      {insight.value}
                    </Badge>
                  ))}
                </div>
              </motion.div>
            );
          })}

          {insights.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">
              <Quote className="w-8 h-8 mx-auto mb-2 opacity-30" />
              Insights will appear after processing
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
