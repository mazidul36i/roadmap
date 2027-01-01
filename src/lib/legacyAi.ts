// Transitional helpers for pages built before the AI contract existed.
// Each maps to one whitelisted server mode; nothing here sends free-form prompts.
// Pages migrate to features/copilot (useAiText / useAiJson / AIResponse) as they
// are rebuilt, and this file goes away with them.

import { aiJson, aiStream } from "@lib/ai";

export async function aiSummarize(text: string, title?: string): Promise<string> {
  return (await aiStream("summarize", { text: text.slice(0, 30000), title })).text;
}

export async function aiTags(text: string, allowed?: readonly string[], max = 4): Promise<string[]> {
  const { tags } = await aiJson("tags", { text: text.slice(0, 20000), allowed: allowed ? [...allowed] : undefined, max });
  const clean = tags.map(t => t.trim().toLowerCase()).filter(Boolean);
  return allowed ? clean.filter(t => allowed.includes(t)) : clean;
}
