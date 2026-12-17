import type { CatalogItem } from "@/lib/builtin";
import { parseModelJson } from "@/lib/plan";

type Provider = "openai" | "xai";

type ChatContent = string | Array<{ type: string; text?: string; image_url?: { url: string } }>;

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";
const XAI_URLS = ["https://api.grok.com/v1/chat/completions", "https://api.x.ai/v1/chat/completions"];

export function coachInfo(): { mode: "personal" | "builtin"; provider: "openai" | "xai" | null } {
  if (process.env.OPENAI_API_KEY?.trim()) return { mode: "personal", provider: "openai" };
  if (process.env.XAI_API_KEY?.trim()) return { mode: "personal", provider: "xai" };
  return { mode: "builtin", provider: null };
}

export async function completeJson(input: {
  system: string;
  user: ChatContent;
  maxTokens: number;
}): Promise<{ raw: unknown; provider: Provider } | null> {
  const openai = process.env.OPENAI_API_KEY?.trim() ?? "";
  const xai = process.env.XAI_API_KEY?.trim() ?? "";
  if (openai) {
    const text = await chat(OPENAI_URL, openai, "gpt-6-luna", input).catch(() => null);
    if (text) {
      try {
        return { raw: parseModelJson(text), provider: "openai" };
      } catch {
        console.error("coach openai returned unreadable json");
      }
    }
  }
  if (xai) {
    for (const url of XAI_URLS) {
      const text = await chat(url, xai, "grok-4.7", input).catch(() => null);
      if (!text) continue;
      try {
        return { raw: parseModelJson(text), provider: "xai" };
      } catch {
        console.error("coach xai returned unreadable json");
      }
    }
  }
  return null;
}

async function chat(url: string, key: string, model: string, input: { system: string; user: ChatContent; maxTokens: number }) {
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
    response_format: { type: "json_object" },
    max_completion_tokens: input.maxTokens,
  };
  if (model.startsWith("gpt-")) body.reasoning_effort = "low";
  if (model.startsWith("grok-")) body.reasoning_effort = "low";
  let response = await post(url, key, body);
  if (response.status === 400) {
    delete body.reasoning_effort;
    delete body.max_completion_tokens;
    body.max_tokens = input.maxTokens;
    response = await post(url, key, body);
  }
  if (!response.ok) {
    console.error("coach request failed", response.status);
    return null;
  }
  const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  return messageText(data.choices?.[0]?.message?.content);
}

async function post(url: string, key: string, body: Record<string, unknown>) {
  return fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(28_000),
    cache: "no-store",
  });
}

function messageText(content: unknown): string | null {
  if (typeof content === "string" && content.trim()) return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part && typeof part.text === "string") return part.text;
        return "";
      })
      .join("");
    return text.trim() ? text : null;
  }
  return null;
}

export function workoutPrompt(input: {
  prompt: string;
  goals: string;
  limitations: string;
  equipment: CatalogItem[];
  history: { name: string; weightLb: number }[];
}): { system: string; user: string } {
  const machines =
    input.equipment.length === 0
      ? "No machines have been photographed yet. Use bodyweight and basic dumbbell moves."
      : input.equipment
          .slice(0, 60)
          .map((item) => `- id ${item.id}: ${item.name} (${item.category}; ${item.muscles || "muscles not listed"})`)
          .join("\n");
  const history =
    input.history.length === 0
      ? "No saved weights yet."
      : input.history
          .slice(0, 16)
          .map((item) => `- ${item.name}: ${item.weightLb} lb`)
          .join("\n");
  return {
    system: [
      "You write strength workouts for adults in their late 50s and 60s training at Vim + Vigor Reserve, a full gym in Alamo, California.",
      "Reply with one JSON object and nothing else.",
      "Respect the prompt, goals, and limitations. No jumping, burpees, behind-the-neck work, or max lifts.",
      "Prefer equipment from the list. Set equipmentId to that item's id. Never invent an id. Use null when the move is bodyweight or a basic free weight that is not in the list.",
      "Name a machine exercise after the machine, so the person can find it on the floor.",
      "Cues are short plain sentences: how to set the machine and how the move should feel.",
      "Use 2 or 3 sets, usually 8-12 reps, and 60-120 seconds of rest.",
      "Include 2 warmup steps and 2 or 3 cooldown steps.",
      'Schema: {"title":string,"summary":string,"durationMin":number,"warmup":[{"name":string,"detail":string,"equipmentId":string|null}],"exercises":[{"name":string,"equipmentId":string|null,"muscles":string,"sets":number,"reps":string,"restSec":number,"cues":string}],"cooldown":[{"name":string,"detail":string,"equipmentId":string|null}]}',
    ].join(" "),
    user: [
      `Request: ${input.prompt}`,
      `Goals: ${input.goals || "Stay strong for everyday life."}`,
      `Go easy on: ${input.limitations || "Nothing noted."}`,
      "Equipment:",
      machines,
      "Recent weights:",
      history,
    ].join("\n"),
  };
}

export const VISION_SYSTEM =
  'Identify the gym equipment in the photo. Reply with JSON only: {"name":"common gym name","category":"Machine|Cable|Free weights|Bench|Cardio|Other","muscles":"short phrase"}. Use words printed on the machine when you can read them. If it is not gym equipment, set name to "Needs a name" and category to "Other".';
