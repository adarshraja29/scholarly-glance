
## Beef up Section Summaries and TL;DR

**What is TL;DR?** *"Too Long; Didn't Read"* — a short plain-language gist of the whole paper so you grasp it in ~10 seconds. Today ours is just 5–7 lines of generic prose. We'll upgrade it into a *structured* mini-brief.

**What's wrong today**
- `summarize_section` (in `supabase/functions/_shared/tools.ts`) is told *"2–4 concise sentences"* and only fed the first **4000 chars** of each section → output feels thin.
- `generate_tldr` returns a single blob of 5–7 lines with no structure.
- The UI (`SummariesPanel.tsx`) just dumps raw text.

---

### Backend — `supabase/functions/_shared/tools.ts`

**1. Upgrade `summarize_section`** for richer multi-paragraph output:
- Input window 4000 → **12000 chars**.
- New prompt: *"Write a detailed 6–10 sentence summary across 2 short paragraphs. Cover (a) what this section does/argues, (b) key methods or evidence, (c) specific numbers/results/definitions, (d) how it connects to the rest of the paper. Preserve exact figures, dataset names, technical terms. Do NOT be vague."*
- Temperature 0.3.

**2. Upgrade `generate_tldr`** into a structured TL;DR via tool-calling:
- `headline` — 1 punchy sentence (core takeaway)
- `problem` — gap/question (1–2 sentences)
- `approach` — method in plain English (1–2 sentences)
- `keyFindings` — array of 3–4 short bullets, numbers preserved
- `whyItMatters` — impact / applications (1–2 sentences)
- Input window 12000 → **16000 chars**, include title + authors for grounding.
- Also produce a flattened `text` (joined version) for back-compat.

**3. Update `finalize` tool schema** (~lines 670–700) so `tldr` accepts the new fields plus existing `text`.

### Types — `src/types/paper.ts`
```ts
export interface TldrSummary {
  text: string;
  headline?: string;
  problem?: string;
  approach?: string;
  keyFindings?: string[];
  whyItMatters?: string;
}
```

### UI — `src/components/SummariesPanel.tsx`

**TL;DR tab** — render structured fields when present:
- Large Playfair headline at top.
- Labeled blocks (small uppercase labels): *Problem*, *Approach*, *Why it matters*.
- *Key Findings* as bulleted list with primary-color bullets.
- Fall back to plain `text` if structured fields missing.

**By Section tab** — richer cards:
- `whitespace-pre-wrap` + `leading-relaxed` so paragraphs render properly.
- Small word-count badge per section.
- Collapse/expand ("Read more") for sections > ~400 chars.

`getSummaryText()` (Copy/Download) updated to flatten the new TL;DR structure cleanly.

### Deployment
- Redeploy `agent-orchestrator` (imports updated tools).
- No DB migration — `summaries` is already `jsonb`.

### Expected result
- **TL;DR** becomes a structured mini-brief (headline + problem + approach + 3–4 findings + impact) instead of a plain paragraph.
- **Each section summary** becomes ~2 short paragraphs (6–10 sentences) with concrete numbers and terms preserved, instead of a thin 2–4 sentence blurb.
