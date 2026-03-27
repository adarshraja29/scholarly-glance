import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { UploadPanel } from '@/components/UploadPanel';
import { TextViewer } from '@/components/TextViewer';
import { SummariesPanel } from '@/components/SummariesPanel';
import { InsightsPanel } from '@/components/InsightsPanel';
import { ChatPanel } from '@/components/ChatPanel';
import { usePaperProcessor } from '@/hooks/usePaperProcessor';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FileText, Sparkles, Lightbulb, MessageCircle } from 'lucide-react';

const Index = () => {
  const {
    paperData,
    summaries,
    insights,
    step,
    chatMessages,
    isChatLoading,
    confidenceScore,
    processFile,
    processUrl,
    chatWithPaper,
    reset,
  } = usePaperProcessor();

  const hasResult = step === 'complete' && !!paperData;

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
                Understand any paper in <span className="text-gradient-primary">seconds</span>
              </h2>
              <p className="text-muted-foreground text-base">
                Upload a research paper and get intelligent, multi-level summaries powered by AI.
                Extract key insights, methods, and findings instantly.
              </p>
            </motion.div>
            <UploadPanel step={step} onFileUpload={processFile} onUrlSubmit={processUrl} />
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4 }}
          >
            {/* Desktop layout */}
            <div className="hidden lg:grid lg:grid-cols-12 gap-6 h-[calc(100vh-120px)]">
              <div className="col-span-4 bg-card rounded-xl border border-border p-4 overflow-hidden">
                <TextViewer paper={paperData} />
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
                <TabsList className="w-full grid grid-cols-4 mb-4">
                  <TabsTrigger value="text" className="text-xs gap-1"><FileText className="w-3.5 h-3.5" />Text</TabsTrigger>
                  <TabsTrigger value="summaries" className="text-xs gap-1"><Sparkles className="w-3.5 h-3.5" />Summaries</TabsTrigger>
                  <TabsTrigger value="insights" className="text-xs gap-1"><Lightbulb className="w-3.5 h-3.5" />Insights</TabsTrigger>
                  <TabsTrigger value="chat" className="text-xs gap-1"><MessageCircle className="w-3.5 h-3.5" />Chat</TabsTrigger>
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
              </Tabs>
            </div>
          </motion.div>
        )}
      </main>
    </div>
  );
};

export default Index;
