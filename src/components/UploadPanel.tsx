import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, Link, FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { ProcessingStep } from '@/types/paper';

interface UploadPanelProps {
  step: ProcessingStep;
  onFileUpload: (file: File) => void;
  onUrlSubmit: (url: string) => void;
}

const stepLabels: Record<ProcessingStep, string> = {
  idle: '',
  uploading: 'Uploading paper…',
  extracting: 'Extracting text & analyzing structure…',
  segmenting: 'Segmenting sections…',
  summarizing: 'Generating summaries…',
  complete: 'Processing complete!',
  error: 'Something went wrong',
};

export function UploadPanel({ step, onFileUpload, onUrlSubmit }: UploadPanelProps) {
  const [url, setUrl] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const isProcessing = ['uploading', 'extracting', 'segmenting', 'summarizing'].includes(step);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file?.type === 'application/pdf') onFileUpload(file);
  }, [onFileUpload]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileUpload(file);
  }, [onFileUpload]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-2xl mx-auto space-y-6"
    >
      {/* Drop zone */}
      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={`
          relative border-2 border-dashed rounded-lg p-12 text-center transition-all duration-300 cursor-pointer
          ${dragOver ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-border hover:border-primary/50 hover:bg-muted/30'}
          ${isProcessing ? 'pointer-events-none opacity-60' : ''}
        `}
        onClick={() => !isProcessing && document.getElementById('file-input')?.click()}
      >
        <input
          id="file-input"
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={handleFileSelect}
          disabled={isProcessing}
        />

        <AnimatePresence mode="wait">
          {isProcessing ? (
            <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <Loader2 className="w-12 h-12 mx-auto text-primary animate-spin" />
              <p className="text-lg font-body font-medium text-foreground">{stepLabels[step]}</p>
              <div className="w-48 h-1.5 mx-auto bg-muted rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-primary rounded-full"
                  initial={{ width: '10%' }}
                  animate={{ width: step === 'extracting' ? '50%' : step === 'summarizing' ? '80%' : '30%' }}
                  transition={{ duration: 1.5, ease: 'easeInOut' }}
                />
              </div>
            </motion.div>
          ) : (
            <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <div className="w-16 h-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
                <Upload className="w-8 h-8 text-primary" />
              </div>
              <div>
                <p className="text-lg font-display font-semibold text-foreground">Drop your research paper here</p>
                <p className="text-sm text-muted-foreground mt-1">PDF format, up to 20MB</p>
              </div>
              <Button variant="outline" size="sm" className="mt-2">
                <FileText className="w-4 h-4 mr-2" />
                Browse files
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* URL input */}
      <div className="flex items-center gap-2">
        <div className="flex-1 relative">
          <Link className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Or paste an arXiv / DOI link…"
            value={url}
            onChange={e => setUrl(e.target.value)}
            disabled={isProcessing}
            className="pl-10 bg-card"
          />
        </div>
        <Button
          onClick={() => { if (url.trim()) onUrlSubmit(url.trim()); }}
          disabled={!url.trim() || isProcessing}
        >
          Analyze
        </Button>
      </div>
    </motion.div>
  );
}
