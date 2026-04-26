export interface PaperSection {
  title: string;
  content: string;
  type: 'abstract' | 'introduction' | 'methods' | 'results' | 'discussion' | 'conclusion' | 'other';
}

export interface PaperData {
  title: string;
  authors: string[];
  fullText: string;
  sections: PaperSection[];
}

export interface TldrSummary {
  text: string;
}

export interface BulletSummary {
  contributions: string[];
  methods: string[];
  results: string[];
  applications: string[];
}

export interface SectionSummary {
  sectionTitle: string;
  summary: string;
}

export interface KeyInsight {
  type: 'method' | 'dataset' | 'finding' | 'term';
  value: string;
  context?: string;
}

export interface Summaries {
  tldr?: TldrSummary;
  bullets?: BulletSummary;
  sections?: SectionSummary[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type SummaryType = 'tldr' | 'bullets' | 'sections';
export type ProcessingStep = 'idle' | 'uploading' | 'extracting' | 'segmenting' | 'summarizing' | 'complete' | 'error';

export type TraceEvent =
  | { kind: 'thought'; agent: string; text: string; ts: number }
  | { kind: 'tool_call'; agent: string; tool: string; args: any; ts: number }
  | { kind: 'tool_result'; agent: string; tool: string; success: boolean; preview: string; ts: number }
  | { kind: 'final'; agent: string; text: string; ts: number };

export interface CitationCheck {
  supported: boolean;
  confidence: number;
  evidence: string;
  explanation: string;
}

export interface LiteratureResult {
  title: string;
  authors: string[];
  year: number | null;
  abstract: string;
  url: string;
  venue: string;
}
