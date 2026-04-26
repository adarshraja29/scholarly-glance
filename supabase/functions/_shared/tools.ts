// Shared toolbox for the PaperLens AI Agent.
// Each tool returns { success, data, error } so the agent can self-correct.

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") || "";
const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

export type ToolResult<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};

async function callLLM(
  messages: Array<{ role: string; content: string }>,
  opts?: { tools?: any[]; tool_choice?: any; temperature?: number; model?: string }
): Promise<any> {
  const body: any = {
    model: opts?.model ?? "google/gemini-3-flash-preview",
    messages,
    temperature: opts?.temperature ?? 0.2,
  };
  if (opts?.tools) body.tools = opts.tools;
  if (opts?.tool_choice) body.tool_choice = opts.tool_choice;

  const resp = await fetch(AI_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`AI call failed (${resp.status}): ${text.slice(0, 200)}`);
  }
  return await resp.json();
}

// ---------- Tool 1: extract_pdf_text ----------
// Naive regex extractor — fast but only works for simple uncompressed PDFs.
function extract_pdf_text_native(pdfBase64: string): ToolResult<{ text: string; chars: number }> {
  try {
    const pdfBytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
    const decoder = new TextDecoder("latin1");
    const raw = decoder.decode(pdfBytes);
    const text: string[] = [];

    const btEtRegex = /BT\s([\s\S]*?)ET/g;
    let m;
    while ((m = btEtRegex.exec(raw)) !== null) {
      const block = m[1];
      const tj = /\(([^)]*)\)\s*Tj/g;
      let mm;
      while ((mm = tj.exec(block)) !== null) text.push(mm[1]);
      const tjArr = /\[([^\]]*)\]\s*TJ/g;
      let am;
      while ((am = tjArr.exec(block)) !== null) {
        const items = am[1];
        const sr = /\(([^)]*)\)/g;
        let sm;
        while ((sm = sr.exec(items)) !== null) text.push(sm[1]);
      }
    }

    const result = text.join(" ").replace(/\\n/g, "\n").replace(/\\r/g, "").replace(/\s+/g, " ").trim();
    return { success: true, data: { text: result, chars: result.length } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "PDF parse failed" };
  }
}

// Vision/document extraction via Gemini (handles scanned, compressed, and complex PDFs).
async function extract_pdf_text_vision(pdfBase64: string): Promise<ToolResult<{ text: string; chars: number }>> {
  try {
    const resp = await fetch(AI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extract ALL readable text from this research paper PDF. Preserve section headings (Abstract, Introduction, Methods, Results, Discussion, Conclusion, References) on their own lines. Include the FULL body text of every section, not just the abstract. Return only the extracted text, no commentary.",
              },
              {
                type: "file",
                file: { filename: "paper.pdf", file_data: `data:application/pdf;base64,${pdfBase64}` },
              },
            ],
          },
        ],
        temperature: 0,
      }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      return { success: false, error: `Vision extraction failed (${resp.status}): ${t.slice(0, 200)}` };
    }
    const json = await resp.json();
    const text: string = json?.choices?.[0]?.message?.content?.toString().trim() || "";
    if (text.length < 200) return { success: false, error: "Vision extraction returned too little text" };
    return { success: true, data: { text, chars: text.length } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Vision extraction crashed" };
  }
}

export async function extract_pdf_text(args: { pdfBase64: string }): Promise<ToolResult<{ text: string; chars: number; method?: string }>> {
  // Try fast native first.
  const native = extract_pdf_text_native(args.pdfBase64);
  const nativeText = native.success ? native.data!.text : "";
  const letters = (nativeText.match(/[A-Za-z]/g) || []).length;
  const goodNative = nativeText.length > 1500 && letters > 800;

  if (goodNative) {
    return { success: true, data: { text: nativeText, chars: nativeText.length, method: "native" } };
  }

  // Fallback: Gemini vision/document understanding.
  const vision = await extract_pdf_text_vision(args.pdfBase64);
  if (vision.success) {
    return { success: true, data: { ...vision.data!, method: "vision" } };
  }

  // Last resort: return whatever native got, if anything.
  if (nativeText.length >= 50) {
    return { success: true, data: { text: nativeText, chars: nativeText.length, method: "native-poor" } };
  }
  return { success: false, error: vision.error || native.error || "PDF extraction failed" };
}

// ---------- Tool 2: fetch_arxiv_paper ----------
export async function fetch_arxiv_paper(args: { url: string }): Promise<ToolResult<{ text: string; arxivId: string }>> {
  try {
    const idMatch = args.url.match(/(\d{4}\.\d{4,5})/);
    if (!idMatch) return { success: false, error: "Could not extract arXiv ID from URL" };
    const arxivId = idMatch[1];
    const resp = await fetch(`https://arxiv.org/abs/${arxivId}`, {
      headers: { "User-Agent": "PaperLens/1.0" },
    });
    if (!resp.ok) return { success: false, error: `arXiv returned ${resp.status}` };
    const html = await resp.text();
    const text = stripHtml(html);
    return { success: true, data: { text: `Source: ${args.url}\n\n${text}`, arxivId } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "arXiv fetch failed" };
  }
}

// ---------- Tool 2b: fetch_pdf_from_url (autonomous PDF fetch from any URL) ----------
export async function fetch_pdf_from_url(args: { url: string }): Promise<ToolResult<{ text: string; chars: number; source: string }>> {
  try {
    let url = args.url.trim();
    // Normalize arXiv abs → pdf
    const arxivAbs = url.match(/arxiv\.org\/abs\/([\w.\/-]+)/i);
    if (arxivAbs) url = `https://arxiv.org/pdf/${arxivAbs[1]}.pdf`;

    const resp = await fetch(url, {
      headers: { "User-Agent": "PaperLens/1.0", Accept: "application/pdf,*/*" },
      redirect: "follow",
    });
    if (!resp.ok) return { success: false, error: `Fetch failed (${resp.status})` };
    const ct = resp.headers.get("content-type") || "";
    const buf = new Uint8Array(await resp.arrayBuffer());

    const looksPdf = ct.includes("pdf") || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46);
    if (looksPdf) {
      // base64 then reuse extractor
      let bin = "";
      for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
      const b64 = btoa(bin);
      const extracted = await extract_pdf_text({ pdfBase64: b64 });
      if (!extracted.success) return { success: false, error: extracted.error };
      return { success: true, data: { text: `Source: ${url}\n\n${extracted.data!.text}`, chars: extracted.data!.chars, source: url } };
    }
    // Fallback: HTML strip
    const html = new TextDecoder().decode(buf);
    const text = stripHtml(html);
    return { success: true, data: { text: `Source: ${url}\n\n${text}`, chars: text.length, source: url } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "URL fetch failed" };
  }
}

// ---------- Tool 2c: search_literature (Semantic Scholar) ----------
export async function search_literature(args: { query: string; limit?: number }): Promise<ToolResult<{ results: Array<{ title: string; authors: string[]; year: number | null; abstract: string; url: string; venue: string }> }>> {
  try {
    const limit = Math.min(args.limit ?? 5, 10);
    const u = new URL("https://api.semanticscholar.org/graph/v1/paper/search");
    u.searchParams.set("query", args.query);
    u.searchParams.set("limit", String(limit));
    u.searchParams.set("fields", "title,authors,year,abstract,url,venue,externalIds");

    // Retry Semantic Scholar with exponential backoff on 429/5xx
    let lastStatus = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      const resp = await fetch(u.toString(), { headers: { "User-Agent": "PaperLens/1.0 (mailto:demo@paperlens.app)" } });
      lastStatus = resp.status;
      if (resp.ok) {
        const json = await resp.json();
        const results = (json.data || []).map((p: any) => ({
          title: p.title || "Untitled",
          authors: (p.authors || []).map((a: any) => a.name).filter(Boolean),
          year: p.year ?? null,
          abstract: p.abstract || "",
          url: p.url || (p.externalIds?.DOI ? `https://doi.org/${p.externalIds.DOI}` : ""),
          venue: p.venue || "",
        }));
        return { success: true, data: { results } };
      }
      if (resp.status !== 429 && resp.status < 500) break;
      await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
    }

    // Fallback: arXiv API (no rate-limit issues, free, no key)
    try {
      const arxivUrl = `http://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(args.query)}&start=0&max_results=${limit}&sortBy=submittedDate&sortOrder=descending`;
      const r = await fetch(arxivUrl, { headers: { "User-Agent": "PaperLens/1.0" } });
      if (r.ok) {
        const xml = await r.text();
        const entries = xml.split("<entry>").slice(1);
        const results = entries.map((e) => {
          const get = (tag: string) => {
            const m = e.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
            return m ? m[1].replace(/\s+/g, " ").trim() : "";
          };
          const authors = [...e.matchAll(/<name>([\s\S]*?)<\/name>/g)].map((m) => m[1].trim());
          const link = e.match(/<id>([\s\S]*?)<\/id>/)?.[1].trim() || "";
          const published = get("published");
          return {
            title: get("title"),
            authors,
            year: published ? parseInt(published.slice(0, 4)) : null,
            abstract: get("summary"),
            url: link,
            venue: "arXiv",
          };
        });
        if (results.length > 0) return { success: true, data: { results } };
      }
    } catch (_) { /* ignore, fall through */ }

    return { success: false, error: `Semantic Scholar returned ${lastStatus} and arXiv fallback found no results. Try again in a moment.` };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Literature search failed" };
  }
}

// ---------- Tool 9b: verify_citation (cross-check facts against source) ----------
export async function verify_citation(args: { claim: string; sourceText: string }): Promise<ToolResult<{ supported: boolean; confidence: number; evidence: string; explanation: string }>> {
  try {
    // Retrieve top evidence chunks via local search
    const retrieved = search_paper({ text: args.sourceText, query: args.claim, topK: 3 });
    const evidenceChunks = retrieved.success ? retrieved.data!.chunks.map((c) => c.text).join("\n---\n") : args.sourceText.slice(0, 4000);

    const ai = await callLLM(
      [
        { role: "system", content: "You are a citation verification agent. Decide if a claim is supported by the provided source evidence. Be strict: if the evidence does not directly support the claim, mark supported=false." },
        { role: "user", content: `CLAIM:\n${args.claim}\n\nEVIDENCE:\n${evidenceChunks}` },
      ],
      {
        tools: [{
          type: "function",
          function: {
            name: "return_verification",
            parameters: {
              type: "object",
              properties: {
                supported: { type: "boolean" },
                confidence: { type: "number" },
                evidence: { type: "string", description: "Quoted evidence from source supporting/refuting the claim" },
                explanation: { type: "string" },
              },
              required: ["supported", "confidence", "evidence", "explanation"],
            },
          },
        }],
        tool_choice: { type: "function", function: { name: "return_verification" } },
        temperature: 0,
      }
    );
    const tc = ai.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc) return { success: false, error: "No tool call returned" };
    const data = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments) : tc.function.arguments;
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Verify citation failed" };
  }
}

// ---------- Tool 3: fetch_doi_metadata ----------
export async function fetch_doi_metadata(args: { doi: string }): Promise<ToolResult<{ text: string }>> {
  try {
    const doi = args.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
    const resp = await fetch(`https://api.crossref.org/works/${doi}`, {
      headers: { "User-Agent": "PaperLens/1.0 (mailto:demo@paperlens.app)" },
    });
    if (!resp.ok) return { success: false, error: `Crossref returned ${resp.status}` };
    const json = await resp.json();
    const w = json.message;
    const title = w.title?.[0] || "Untitled";
    const abstract = (w.abstract || "").replace(/<[^>]+>/g, " ").trim();
    const authors = (w.author || []).map((a: any) => `${a.given || ""} ${a.family || ""}`.trim()).join(", ");
    const text = `Title: ${title}\nAuthors: ${authors}\nDOI: ${doi}\n\nAbstract:\n${abstract}`;
    return { success: true, data: { text } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "DOI fetch failed" };
  }
}

// ---------- Tool 4: segment_sections ----------
export async function segment_sections(args: { text: string }): Promise<ToolResult<any>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "You segment academic paper text into logical sections. Return clean section titles and content." },
        { role: "user", content: `Segment this paper into sections:\n\n${args.text.slice(0, 25000)}` },
      ],
      {
        tools: [
          {
            type: "function",
            function: {
              name: "return_sections",
              parameters: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  authors: { type: "array", items: { type: "string" } },
                  sections: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        title: { type: "string" },
                        content: { type: "string" },
                        type: { type: "string", enum: ["abstract", "introduction", "methods", "results", "discussion", "conclusion", "other"] },
                      },
                      required: ["title", "content", "type"],
                    },
                  },
                },
                required: ["title", "authors", "sections"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_sections" } },
        temperature: 0.1,
      }
    );
    const tc = ai.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc) return { success: false, error: "No tool call returned" };
    const data = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments) : tc.function.arguments;
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Segmentation failed" };
  }
}

// ---------- Tool 5: summarize_section ----------
export async function summarize_section(args: { sectionTitle: string; sectionText: string }): Promise<ToolResult<{ summary: string }>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "Summarize a single paper section in 2-4 concise sentences. Preserve numbers and exact claims." },
        { role: "user", content: `Section: ${args.sectionTitle}\n\n${args.sectionText.slice(0, 4000)}` },
      ],
      { temperature: 0.2 }
    );
    return { success: true, data: { summary: ai.choices?.[0]?.message?.content || "" } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Summarize failed" };
  }
}

// ---------- Tool 6: extract_entities ----------
export async function extract_entities(args: { text: string }): Promise<ToolResult<any>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "Extract methods, datasets, key findings, and key terms from a research paper." },
        { role: "user", content: `Extract entities from:\n\n${args.text.slice(0, 15000)}` },
      ],
      {
        tools: [
          {
            type: "function",
            function: {
              name: "return_entities",
              parameters: {
                type: "object",
                properties: {
                  insights: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        type: { type: "string", enum: ["method", "dataset", "finding", "term"] },
                        value: { type: "string" },
                        context: { type: "string" },
                      },
                      required: ["type", "value", "context"],
                    },
                  },
                },
                required: ["insights"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_entities" } },
        temperature: 0.1,
      }
    );
    const tc = ai.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc) return { success: false, error: "No tool call returned" };
    const data = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments) : tc.function.arguments;
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Entity extraction failed" };
  }
}

// ---------- Tool 7: generate_tldr ----------
export async function generate_tldr(args: { text: string }): Promise<ToolResult<{ text: string }>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "Write a 5-7 line TL;DR summary of an academic paper. Plain language, preserve key numbers and claims." },
        { role: "user", content: `Paper:\n\n${args.text.slice(0, 12000)}` },
      ],
      { temperature: 0.3 }
    );
    return { success: true, data: { text: ai.choices?.[0]?.message?.content || "" } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "TL;DR failed" };
  }
}

// ---------- Tool 8: generate_bullets ----------
export async function generate_bullets(args: { text: string }): Promise<ToolResult<any>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "Extract structured bullet-point summary from a paper." },
        { role: "user", content: `Paper:\n\n${args.text.slice(0, 12000)}` },
      ],
      {
        tools: [
          {
            type: "function",
            function: {
              name: "return_bullets",
              parameters: {
                type: "object",
                properties: {
                  contributions: { type: "array", items: { type: "string" } },
                  methods: { type: "array", items: { type: "string" } },
                  results: { type: "array", items: { type: "string" } },
                  applications: { type: "array", items: { type: "string" } },
                },
                required: ["contributions", "methods", "results", "applications"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_bullets" } },
        temperature: 0.2,
      }
    );
    const tc = ai.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc) return { success: false, error: "No tool call returned" };
    const data = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments) : tc.function.arguments;
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Bullets failed" };
  }
}

// ---------- Tool 9: verify_claims ----------
export async function verify_claims(args: { sourceText: string; summary: string }): Promise<ToolResult<{ score: number; issues: string[] }>> {
  try {
    const ai = await callLLM(
      [
        { role: "system", content: "You verify whether a summary is faithful to source text. Return a confidence score (0-1) and any issues (claims in summary not supported by source)." },
        { role: "user", content: `SOURCE:\n${args.sourceText.slice(0, 10000)}\n\nSUMMARY:\n${args.summary}` },
      ],
      {
        tools: [
          {
            type: "function",
            function: {
              name: "return_verification",
              parameters: {
                type: "object",
                properties: {
                  score: { type: "number" },
                  issues: { type: "array", items: { type: "string" } },
                },
                required: ["score", "issues"],
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "return_verification" } },
        temperature: 0,
      }
    );
    const tc = ai.choices?.[0]?.message?.tool_calls?.[0];
    if (!tc) return { success: false, error: "No tool call returned" };
    const data = typeof tc.function.arguments === "string" ? JSON.parse(tc.function.arguments) : tc.function.arguments;
    return { success: true, data };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Verify failed" };
  }
}

// ---------- Tool 10: search_paper (RAG retrieval) ----------
export function search_paper(args: { text: string; query: string; topK?: number }): ToolResult<{ chunks: Array<{ text: string; score: number }> }> {
  try {
    const k = args.topK ?? 3;
    const chunks = chunkText(args.text, 500);
    const queryWords = args.query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);

    const scored = chunks.map((chunk) => {
      const lc = chunk.toLowerCase();
      let score = 0;
      for (const w of queryWords) {
        const matches = (lc.match(new RegExp(`\\b${w}\\b`, "g")) || []).length;
        score += matches;
      }
      return { text: chunk, score };
    });

    const top = scored.sort((a, b) => b.score - a.score).slice(0, k).filter((c) => c.score > 0);
    return { success: true, data: { chunks: top.length > 0 ? top : scored.slice(0, k) } };
  } catch (e) {
    return { success: false, error: e instanceof Error ? e.message : "Search failed" };
  }
}

function chunkText(text: string, size: number): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += size) {
    chunks.push(words.slice(i, i + size).join(" "));
  }
  return chunks;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#?\w+;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- Tool registry exposed to the LLM ----------
export const ANALYSIS_TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "extract_pdf_text",
      description: "Extract raw text from an uploaded PDF. Use FIRST when input is a PDF.",
      parameters: { type: "object", properties: { pdfBase64: { type: "string" } }, required: ["pdfBase64"] },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_arxiv_paper",
      description: "Fetch paper text and metadata from an arXiv URL.",
      parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    },
  },
  {
    type: "function",
    function: {
      name: "fetch_doi_metadata",
      description: "Resolve a DOI via Crossref to get title, authors, and abstract.",
      parameters: { type: "object", properties: { doi: { type: "string" } }, required: ["doi"] },
    },
  },
  {
    type: "function",
    function: {
      name: "segment_sections",
      description: "Classify text into Abstract/Introduction/Methods/Results/Discussion/Conclusion sections. Returns title and authors too.",
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    },
  },
  {
    type: "function",
    function: {
      name: "extract_entities",
      description: "Extract methods, datasets, findings, and key terms from the paper.",
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_tldr",
      description: "Generate a 5-7 line TL;DR summary of the paper.",
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_bullets",
      description: "Generate a structured bullet-point summary (contributions, methods, results, applications).",
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    },
  },
  {
    type: "function",
    function: {
      name: "verify_claims",
      description: "Verify a summary against the source paper. Returns a confidence score (0-1) and issues.",
      parameters: {
        type: "object",
        properties: { sourceText: { type: "string" }, summary: { type: "string" } },
        required: ["sourceText", "summary"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finish",
      description: "Call this when analysis is complete. Pass the final paperData (title/authors/sections), summaries (tldr, bullets, sections array), insights, and confidenceScore.",
      parameters: {
        type: "object",
        properties: {
          paperData: {
            type: "object",
            properties: {
              title: { type: "string" },
              authors: { type: "array", items: { type: "string" } },
              sections: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    content: { type: "string" },
                    type: { type: "string", enum: ["abstract", "introduction", "methods", "results", "discussion", "conclusion", "other"] },
                  },
                  required: ["title", "content", "type"],
                },
              },
            },
            required: ["title", "authors", "sections"],
          },
          summaries: {
            type: "object",
            properties: {
              tldr: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
              bullets: {
                type: "object",
                properties: {
                  contributions: { type: "array", items: { type: "string" } },
                  methods: { type: "array", items: { type: "string" } },
                  results: { type: "array", items: { type: "string" } },
                  applications: { type: "array", items: { type: "string" } },
                },
                required: ["contributions", "methods", "results", "applications"],
              },
              sections: {
                type: "array",
                items: {
                  type: "object",
                  properties: { sectionTitle: { type: "string" }, summary: { type: "string" } },
                  required: ["sectionTitle", "summary"],
                },
              },
            },
            required: ["tldr", "bullets", "sections"],
          },
          insights: {
            type: "array",
            items: {
              type: "object",
              properties: {
                type: { type: "string", enum: ["method", "dataset", "finding", "term"] },
                value: { type: "string" },
                context: { type: "string" },
              },
              required: ["type", "value", "context"],
            },
          },
          confidenceScore: { type: "number" },
        },
        required: ["paperData", "summaries", "insights", "confidenceScore"],
      },
    },
  },
];

export const CHAT_TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "search_paper",
      description: "Semantic-style search inside the paper. Returns the top relevant text chunks. Use this BEFORE answering questions about the paper.",
      parameters: {
        type: "object",
        properties: { query: { type: "string" }, topK: { type: "number" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "answer",
      description: "Provide the final answer to the user once you have enough context.",
      parameters: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    },
  },
];