-- Papers table: stores each processed paper
CREATE TABLE public.papers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL DEFAULT 'Untitled Paper',
  authors TEXT[] NOT NULL DEFAULT '{}',
  source_type TEXT NOT NULL DEFAULT 'pdf', -- 'pdf' | 'arxiv' | 'doi' | 'url'
  source_ref TEXT, -- filename or URL
  full_text TEXT NOT NULL DEFAULT '',
  sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  summaries JSONB NOT NULL DEFAULT '{}'::jsonb,
  insights JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence_score NUMERIC(4,3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Agent runs table: stores every step the agent took
CREATE TABLE public.agent_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  paper_id UUID REFERENCES public.papers(id) ON DELETE CASCADE,
  goal TEXT NOT NULL DEFAULT '',
  trace JSONB NOT NULL DEFAULT '[]'::jsonb, -- array of {type, content, tool, args, result, ts}
  final_output JSONB,
  total_tool_calls INT NOT NULL DEFAULT 0,
  total_tokens INT NOT NULL DEFAULT 0,
  duration_ms INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'running', -- 'running' | 'success' | 'error'
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.papers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;

-- Public access policies (demo mode, no auth)
CREATE POLICY "Public can read papers" ON public.papers FOR SELECT USING (true);
CREATE POLICY "Public can insert papers" ON public.papers FOR INSERT WITH CHECK (true);
CREATE POLICY "Public can update papers" ON public.papers FOR UPDATE USING (true);
CREATE POLICY "Public can delete papers" ON public.papers FOR DELETE USING (true);

CREATE POLICY "Public can read agent_runs" ON public.agent_runs FOR SELECT USING (true);
CREATE POLICY "Public can insert agent_runs" ON public.agent_runs FOR INSERT WITH CHECK (true);
CREATE POLICY "Public can update agent_runs" ON public.agent_runs FOR UPDATE USING (true);
CREATE POLICY "Public can delete agent_runs" ON public.agent_runs FOR DELETE USING (true);

-- Auto-update updated_at on papers
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_papers_updated_at
BEFORE UPDATE ON public.papers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Indexes
CREATE INDEX idx_papers_created_at ON public.papers(created_at DESC);
CREATE INDEX idx_agent_runs_paper_id ON public.agent_runs(paper_id);
CREATE INDEX idx_agent_runs_created_at ON public.agent_runs(created_at DESC);