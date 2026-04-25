## 🎯 Theme Lock: AI Agent (Tool-Using LLM Agent)

Every part of PaperLens — backend, UI, report — will be reframed around this one theme. The LLM (Gemini via Lovable AI Gateway) becomes the **"brain"** that autonomously decides which **tools** to call to analyze a paper, in a multi-step ReAct-style loop.

This single theme cleanly maps to your report's "Types of AI" section: it IS Agentic AI + LLM-Based AI, and we'll explain how it relates to the other types (Cognitive, Generative, etc.) for completeness.

---

## 🧠 The Agent Architecture

**Agent = LLM + Tools + Memory + Loop**

The agent has access to a **toolbox** and decides step-by-step which tool to invoke. Each tool call + observation is logged and shown live in the UI as an "Agent Trace" — the killer demo feature.

### Tools the Agent Can Call
1. `extract_pdf_text` — parse uploaded PDF bytes into raw text
2. `fetch_arxiv_paper` — fetch arXiv abstract/metadata by ID or URL
3. `fetch_doi_metadata` — resolve DOI via Crossref API
4. `segment_sections` — classify text into Abstract / Intro / Methods / Results / Discussion / Conclusion
5. `summarize_section` — focused summary for one section
6. `extract_entities` — pull out methods, datasets, key terms, metrics
7. `generate_tldr` — 5–7 line abstract-style summary
8. `generate_bullets` — structured bullet summary
9. `verify_claims` — re-read the paper and check that summaries don't hallucinate (returns confidence)
10. `search_paper` — semantic search inside the paper for chat (RAG retrieval tool)

### Agent Loop (ReAct pattern)
```
THOUGHT → ACTION (tool call) → OBSERVATION → THOUGHT → ... → FINAL ANSWER
```
A real loop in the edge function: the LLM responds with a tool_call, we execute the tool, append the result back into messages, call the LLM again, repeat until it returns a final answer (max ~8 iterations).

---

## 🛠 Implementation Phases

### Phase 1 — Agent Core (backend)
- **New edge function `agent-orchestrator`** runs the ReAct loop and streams trace events via SSE
- All 10 tools as TypeScript functions in `supabase/functions/_shared/tools.ts`
- Each tool returns `{ success, data, error }` so the agent can self-correct
- Model: `google/gemini-3-flash-preview`
- Streams every step (`thought`, `tool_call`, `tool_result`, `final`) as SSE events

### Phase 2 — Agent Trace UI (the "wow" feature)
New `AgentTracePanel.tsx` showing live, terminal-style:
```
🧠 Thought: "I need to extract the text first"
🔧 Tool: extract_pdf_text({fileSize: 245KB})
✅ Observation: 8,432 characters extracted
🧠 Thought: "Now I'll segment the sections..."
...
🎯 Final Answer: Analysis complete (5 sections, 12 insights, confidence 0.94)
```
- Animated step-by-step rendering (framer-motion)
- Color-coded (thought / action / observation / final)
- Total tokens, total tool calls, total time
- Visually proves it's an agent — perfect for report screenshots

### Phase 3 — Chat Becomes a Mini-Agent Too
Refactor `chat-with-paper` to also be agentic:
- Tools available during chat: `search_paper`, `get_section`, `extract_numbers`, `compare_claims`
- Inline trace under each chat answer: "Used 2 tools: search_paper, get_section"
- Demonstrates **tool-using agent doing RAG** — strongest possible match to your theme

### Phase 4 — Persistence & History (Lovable Cloud)
- Table `agent_runs` — full trace for replay
- Table `papers` — processed papers
- Public access (no auth) for the demo, RLS allowing anonymous insert/select
- Lets you re-open old runs and screenshot them for the report

### Phase 5 — Performance Metrics Dashboard (report section #9)
New `/metrics` route showing:
- Agent stats: avg tool calls per run, success rate, avg tokens, avg latency
- Tool usage breakdown bar chart
- Confidence score distribution histogram
- Self-correction rate (how often `verify_claims` triggered a re-summarization)

### Phase 6 — Re-skin & Messaging
- Hero: "PaperLens — A Tool-Using LLM Agent for Scientific Literature"
- "How the Agent Works" diagram on landing (LLM brain → toolbox → loop)
- Footer badge: "Powered by an Agentic AI loop with 10 tools"
- README matching the single-theme narrative

---

## 📋 What This Gives You for the Report

| Report Section | What we deliver |
|---|---|
| 3. Types of AI | Explanation of all types + justification for picking **AI Agent / LLM Agent** |
| 4. Literature Survey | ReAct, Toolformer, AutoGen, LangChain agents |
| 5. Problem Statement | Researchers drown in papers → need an autonomous agent |
| 6. AI Approach | Tool-using LLM agent with ReAct loop |
| 7. Data Preparation | PDF parsing + arXiv/DOI fetching as tools |
| 8. Implementation | Full agent loop + 10 tools + UI trace (screenshots) |
| 9. Performance Metrics | Live metrics dashboard numbers |
| 10. Result/Output | Screenshots of agent trace + final summaries |
| 11. Conclusion | Agentic vs single-shot reflection |

---

## ❓ One Decision Needed

Go **all 6 phases at once** (big upgrade, one long generation), or **Phase 1 + 2 first** (agent core + trace UI — the wow factor) then layer on 3–6?

Recommended: **Phase 1 + 2 first** — gets the demo working fast, then add persistence and metrics. Say the word if you want everything at once.