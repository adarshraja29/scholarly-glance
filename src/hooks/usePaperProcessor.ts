import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { PaperData, Summaries, KeyInsight, ChatMessage, ProcessingStep, TraceEvent, CitationCheck, LiteratureResult } from '@/types/paper';
import { toast } from 'sonner';

export function usePaperProcessor() {
  const [paperData, setPaperData] = useState<PaperData | null>(null);
  const [summaries, setSummaries] = useState<Summaries>({});
  const [insights, setInsights] = useState<KeyInsight[]>([]);
  const [step, setStep] = useState<ProcessingStep>('idle');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [confidenceScore, setConfidenceScore] = useState<number | null>(null);
  const [trace, setTrace] = useState<TraceEvent[]>([]);
  const [citationCheck, setCitationCheck] = useState<CitationCheck | null>(null);
  const [literature, setLiterature] = useState<{ results: LiteratureResult[]; brief: string; query: string } | null>(null);
  const [isSearchingLit, setIsSearchingLit] = useState(false);

  const processFile = useCallback(async (file: File) => {
    try {
      setStep('uploading');
      setSummaries({});
      setInsights([]);
      setChatMessages([]);
      setConfidenceScore(null);
      setTrace([]);
      setCitationCheck(null);

      // Read file as base64
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1]);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      setStep('extracting');

      const { data, error } = await supabase.functions.invoke('agent-orchestrator', {
        body: { mode: 'paper_analysis', pdfBase64: base64 },
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error);

      setPaperData(data.paperData);
      setSummaries(data.summaries);
      setInsights(data.insights || []);
      setConfidenceScore(data.confidenceScore ?? null);
      setTrace(data.trace || []);
      setCitationCheck(data.citationCheck ?? null);
      setStep('complete');
      toast.success('Paper processed successfully!');
    } catch (err: any) {
      console.error('Processing error:', err);
      setStep('error');
      toast.error(err.message || 'Failed to process paper');
    }
  }, []);

  const processUrl = useCallback(async (url: string) => {
    try {
      setStep('uploading');
      setSummaries({});
      setInsights([]);
      setChatMessages([]);
      setConfidenceScore(null);
      setTrace([]);
      setCitationCheck(null);

      setStep('extracting');

      const { data, error } = await supabase.functions.invoke('agent-orchestrator', {
        body: { mode: 'paper_analysis', url },
      });

      if (error) throw error;
      if (data.error) throw new Error(data.error);

      setPaperData(data.paperData);
      setSummaries(data.summaries);
      setInsights(data.insights || []);
      setConfidenceScore(data.confidenceScore ?? null);
      setTrace(data.trace || []);
      setCitationCheck(data.citationCheck ?? null);
      setStep('complete');
      toast.success('Paper processed successfully!');
    } catch (err: any) {
      console.error('Processing error:', err);
      setStep('error');
      toast.error(err.message || 'Failed to process paper');
    }
  }, []);

  const searchLiterature = useCallback(async (query: string) => {
    setIsSearchingLit(true);
    setLiterature(null);
    try {
      const { data, error } = await supabase.functions.invoke('agent-orchestrator', {
        body: { mode: 'literature_search', query },
      });
      if (error) throw error;
      if (data.error) throw new Error(data.error);
      setLiterature({ results: data.results || [], brief: data.brief || '', query });
      setTrace(data.trace || []);
      toast.success(`Found ${data.results?.length || 0} papers`);
    } catch (err: any) {
      console.error('Literature search error:', err);
      toast.error(err.message || 'Search failed');
    } finally {
      setIsSearchingLit(false);
    }
  }, []);

  const chatWithPaper = useCallback(async (message: string) => {
    if (!paperData) return;
    
    const userMsg: ChatMessage = { role: 'user', content: message };
    setChatMessages(prev => [...prev, userMsg]);
    setIsChatLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('chat-with-paper', {
        body: {
          message,
          paperText: paperData.fullText.slice(0, 12000),
          history: chatMessages.slice(-6),
        },
      });

      if (error) throw error;

      const assistantMsg: ChatMessage = { role: 'assistant', content: data.reply };
      setChatMessages(prev => [...prev, assistantMsg]);
    } catch (err: any) {
      console.error('Chat error:', err);
      toast.error('Failed to get response');
    } finally {
      setIsChatLoading(false);
    }
  }, [paperData, chatMessages]);

  const reset = useCallback(() => {
    setPaperData(null);
    setSummaries({});
    setInsights([]);
    setStep('idle');
    setChatMessages([]);
    setIsChatLoading(false);
    setConfidenceScore(null);
    setTrace([]);
    setCitationCheck(null);
    setLiterature(null);
  }, []);

  return {
    paperData,
    summaries,
    insights,
    step,
    chatMessages,
    isChatLoading,
    confidenceScore,
    trace,
    citationCheck,
    literature,
    isSearchingLit,
    processFile,
    processUrl,
    chatWithPaper,
    searchLiterature,
    reset,
  };
}
