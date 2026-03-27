import { motion } from 'framer-motion';
import { BookOpen, RotateCcw, Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';

interface HeaderProps {
  hasResult: boolean;
  onReset: () => void;
}

export function Header({ hasResult, onReset }: HeaderProps) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center justify-between px-6 py-4 border-b border-border glass-panel"
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center">
          <BookOpen className="w-5 h-5 text-primary-foreground" />
        </div>
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight">PaperLens</h1>
          <p className="text-xs text-muted-foreground">AI-Powered Research Paper Summarizer</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {hasResult && (
          <Button variant="outline" size="sm" onClick={onReset}>
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            New Paper
          </Button>
        )}
        <Button variant="ghost" size="icon" onClick={() => setDark(d => !d)} className="w-8 h-8">
          {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Button>
      </div>
    </motion.header>
  );
}
