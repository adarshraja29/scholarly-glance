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
      // Decode base64 PDF and extract text
      const pdfBytes = Uint8Array.from(atob(pdfBase64), c => c.charCodeAt(0));
      paperText = extractTextFromPDF(pdfBytes);
    } else if (url) {
      // For URL-based input, instruct AI to work with the URL
      paperText = `[User provided URL: ${url}] Please analyze this paper based on common knowledge about papers from this source.`;
    }

    if (!paperText || paperText.length < 50) {
      // If PDF text extraction yielded little, use a simpler approach
      paperText = paperText || "Unable to extract text from PDF.";
    }

    // Truncate to fit in context window
    const truncatedText = paperText.slice(0, 15000);

    // Call AI to analyze and summarize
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
            content: `You are an expert academic paper analyzer. Given the text of a research paper, you must return a JSON object with this exact structure:

{
  "paperData": {
    "title": "paper title",
    "authors": ["author1", "author2"],
    "fullText": "first 500 chars of the paper text",
    "sections": [
      {"title": "Abstract", "content": "...", "type": "abstract"},
      {"title": "Introduction", "content": "...", "type": "introduction"},
      {"title": "Methods", "content": "...", "type": "methods"},
      {"title": "Results", "content": "...", "type": "results"},
      {"title": "Discussion", "content": "...", "type": "discussion"},
      {"title": "Conclusion", "content": "...", "type": "conclusion"}
    ]
  },
  "summaries": {
    "tldr": {"text": "5-7 line summary"},
    "bullets": {
      "contributions": ["contribution 1", "contribution 2"],
      "methods": ["method 1"],
      "results": ["result 1"],
      "applications": ["application 1"]
    },
    "sections": [
      {"sectionTitle": "Introduction", "summary": "..."},
      {"sectionTitle": "Methods", "summary": "..."},
      {"sectionTitle": "Results", "summary": "..."},
      {"sectionTitle": "Conclusion", "summary": "..."}
    ]
  },
  "insights": [
    {"type": "method", "value": "CNN", "context": "Used for image classification"},
    {"type": "dataset", "value": "ImageNet"},
    {"type": "finding", "value": "95% accuracy achieved"},
    {"type": "term", "value": "transfer learning"}
  ],
  "confidenceScore": 0.85
}

Rules:
- Preserve exact numbers, results, and claims from the paper
- Do not hallucinate or add information not in the paper
- If a section is not found, omit it
- The confidence score should reflect how well you could extract and summarize (0-1)
- Return ONLY valid JSON, no markdown code blocks`
          },
          {
            role: "user",
            content: `Analyze this research paper:\n\n${truncatedText}`
          }
        ],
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
        return new Response(JSON.stringify({ error: "AI credits exhausted. Please add funds in Settings > Workspace > Usage." }), {
          status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errText = await response.text();
      console.error("AI error:", response.status, errText);
      throw new Error("AI processing failed");
    }

    const aiResult = await response.json();
    let content = aiResult.choices?.[0]?.message?.content || "";
    
    // Clean potential markdown wrapping
    content = content.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      console.error("Failed to parse AI response:", content.slice(0, 500));
      throw new Error("Failed to parse AI analysis results");
    }

    // Ensure fullText is populated
    if (parsed.paperData) {
      parsed.paperData.fullText = truncatedText.slice(0, 500);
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

function extractTextFromPDF(pdfBytes: Uint8Array): string {
  // Basic PDF text extraction - handles simple PDFs
  // Converts binary to string and extracts text between BT/ET markers
  try {
    const text: string[] = [];
    const decoder = new TextDecoder("latin1");
    const raw = decoder.decode(pdfBytes);

    // Extract text from PDF stream objects
    // Look for text between parentheses in BT...ET blocks
    const btEtRegex = /BT\s([\s\S]*?)ET/g;
    let match;
    while ((match = btEtRegex.exec(raw)) !== null) {
      const block = match[1];
      // Extract text from Tj and TJ operators
      const tjRegex = /\(([^)]*)\)\s*Tj/g;
      let tjMatch;
      while ((tjMatch = tjRegex.exec(block)) !== null) {
        text.push(tjMatch[1]);
      }
      // Extract from TJ arrays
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

    // Also try to find readable ASCII text chunks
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
