import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  extract_pdf_text,
  fetch_pdf_from_url,
  fetch_arxiv_paper,
  fetch_doi_metadata,
  search_literature,
  segment_sections,
  extract_entities,
  generate_tldr,
  generate_bullets,
  verify_claims,
  verify_citation,
  search_paper,
} from "../_shared/tools.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") || "";
const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

type TraceEvent =
  | { kind: "thought"; agent: string; text: string; ts: number }
  | { kind: "tool_call"; agent: string; tool: string; args: any; ts: number }
  | { kind: "tool_result"; agent: string; tool: string; success: boolean; preview: string; ts: number }
  | { kind: "final"; agent: string; text: string; ts: number };

function preview(v: any, n = 220): string {
  try {
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return s.length > n ? s.slice(0, n) + "…" : s;
  } catch { return String(v).slice(0, n); }
}

async function callLLM(messages: any[], opts: { tools?: any[]; tool_choice?: any; temperature?: number } = {}) {
  const resp = await fetch(AI_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages,
      temperature: opts.temperature ?? 0.2,
      ...(opts.tools ? { tools: opts.tools } : {}),
      ...(opts.tool_choice ? { tool_choice: opts.tool_choice } : {}),
    }),
  });
  if (!resp.ok) throw new Error(`AI ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
  return await resp.json();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const { mode, pdfBase64, url, query } = await req.json();
  const trace: TraceEvent[] = [];
  const t0 = Date.now();
  const log = (e: any) => trace.push({ ...e, ts: Date.now() - t0 } as TraceEvent);

  try {
    // ============ MODE: literature_search (multi-agent) ============
    if (mode === "literature_search") {
      log({ kind: "thought", agent: "Planner", text: `Goal: find recent papers about "${query}" and synthesize a brief.` });

      log({ kind: "tool_call", agent: "Retriever", tool: "search_literature", args: { query, limit: 5 } });
      const lit = await search_literature({ query, limit: 5 });
      log({ kind: "tool_result", agent: "Retriever", tool: "search_literature", success: lit.success, preview: preview(lit.data ?? lit.error) });
      if (!lit.success) {
        log({ kind: "final", agent: "Planner", text: `Search failed: ${lit.error}` });
        return new Response(JSON.stringify({
          mode, results: [], brief: "", error: lit.error, trace, durationMs: Date.now() - t0,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      log({ kind: "thought", agent: "Summarizer", text: `Synthesizing ${lit.data!.results.length} abstracts into a brief.` });
      const corpus = lit.data!.results
        .map((r, i) => `[${i + 1}] ${r.title} (${r.year ?? "n.d."})\n${r.abstract || "(no abstract)"}\n`)
        .join("\n");
      const synth = await callLLM(
        [
          { role: "system", content: "You are a research literature synthesizer. Write a concise 6-10 sentence brief covering the main themes, methods, and open questions across the provided abstracts. Cite [1], [2] etc." },
          { role: "user", content: `Topic: ${query}\n\n${corpus}` },
        ],
        { temperature: 0.3 }
      );
      const brief = synth.choices?.[0]?.message?.content || "";
      log({ kind: "final", agent: "Summarizer", text: `Brief generated (${brief.length} chars).` });

      return new Response(JSON.stringify({
        mode,
        results: lit.data!.results,
        brief,
        trace,
        durationMs: Date.now() - t0,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ============ MODE: paper_analysis (multi-agent ReAct) ============
    log({ kind: "thought", agent: "Planner", text: pdfBase64 ? "PDF uploaded → extract text, then segment, summarize, verify." : `URL provided → fetch PDF, then segment, summarize, verify.` });

    // ---- Retriever Agent: get text ----
    let paperText = "";
    if (pdfBase64) {
      log({ kind: "tool_call", agent: "Retriever", tool: "extract_pdf_text", args: { sizeKB: Math.round(pdfBase64.length * 0.75 / 1024) } });
      const r = await extract_pdf_text({ pdfBase64 });
      log({ kind: "tool_result", agent: "Retriever", tool: "extract_pdf_text", success: r.success, preview: preview(r.success ? `${r.data!.chars} chars` : r.error) });
      if (!r.success) throw new Error(r.error);
      paperText = r.data!.text;
    } else if (url) {
      const isArxiv = /arxiv\.org/i.test(url);
      const isDoi = /doi\.org|^10\./i.test(url);
      if (isDoi) {
        log({ kind: "tool_call", agent: "Retriever", tool: "fetch_doi_metadata", args: { doi: url } });
        const r = await fetch_doi_metadata({ doi: url });
        log({ kind: "tool_result", agent: "Retriever", tool: "fetch_doi_metadata", success: r.success, preview: preview(r.data ?? r.error) });
        if (r.success) paperText = r.data!.text;
      }
      if (!paperText) {
        log({ kind: "tool_call", agent: "Retriever", tool: "fetch_pdf_from_url", args: { url } });
        const r = await fetch_pdf_from_url({ url });
        log({ kind: "tool_result", agent: "Retriever", tool: "fetch_pdf_from_url", success: r.success, preview: preview(r.success ? `${r.data!.chars} chars` : r.error) });
        if (r.success) paperText = r.data!.text;
        else if (isArxiv) {
          log({ kind: "thought", agent: "Retriever", text: "PDF fetch failed, falling back to arXiv abstract." });
          log({ kind: "tool_call", agent: "Retriever", tool: "fetch_arxiv_paper", args: { url } });
          const r2 = await fetch_arxiv_paper({ url });
          log({ kind: "tool_result", agent: "Retriever", tool: "fetch_arxiv_paper", success: r2.success, preview: preview(r2.data ?? r2.error) });
          if (!r2.success) throw new Error(r2.error);
          paperText = r2.data!.text;
        } else throw new Error(r.error);
      }
    } else {
      throw new Error("Provide pdfBase64 or url");
    }

    // ---- Summarizer Agent: parallel summaries ----
    log({ kind: "thought", agent: "Summarizer", text: "Running segmentation, TL;DR, bullets, and entity extraction in parallel." });
    const [segR, tldrR, bulletsR, entR] = await Promise.all([
      (async () => { log({ kind: "tool_call", agent: "Summarizer", tool: "segment_sections", args: { chars: paperText.length } }); const r = await segment_sections({ text: paperText }); log({ kind: "tool_result", agent: "Summarizer", tool: "segment_sections", success: r.success, preview: preview(r.success ? `${r.data?.sections?.length ?? 0} sections` : r.error) }); return r; })(),
      (async () => { log({ kind: "tool_call", agent: "Summarizer", tool: "generate_tldr", args: {} }); const r = await generate_tldr({ text: paperText }); log({ kind: "tool_result", agent: "Summarizer", tool: "generate_tldr", success: r.success, preview: preview(r.data ?? r.error) }); return r; })(),
      (async () => { log({ kind: "tool_call", agent: "Summarizer", tool: "generate_bullets", args: {} }); const r = await generate_bullets({ text: paperText }); log({ kind: "tool_result", agent: "Summarizer", tool: "generate_bullets", success: r.success, preview: preview(r.data ?? r.error) }); return r; })(),
      (async () => { log({ kind: "tool_call", agent: "Summarizer", tool: "extract_entities", args: {} }); const r = await extract_entities({ text: paperText }); log({ kind: "tool_result", agent: "Summarizer", tool: "extract_entities", success: r.success, preview: preview(r.success ? `${r.data?.insights?.length ?? 0} insights` : r.error) }); return r; })(),
    ]);

    const seg = segR.success ? segR.data : { title: "Untitled", authors: [], sections: [] };
    const tldr = tldrR.success ? tldrR.data!.text : "";
    const bullets = bulletsR.success ? bulletsR.data : { contributions: [], methods: [], results: [], applications: [] };
    const insights = entR.success ? entR.data?.insights ?? [] : [];

    // ---- Verifier Agent: chain-of-thought check ----
    log({ kind: "thought", agent: "Verifier", text: "Cross-checking TL;DR against source (faithfulness) and one key result claim (citation)." });
    log({ kind: "tool_call", agent: "Verifier", tool: "verify_claims", args: {} });
    const ver = await verify_claims({ sourceText: paperText, summary: tldr });
    log({ kind: "tool_result", agent: "Verifier", tool: "verify_claims", success: ver.success, preview: preview(ver.data ?? ver.error) });

    let citationCheck: any = null;
    const firstResult = (bullets as any)?.results?.[0];
    if (firstResult) {
      log({ kind: "tool_call", agent: "Verifier", tool: "verify_citation", args: { claim: preview(firstResult, 80) } });
      const cv = await verify_citation({ claim: firstResult, sourceText: paperText });
      log({ kind: "tool_result", agent: "Verifier", tool: "verify_citation", success: cv.success, preview: preview(cv.data ?? cv.error) });
      if (cv.success) citationCheck = cv.data;
    }

    // ---- Per-section summaries (top 4 to keep cost bounded) ----
    const sectionSummaries = (seg?.sections || []).slice(0, 4).map((s: any) => ({
      sectionTitle: s.title,
      summary: s.content.slice(0, 280) + (s.content.length > 280 ? "…" : ""),
    }));

    log({ kind: "final", agent: "Planner", text: `Analysis complete. ${trace.filter((t) => t.kind === "tool_call").length} tool calls.` });

    const paperData = {
      title: seg?.title || "Untitled",
      authors: seg?.authors || [],
      fullText: paperText,
      sections: seg?.sections || [],
    };
    const summaries = { tldr: { text: tldr }, bullets, sections: sectionSummaries };
    const confidenceScore = ver.success ? ver.data!.score : null;

    return new Response(JSON.stringify({
      mode: "paper_analysis",
      paperData,
      summaries,
      insights,
      confidenceScore,
      citationCheck,
      trace,
      durationMs: Date.now() - t0,
      totalToolCalls: trace.filter((t) => t.kind === "tool_call").length,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    log({ kind: "final", agent: "Planner", text: `ERROR: ${e instanceof Error ? e.message : "unknown"}` });
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Agent failed", trace, durationMs: Date.now() - t0 }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});