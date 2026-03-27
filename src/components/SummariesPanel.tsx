import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, List, Layers, Copy, Download, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Summaries, SummaryType } from '@/types/paper';
import { toast } from 'sonner';

interface SummariesPanelProps {
  summaries: Summaries;
  confidenceScore: number | null;
}

const tabs: { key: SummaryType; label: string; icon: React.ReactNode }[] = [
  { key: 'tldr', label: 'TL;DR', icon: <Sparkles className="w-4 h-4" /> },
  { key: 'bullets', label: 'Key Points', icon: <List className="w-4 h-4" /> },
  { key: 'sections', label: 'By Section', icon: <Layers className="w-4 h-4" /> },
];

export function SummariesPanel({ summaries, confidenceScore }: SummariesPanelProps) {
  const [activeTab, setActiveTab] = useState<SummaryType>('tldr');
  const [copied, setCopied] = useState(false);

  const getSummaryText = () => {
    if (activeTab === 'tldr') return summaries.tldr?.text || '';
    if (activeTab === 'bullets') {
      const b = summaries.bullets;
      if (!b) return '';
      const sections = [
        { title: 'Key Contributions', items: b.contributions },
        { title: 'Methods', items: b.methods },
        { title: 'Main Results', items: b.results },
        { title: 'Applications', items: b.applications },
      ];
      return sections.map(s => `${s.title}:\n${s.items.map(i => `• ${i}`).join('\n')}`).join('\n\n');
    }
    if (activeTab === 'sections') {
      return summaries.sections?.map(s => `${s.sectionTitle}:\n${s.summary}`).join('\n\n') || '';
    }
    return '';
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(getSummaryText());
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([getSummaryText()], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `summary-${activeTab}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 h-full">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <h2 className="font-display text-lg font-semibold">Summaries</h2>
        </div>
        {confidenceScore !== null && (
          <Badge variant="secondary" className="bg-success/15 text-success text-xs">
            {Math.round(confidenceScore * 100)}% confidence
          </Badge>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-muted rounded-lg">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium transition-all ${
              activeTab === tab.key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={handleCopy}>
          {copied ? <Check className="w-3.5 h-3.5 mr-1" /> : <Copy className="w-3.5 h-3.5 mr-1" />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
        <Button variant="outline" size="sm" onClick={handleDownload}>
          <Download className="w-3.5 h-3.5 mr-1" />
          Download
        </Button>
      </div>

      {/* Content */}
      <ScrollArea className="h-[calc(100vh-420px)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="pr-4"
          >
            {activeTab === 'tldr' && summaries.tldr && (
              <div className="p-4 rounded-lg bg-primary/5 border border-primary/15">
                <p className="text-sm leading-relaxed">{summaries.tldr.text}</p>
              </div>
            )}

            {activeTab === 'bullets' && summaries.bullets && (
              <div className="space-y-4">
                {[
                  { title: 'Key Contributions', items: summaries.bullets.contributions, color: 'text-primary' },
                  { title: 'Methods Used', items: summaries.bullets.methods, color: 'text-accent' },
                  { title: 'Main Results', items: summaries.bullets.results, color: 'text-success' },
                  { title: 'Applications', items: summaries.bullets.applications, color: 'text-info' },
                ].map(section => (
                  <div key={section.title}>
                    <h3 className={`font-display font-semibold text-sm mb-2 ${section.color}`}>{section.title}</h3>
                    <ul className="space-y-1.5">
                      {section.items.map((item, i) => (
                        <li key={i} className="flex gap-2 text-sm">
                          <span className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 bg-current ${section.color}`} />
                          <span className="text-foreground/85">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'sections' && summaries.sections && (
              <div className="space-y-3">
                {summaries.sections.map((section, i) => (
                  <div key={i} className="p-3 rounded-lg border border-border">
                    <h3 className="font-display font-semibold text-sm mb-1.5">{section.sectionTitle}</h3>
                    <p className="text-sm text-foreground/80 leading-relaxed">{section.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </ScrollArea>
    </div>
  );
}
