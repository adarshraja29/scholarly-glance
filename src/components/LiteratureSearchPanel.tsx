import { useState } from 'react';
import { Search, ExternalLink, Loader2, BookOpen } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { LiteratureResult } from '@/types/paper';

interface Props {
  results: LiteratureResult[];
  brief: string;
  query?: string;
  isLoading: boolean;
  onSearch: (q: string) => void;
}

export function LiteratureSearchPanel({ results, brief, query, isLoading, onSearch }: Props) {
  const [q, setQ] = useState(query || '');

  return (
    <div className="space-y-4 max-w-3xl mx-auto w-full">
      <div className="flex items-center gap-2">
        <BookOpen className="w-5 h-5 text-primary" />
        <h3 className="font-display text-lg font-semibold">Literature Search Agent</h3>
      </div>
      <p className="text-sm text-muted-foreground">
        Ask the agent to find recent papers on any topic. It autonomously queries Semantic Scholar, retrieves abstracts, and synthesizes a brief.
      </p>
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder='e.g. "recent papers on quantum computing"'
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && q.trim() && !isLoading && onSearch(q.trim())}
            disabled={isLoading}
            className="pl-10"
          />
        </div>
        <Button onClick={() => q.trim() && onSearch(q.trim())} disabled={!q.trim() || isLoading}>
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}
        </Button>
      </div>

      {brief && (
        <div className="bg-card border border-border rounded-lg p-4">
          <h4 className="text-xs font-semibold text-primary mb-2 uppercase tracking-wide">Synthesized Brief</h4>
          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{brief}</p>
        </div>
      )}

      {results.length > 0 && (
        <ScrollArea className="h-[50vh]">
          <div className="space-y-3 pr-2">
            {results.map((r, i) => (
              <div key={i} className="bg-card border border-border rounded-lg p-3 hover:border-primary/40 transition-colors">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-semibold text-sm leading-tight">
                    [{i + 1}] {r.title}
                  </h4>
                  {r.url && (
                    <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:text-primary/80 shrink-0">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {r.authors.slice(0, 4).join(', ')}{r.authors.length > 4 ? ' et al.' : ''} · {r.year ?? 'n.d.'} {r.venue && `· ${r.venue}`}
                </p>
                {r.abstract && (
                  <p className="text-xs mt-2 text-foreground/80 line-clamp-3">{r.abstract}</p>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>
      )}
    </div>
  );
}