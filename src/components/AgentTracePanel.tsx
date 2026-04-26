import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Wrench, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import type { TraceEvent } from '@/types/paper';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Props {
  trace: TraceEvent[];
  durationMs?: number;
}

const agentColor: Record<string, string> = {
  Planner: 'text-primary',
  Retriever: 'text-blue-500',
  Summarizer: 'text-emerald-500',
  Verifier: 'text-amber-500',
};

export function AgentTracePanel({ trace, durationMs }: Props) {
  const toolCalls = trace.filter((t) => t.kind === 'tool_call').length;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-primary" />
          <h3 className="font-display text-sm font-semibold">Agent Trace</h3>
        </div>
        <div className="text-[10px] text-muted-foreground font-mono">
          {toolCalls} tools · {durationMs ? `${(durationMs / 1000).toFixed(1)}s` : '—'}
        </div>
      </div>
      <ScrollArea className="flex-1 pr-2">
        <div className="space-y-1.5 font-mono text-xs">
          <AnimatePresence initial={false}>
            {trace.map((e, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                className="flex items-start gap-2 leading-snug"
              >
                <span className="text-muted-foreground/60 w-10 shrink-0 text-[10px] tabular-nums pt-0.5">
                  {(e.ts / 1000).toFixed(2)}s
                </span>
                {renderEvent(e)}
              </motion.div>
            ))}
          </AnimatePresence>
          {trace.length === 0 && (
            <p className="text-muted-foreground text-xs italic">Waiting for agent…</p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

function renderEvent(e: TraceEvent) {
  const colorCls = agentColor[e.agent] ?? 'text-foreground';
  if (e.kind === 'thought') {
    return (
      <div className="flex-1">
        <span className={`font-semibold ${colorCls}`}>🧠 {e.agent}</span>
        <span className="text-muted-foreground"> thought:</span>{' '}
        <span className="text-foreground/80">{e.text}</span>
      </div>
    );
  }
  if (e.kind === 'tool_call') {
    return (
      <div className="flex-1 flex items-start gap-1.5">
        <Wrench className="w-3 h-3 mt-0.5 text-primary shrink-0" />
        <div>
          <span className={`font-semibold ${colorCls}`}>{e.agent}</span>
          <span className="text-muted-foreground"> calling </span>
          <code className="bg-muted px-1 py-0.5 rounded text-primary">{e.tool}</code>
        </div>
      </div>
    );
  }
  if (e.kind === 'tool_result') {
    const Icon = e.success ? CheckCircle2 : XCircle;
    return (
      <div className="flex-1 flex items-start gap-1.5">
        <Icon className={`w-3 h-3 mt-0.5 shrink-0 ${e.success ? 'text-emerald-500' : 'text-destructive'}`} />
        <div className="text-muted-foreground">
          <code className="text-foreground/80">{e.tool}</code> → {e.preview}
        </div>
      </div>
    );
  }
  return (
    <div className="flex-1 flex items-start gap-1.5">
      <Sparkles className="w-3 h-3 mt-0.5 text-primary shrink-0" />
      <div>
        <span className={`font-semibold ${colorCls}`}>{e.agent} final:</span>{' '}
        <span>{e.text}</span>
      </div>
    </div>
  );
}