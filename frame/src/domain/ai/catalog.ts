import type {
  WorkKeyStateV1,
  WorkModelEntry,
  WorkModelPrice,
  WorkModelProvider,
  WorkModelRole,
  WorkModelsV1,
} from "$shared/ipc/bindings";

/** Providers that take the person's own key, in the order they are shown. */
export const keyedProviders: readonly WorkModelProvider[] = [
  "anthropic",
  "open_ai",
  "google",
  "xai",
  "mistral",
  "deep_seek",
  "groq",
  "cerebras",
  "open_router",
  "compatible",
];

const names: Record<WorkModelProvider, string> = {
  anthropic: "Anthropic",
  open_ai: "OpenAI",
  google: "Google",
  deep_seek: "DeepSeek",
  open_router: "OpenRouter",
  xai: "xAI",
  mistral: "Mistral",
  groq: "Groq",
  cerebras: "Cerebras",
  compatible: "Custom",
  cloud: "Unavailable",
};

export function providerName(provider: WorkModelProvider): string {
  return names[provider];
}

/**
 * Starting points for the "Custom" (OpenAI-compatible) provider. These are
 * addresses and published model ids only: no credentials are stored here, and
 * the person still supplies their own key in Settings → AI. A gateway's own
 * `/v1/models` listing remains authoritative for which models it serves.
 */
export type CompatiblePreset = {
  label: string;
  base: string;
  models: readonly string[];
};

export const compatiblePresets: readonly CompatiblePreset[] = [
  {
    label: "9Router",
    base: "http://127.0.0.1:20128/v1",
    models: [],
  },
  {
    label: "Ollama",
    base: "http://127.0.0.1:11434/v1",
    models: [],
  },
  {
    label: "LM Studio",
    base: "http://127.0.0.1:1234/v1",
    models: [],
  },
  {
    label: "z.ai / GLM",
    // Coding-plan keys use https://api.z.ai/api/coding/paas/v4 instead.
    base: "https://api.z.ai/api/paas/v4",
    models: ["glm-4.6"],
  },
  {
    label: "Alibaba / Qwen",
    base: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    models: ["qwen3-coder-plus", "qwen-plus"],
  },
  {
    label: "OrcaRouter",
    base: "https://api.orcarouter.ai/v1",
    models: ["openai/gpt-5"],
  },
];

/** The model's name as the trigger shows it: the mark beside it says the family. */
export function shortName(entry: WorkModelEntry): string {
  const name = entry.display_name;
  for (const family of ["Claude ", "DeepSeek "]) {
    if (name.startsWith(family) && name.length > family.length) return name.slice(family.length);
  }
  return name;
}

export function keyState(models: WorkModelsV1 | null, provider: WorkModelProvider): WorkKeyStateV1 {
  return models?.providers.find((row) => row.provider === provider)?.key ?? "missing";
}

/** The base address the person's own server is set to, if any. */
export function compatibleBase(models: WorkModelsV1 | null): string | null {
  return models?.providers.find((row) => row.provider === "compatible")?.base ?? null;
}

/** 9Router on this computer: unlike Ollama or LM Studio it always wants an
 *  API key, so a keyless 9Router is a needs-key state, not a usable one. */
export function isNineRouterBase(base: string | null | undefined): boolean {
  if (!base) return false;
  try {
    const url = new URL(base);
    return (
      (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]") &&
      url.port === "20128"
    );
  } catch {
    return false;
  }
}

/** The custom server is set but cannot run until a key is added. */
export function compatibleNeedsKey(models: WorkModelsV1 | null): boolean {
  return (
    isNineRouterBase(compatibleBase(models)) && keyState(models, "compatible") === "missing"
  );
}

/** A provider can run calls now: its key is set and not refused. */
export function usable(models: WorkModelsV1 | null, provider: WorkModelProvider): boolean {
  if (!models) return false;
  // Phoinix has no hosted catalog or account: only the person's own
  // OpenAI-compatible server can run Ask AI.
  if (provider !== "compatible") return false;
  return (
    !!compatibleBase(models) &&
    keyState(models, provider) !== "invalid" &&
    !compatibleNeedsKey(models)
  );
}

/**
 * A model the person named by hand (`compatible/<id>`) as an entry, for the
 * places that show the chosen or effective model. Native owns the choice;
 * the server may not list the model, so nothing is claimed about it beyond
 * its id: no context window, no capabilities, no price.
 */
export function manualEntry(id: string | null | undefined): WorkModelEntry | null {
  if (!id?.startsWith("compatible/")) return null;
  const model = id.slice("compatible/".length);
  if (!model) return null;
  return {
    id,
    model: { provider: "compatible", wire: "chat_completions", model },
    display_name: model,
    roles: ["lead", "page", "light"],
    recommended: false,
    context_window: 0,
    max_output: 0,
    supports: {
      tools: false,
      vision: false,
      prompt_cache: false,
      reasoning: false,
      native_search: false,
    },
    price: null,
  };
}

type ModelGroup = { provider: WorkModelProvider; entries: WorkModelEntry[] };

/**
 * The picker's list for a role: the models the person's own server serves,
 * from its /models listing, plus the chosen or effective model when the
 * server does not list it (a manual model id). No hosted catalog is offered.
 */
export function pickerGroups(
  models: WorkModelsV1 | null,
  role: WorkModelRole,
  endpoint: readonly WorkModelEntry[] = [],
) {
  const entries = [...(models?.entries ?? []), ...endpoint];
  const ready: ModelGroup[] = [];
  const needsKey: WorkModelProvider[] = [];
  const seen = new Set<string>();
  const offered = entries
    .filter((entry) => {
      if (entry.model.provider !== "compatible" || seen.has(entry.id)) return false;
      seen.add(entry.id);
      // Native resolves known IDs from the catalog before provider listings.
      return entry.roles.includes(role) || (role !== "decision" && entry.roles.includes("lead"));
    })
    .sort((a, b) => Number(b.recommended) - Number(a.recommended));
  if (usable(models, "compatible")) {
    // The native chosen/effective view stays visible even when the
    // endpoint listing does not name it.
    for (const id of role === "decision" ? [] : [models?.chosen[role], models?.effective[role]]) {
      const manual = manualEntry(id);
      if (manual && !seen.has(manual.id)) {
        seen.add(manual.id);
        offered.push(manual);
      }
    }
    if (offered.length) ready.push({ provider: "compatible", entries: offered });
  } else if (compatibleNeedsKey(models)) {
    needsKey.push("compatible");
  }
  return { ready, needsKey };
}

/** No hosted plan exists in Phoinix, so nothing is plan-locked. */
export function locked(_models: WorkModelsV1 | null, _id: string): boolean {
  return false;
}

/** The plan a locked hosted model needs, as the server names it; null when it does not say. */
export function requiredPlan(_models: WorkModelsV1 | null, _id: string): string | null {
  return null;
}

export function entryOf(models: WorkModelsV1 | null, id: string | null | undefined) {
  if (!id) return null;
  return models?.entries.find((entry) => entry.id === id) ?? manualEntry(id);
}

/** The efforts `id` takes as the lead, weakest first; empty when it takes none. */
export function effortLevels(models: WorkModelsV1 | null, id: string | null | undefined) {
  if (!models || !id) return [];
  return models.efforts.find((row) => row.id === id)?.levels ?? [];
}

/** A context window the way a model card says it: 1M, 400K, 128K. */
export function contextSize(tokens: number): string {
  // A window that is a round decimal is named that way even where 1024 also
  // divides it: 128000 tokens is the 128K providers quote, not 125K.
  const binary = tokens % 1024 === 0 && tokens % 1000 !== 0;
  if (tokens >= 1_000_000) {
    const millions = binary ? tokens / 1_048_576 : Math.floor(tokens / 100_000) / 10;
    return `${millions}M`;
  }
  return `${binary ? tokens / 1024 : Math.round(tokens / 1000)}K`;
}

/** One to four, from what a million output tokens cost; null when unpriced. */
export function priceTier(price: WorkModelPrice | null | undefined): 1 | 2 | 3 | 4 | null {
  if (!price) return null;
  const output = price.output / 1_000_000;
  if (output < 2) return 1;
  if (output < 15) return 2;
  if (output < 40) return 3;
  return 4;
}

/** Dollars per million tokens, as short as the number allows: two
 *  significant digits below a dollar, so a cheap model never reads as free. */
export function dollars(micros: number): string {
  if (micros === 0) return "$0";
  const value = micros / 1_000_000;
  let digits = 0;
  if (value >= 1) digits = Number.isInteger(value) ? 0 : 2;
  else for (let scaled = micros; digits < 6 && scaled < 10_000_000; scaled *= 10) digits += 1;
  return `$${fixed(micros, digits)}`;
}

/**
 * `micros` in dollars at `digits` decimals, rounded half up from the exact
 * integer: the reading native's cost line gives, where a binary float rounds
 * some exact halves down.
 */
function fixed(micros: number, digits: number): string {
  const scale = 10 ** digits;
  const rounded = Math.floor((micros * scale + 500_000) / 1_000_000);
  const whole = Math.floor(rounded / scale);
  const fraction = String(rounded % scale)
    .padStart(digits, "0")
    .replace(/0+$/u, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/** The picker's matches for `query` across every ready provider, in the rail's order. */
export function searchEntries(groups: readonly ModelGroup[], query: string): WorkModelEntry[] {
  const words = query.toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  if (!words.length) return [];
  return groups.flatMap((group) =>
    group.entries.filter((entry) => {
      const text =
        `${entry.display_name} ${providerName(group.provider)} ${entry.model.model}`.toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    }),
  );
}
