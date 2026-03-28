import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { pdfBase64, fileName, url } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    let paperText = "";

    if (pdfBase64) {
      const pdfBytes = Uint8Array.from(atob(pdfBase64), c => c.charCodeAt(0));
      paperText = extractTextFromPDF(pdfBytes);
    } else if (url) {
      // Try to fetch the paper content from URL
      paperText = await fetchPaperFromUrl(url);
    }

    if (!paperText || paperText.length < 50) {
      paperText = paperText || "Unable to extract sufficient text.";
    }

    const truncatedText = paperText.slice(0, 30000);

    // Use tool calling for structured output
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          {
            role: "system",
            content: `You are an expert academic paper analyzer. Analyze the given research paper text thoroughly. Preserve exact numbers, results, and claims. Do not hallucinate. If a section is missing, omit it. The confidence score (0-1) should reflect extraction quality.`
          },
          {
            role: "user",
            content: `Analyze this research paper:\n\n${truncatedText}`
          }
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "return_analysis",
              description: "Return the structured analysis of the research paper",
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
                            type: { type: "string", enum: ["abstract", "introduction", "methods", "results", "discussion", "conclusion", "other"] }
                          },
                          required: ["title", "content", "type"]
                        }
                      }
                    },
                    required: ["title", "authors", "sections"]
                  },
                  summaries: {
                    type: "object",
                    properties: {
                      tldr: {
                        type: "object",
                        properties: { text: { type: "string" } },
                        required: ["text"]
                      },
                      bullets: {
                        type: "object",
                        properties: {
                          contributions: { type: "array", items: { type: "string" } },
                          methods: { type: "array", items: { type: "string" } },
                          results: { type: "array", items: { type: "string" } },
                          applications: { type: "array", items: { type: "string" } }
                        },
                        required: ["contributions", "methods", "results", "applications"]
                      },
                      sections: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            sectionTitle: { type: "string" },
                            summary: { type: "string" }
                          },
                          required: ["sectionTitle", "summary"]
                        }
                      }
                    },
                    required: ["tldr", "bullets", "sections"]
                  },
                  insights: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        type: { type: "string", enum: ["method", "dataset", "finding", "term"] },
                        value: { type: "string" },
                        context: { type: "string" }
                      },
                      required: ["type", "value", "context"]
                    }
                  },
                  confidenceScore: { type: "number" }
                },
                required: ["paperData", "summaries", "insights", "confidenceScore"]
              }
            }
          }
        ],
        tool_choice: { type: "function", function: { name: "return_analysis" } },
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI credits exhausted." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errText = await response.text();
      console.error("AI error:", response.status, errText);
      throw new Error("AI processing failed");
    }

    const aiResult = await response.json();
    
    // Extract from tool call response
    const toolCall = aiResult.choices?.[0]?.message?.tool_calls?.[0];
    let parsed;
    
    if (toolCall) {
      const args = typeof toolCall.function.arguments === 'string' 
        ? JSON.parse(toolCall.function.arguments) 
        : toolCall.function.arguments;
      parsed = args;
    } else {
      // Fallback: try parsing content directly
      let content = aiResult.choices?.[0]?.message?.content || "";
      content = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(content);
    }

    // Ensure fullText is populated
    if (parsed.paperData) {
      parsed.paperData.fullText = truncatedText;
    }

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("process-paper error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function fetchPaperFromUrl(url: string): Promise<string> {
  try {
    // Handle arXiv URLs - convert to abstract page or HTML
    let fetchUrl = url;
    
    if (url.includes('arxiv.org/abs/')) {
      // Try fetching the HTML abstract page
      const absUrl = url.replace('/pdf/', '/abs/').replace('.pdf', '');
      const resp = await fetch(absUrl, {
        headers: { 'User-Agent': 'PaperLens/1.0' }
      });
      if (resp.ok) {
        const html = await resp.text();
        return extractTextFromHtml(html, url);
      }
    }
    
    if (url.includes('arxiv.org/pdf/')) {
      // Convert PDF URL to abstract URL
      const id = url.match(/(\d+\.\d+)/)?.[1];
      if (id) {
        const absResp = await fetch(`https://arxiv.org/abs/${id}`, {
          headers: { 'User-Agent': 'PaperLens/1.0' }
        });
        if (absResp.ok) {
          const html = await absResp.text();
          return extractTextFromHtml(html, url);
        }
      }
    }

    // Handle DOI URLs
    if (url.includes('doi.org/')) {
      const resp = await fetch(url, {
        headers: { 'Accept': 'text/html', 'User-Agent': 'PaperLens/1.0' },
        redirect: 'follow',
      });
      if (resp.ok) {
        const html = await resp.text();
        return extractTextFromHtml(html, url);
      }
    }

    // Generic URL fetch
    const resp = await fetch(fetchUrl, {
      headers: { 'User-Agent': 'PaperLens/1.0' }
    });
    if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('text/html')) {
        const html = await resp.text();
        return extractTextFromHtml(html, url);
      }
      // If it's a PDF, we can't easily parse it server-side without a library
      return `Paper from URL: ${url}. The system fetched the URL but received a PDF binary. Please upload the PDF file directly for better text extraction.`;
    }
    
    return `Paper URL: ${url}. Unable to fetch content. Please provide the paper context.`;
  } catch (e) {
    console.error("URL fetch error:", e);
    return `Paper URL: ${url}. Failed to retrieve content from this URL.`;
  }
}

function extractTextFromHtml(html: string, url: string): string {
  // Remove scripts, styles, and tags
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#?\w+;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  
  // Prefix with source URL for context
  return `Source: ${url}\n\n${text}`;
}

function extractTextFromPDF(pdfBytes: Uint8Array): string {
  try {
    const text: string[] = [];
    const decoder = new TextDecoder("latin1");
    const raw = decoder.decode(pdfBytes);

    const btEtRegex = /BT\s([\s\S]*?)ET/g;
    let match;
    while ((match = btEtRegex.exec(raw)) !== null) {
      const block = match[1];
      const tjRegex = /\(([^)]*)\)\s*Tj/g;
      let tjMatch;
      while ((tjMatch = tjRegex.exec(block)) !== null) {
        text.push(tjMatch[1]);
      }
      const tjArrayRegex = /\[([^\]]*)\]\s*TJ/g;
      let tjArrMatch;
      while ((tjArrMatch = tjArrayRegex.exec(block)) !== null) {
        const items = tjArrMatch[1];
        const strRegex = /\(([^)]*)\)/g;
        let strMatch;
        while ((strMatch = strRegex.exec(items)) !== null) {
          text.push(strMatch[1]);
        }
      }
    }

    if (text.length < 10) {
      const asciiChunks = raw.match(/[A-Za-z][A-Za-z0-9\s.,;:!?'"()\-]{20,}/g) || [];
      text.push(...asciiChunks);
    }

    const result = text.join(" ")
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "")
      .replace(/\s+/g, " ")
      .trim();

    return result || "Could not extract text from this PDF. The AI will attempt to analyze based on available content.";
  } catch {
    return "PDF text extraction failed. The AI will work with limited information.";
  }
}