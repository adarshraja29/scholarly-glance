import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { UploadPanel } from '@/components/UploadPanel';
import { TextViewer } from '@/components/TextViewer';
import { SummariesPanel } from '@/components/SummariesPanel';
import { InsightsPanel } from '@/components/InsightsPanel';
import { ChatPanel } from '@/components/ChatPanel';
import { AgentTracePanel } from '@/components/AgentTracePanel';
import { LiteratureSearchPanel } from '@/components/LiteratureSearchPanel';
import { usePaperProcessor } from '@/hooks/usePaperProcessor';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileText, Sparkles, Lightbulb, MessageCircle, Brain, BookOpen } from 'lucide-react';
import { useState } from 'react';

const Index = () => {
  const {
    paperData,
    summaries,
    insights,
    step,
    chatMessages,
    isChatLoading,
    confidenceScore,
    trace,
    literature,
    isSearchingLit,
    processFile,
    processUrl,
    chatWithPaper,
    searchLiterature,
    reset,
  } = usePaperProcessor();

  const hasResult = step === 'complete' && !!paperData;
  const [landingTab, setLandingTab] = useState<'analyze' | 'search'>('analyze');

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header hasResult={hasResult} onReset={reset} />

      <main className="flex-1 p-6">
        {!hasResult ? (
          <div className="flex flex-col items-center justify-center min-h-[70vh] space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center space-y-3 max-w-lg"
            >
              <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight">
                A tool-using <span className="text-gradient-primary">LLM agent</span> for scientific literature
              </h2>
              <p className="text-muted-foreground text-base">
                Planner → Retriever → Summarizer → Verifier. Watch the agent autonomously call tools to fetch, segment, summarize, and fact-check papers.
              </p>
            </motion.div>
            <Tabs value={landingTab} onValueChange={(v) => setLandingTab(v as any)} className="w-full max-w-2xl">
              <TabsList className="grid grid-cols-2 w-full mb-6">
                <TabsTrigger value="analyze" className="gap-2"><FileText className="w-4 h-4" />Analyze a paper</TabsTrigger>
                <TabsTrigger value="search" className="gap-2"><BookOpen className="w-4 h-4" />Search literature</TabsTrigger>
              </TabsList>
              <TabsContent value="analyze">
                <UploadPanel step={step} onFileUpload={processFile} onUrlSubmit={processUrl} />
                {trace.length > 0 && step !== 'complete' && (
                  <div className="mt-6 bg-card rounded-xl border border-border p-4 max-h-72">
                    <AgentTracePanel trace={trace} />
                  </div>
                )}
              </TabsContent>
              <TabsContent value="search">
                <LiteratureSearchPanel
                  results={literature?.results || []}
                  brief={literature?.brief || ''}
                  query={literature?.query}
                  isLoading={isSearchingLit}
                  onSearch={searchLiterature}
                />
                {trace.length > 0 && (
                  <div className="mt-6 bg-card rounded-xl border border-border p-4 max-h-64">
                    <AgentTracePanel trace={trace} />
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
          >
            {/* Desktop layout */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 h-[calc(100vh-120px)]">
              <div className="col-span-4 flex flex-col gap-4 overflow-hidden">
                <div className="h-[55%] bg-card rounded-xl border border-border p-4 overflow-hidden">
                  <TextViewer paper={paperData} />
                </div>
                <div className="flex-1 bg-card rounded-xl border border-border p-4 overflow-hidden min-h-0">
                  <AgentTracePanel trace={trace} />
                </div>
              </div>
              <div className="col-span-4 bg-card rounded-xl border border-border p-4 overflow-hidden">
                <SummariesPanel summaries={summaries} confidenceScore={confidenceScore} />
              </div>
              <div className="col-span-4 flex flex-col gap-6 overflow-hidden">
                <div className="flex-1 bg-card rounded-xl border border-border p-4 overflow-hidden min-h-0">
                  <InsightsPanel insights={insights} />
                </div>
                <div className="h-[45%] bg-card rounded-xl border border-border p-4 overflow-hidden">
                  <ChatPanel messages={chatMessages} isLoading={isChatLoading} onSendMessage={chatWithPaper} />
                </div>
              </div>
            </div>

            {/* Mobile/tablet layout */}
            <div className="lg:hidden">
              <Tabs defaultValue="summaries">
                <TabsList className="w-full grid grid-cols-5 mb-4">
                  <TabsTrigger value="text" className="text-xs gap-1"><FileText className="w-3.5 h-3.5" />Text</TabsTrigger>
                  <TabsTrigger value="summaries" className="text-xs gap-1"><Sparkles className="w-3.5 h-3.5" />Summaries</TabsTrigger>
                  <TabsTrigger value="insights" className="text-xs gap-1"><Lightbulb className="w-3.5 h-3.5" />Insights</TabsTrigger>
                  <TabsTrigger value="chat" className="text-xs gap-1"><MessageCircle className="w-3.5 h-3.5" />Chat</TabsTrigger>
                  <TabsTrigger value="agent" className="text-xs gap-1"><Brain className="w-3.5 h-3.5" />Agent</TabsTrigger>
                </TabsList>
                <TabsContent value="text" className="bg-card rounded-xl border border-border p-4">
                  <TextViewer paper={paperData} />
                </TabsContent>
                <TabsContent value="summaries" className="bg-card rounded-xl border border-border p-4">
                  <SummariesPanel summaries={summaries} confidenceScore={confidenceScore} />
                </TabsContent>
                <TabsContent value="insights" className="bg-card rounded-xl border border-border p-4">
                  <InsightsPanel insights={insights} />
                </TabsContent>
                <TabsContent value="chat" className="bg-card rounded-xl border border-border p-4 min-h-[60vh]">
                  <ChatPanel messages={chatMessages} isLoading={isChatLoading} onSendMessage={chatWithPaper} />
                </TabsContent>
                <TabsContent value="agent" className="bg-card rounded-xl border border-border p-4 min-h-[60vh]">
                  <AgentTracePanel trace={trace} />
                </TabsContent>
              </Tabs>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
};

export default Index;
