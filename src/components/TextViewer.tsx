import { useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronRight, FileText } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import type { PaperData, PaperSection } from '@/types/paper';

interface TextViewerProps {
  paper: PaperData;
}

const sectionColors: Record<string, string> = {
  abstract: 'bg-info/15 text-info',
  introduction: 'bg-primary/15 text-primary',
  methods: 'bg-accent/15 text-accent',
  results: 'bg-success/15 text-success',
  discussion: 'bg-highlight text-highlight-foreground',
  conclusion: 'bg-destructive/15 text-destructive',
  other: 'bg-muted text-muted-foreground',
};

function SectionBlock({ section, index }: { section: PaperSection; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="border border-border rounded-lg overflow-hidden"
    >
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 p-3 hover:bg-muted/50 transition-colors text-left"
      >
        {expanded ? <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />}
        <span className="font-display font-semibold text-sm flex-1">{section.title}</span>
        <Badge variant="secondary" className={`text-xs ${sectionColors[section.type] || sectionColors.other}`}>
          {section.type}
        </Badge>
      </button>
      {expanded && (
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: 'auto' }}
          className="px-4 pb-4 text-sm leading-relaxed text-foreground/85 whitespace-pre-wrap"
        >
          {section.content.slice(0, 2000)}
          {section.content.length > 2000 && <span className="text-muted-foreground">… (truncated)</span>}
        </motion.div>
      )}
    </motion.div>
  );
}

export function TextViewer({ paper }: TextViewerProps) {
  return (
    <div className="space-y-4 h-full">
      <div className="flex items-center gap-2">
        <FileText className="w-5 h-5 text-primary" />
        <h2 className="font-display text-lg font-semibold">Extracted Text</h2>
      </div>

      {paper.title && (
        <div className="p-3 rounded-lg bg-muted/50">
          <p className="font-display font-bold text-base">{paper.title}</p>
          {paper.authors.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">{paper.authors.join(', ')}</p>
          )}
        </div>
      )}

      <ScrollArea className="h-[calc(100vh-320px)]">
        <div className="space-y-2 pr-4">
          {paper.sections.map((section, i) => (
            <SectionBlock key={i} section={section} index={i} />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
