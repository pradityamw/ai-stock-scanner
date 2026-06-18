import OpenAI from "openai";

// ---------------------------------------------------------------------------
// Multi-key rotation for Gemini Free Tier
// ---------------------------------------------------------------------------
// Reads GEMINI_API_KEY, GEMINI_API_KEY_1 … GEMINI_API_KEY_10 from env.
// On every 429 / quota-exceeded error the rotator advances to the next key
// automatically, so up to 10 keys can be pooled for higher throughput.
// ---------------------------------------------------------------------------

// Models to try for each key (lite models have larger free-tier daily quotas)
const GEMINI_MODELS = [
  "gemini-2.5-flash-lite",   // ~1500 RPD free ✅ confirmed working
  "gemini-3.1-flash-lite",   // Also confirmed working ✅
  "gemini-flash-lite-latest",// Alias — fallback
  "gemini-2.5-flash",        // 20 RPD free — use when lite exhausted
  "gemini-2.0-flash",        // Last resort heavy model
];

// ---------------------------------------------------------------------------
// Build an ordered list of all Gemini keys present in the environment
// ---------------------------------------------------------------------------
function loadGeminiKeys(): string[] {
  const keys: string[] = [];

  // Support both GEMINI_API_KEY (legacy) and GEMINI_API_KEY_1..10
  const base = process.env.GEMINI_API_KEY;
  if (base && base.trim() !== "" && !base.startsWith("your-")) {
    keys.push(base.trim());
  }

  for (let i = 1; i <= 10; i++) {
    const k = process.env[`GEMINI_API_KEY_${i}`];
    if (k && k.trim() !== "" && !k.startsWith("your-")) {
      // Avoid duplicates (if GEMINI_API_KEY_1 === GEMINI_API_KEY)
      if (!keys.includes(k.trim())) keys.push(k.trim());
    }
  }

  return keys;
}

// ---------------------------------------------------------------------------
// Key rotation state (in-process, persists across requests in same Node proc)
// ---------------------------------------------------------------------------
interface KeyState {
  key: string;
  exhaustedUntil: number; // epoch ms — 0 means "available now"
}

let keyStates: KeyState[] = [];
let keyStatesLoaded = false;

function getKeyStates(): KeyState[] {
  if (!keyStatesLoaded) {
    keyStates = loadGeminiKeys().map((k) => ({ key: k, exhaustedUntil: 0 }));
    keyStatesLoaded = true;
    console.log(`[LLM] Loaded ${keyStates.length} Gemini API key(s).`);
  }
  return keyStates;
}

/** Returns the next available (non-exhausted) key index, or -1 if all exhausted */
function pickAvailableKeyIndex(): number {
  const now = Date.now();
  const states = getKeyStates();
  for (let i = 0; i < states.length; i++) {
    if (states[i].exhaustedUntil <= now) return i;
  }
  return -1;
}

/** Mark a key as exhausted for ~60 seconds (retry delay) */
function markKeyExhausted(index: number, retryAfterMs = 60_000) {
  const states = getKeyStates();
  if (index >= 0 && index < states.length) {
    states[index].exhaustedUntil = Date.now() + retryAfterMs;
    const shortKey = states[index].key.substring(0, 12) + "...";
    console.warn(`[LLM] Key #${index + 1} (${shortKey}) exhausted — paused for ${retryAfterMs / 1000}s`);
  }
}

// ---------------------------------------------------------------------------
// Core REST call (no SDK needed — avoids old SDK format validation issues)
// ---------------------------------------------------------------------------
async function fetchGeminiREST(
  key: string,
  modelName: string,
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: `${systemPrompt}\n\nUser Input:\n${userPrompt}` }],
        },
      ],
      generationConfig: { temperature },
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    const msg = data.error?.message || `HTTP ${response.status}`;
    const err: any = new Error(msg);
    err.status = response.status;
    err.code = data.error?.code;
    throw err;
  }

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Empty response from Gemini REST API");
  return text;
}

// ---------------------------------------------------------------------------
// Main LLM call — cycles through keys × models on quota errors
// ---------------------------------------------------------------------------
async function askLLMInternal(
  systemPrompt: string,
  userPrompt: string,
  temperature: number
): Promise<string> {
  const states = getKeyStates();

  if (states.length > 0) {
    // Try every available key
    const now = Date.now();
    const availableIndices = states
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => s.exhaustedUntil <= now)
      .map(({ i }) => i);

    for (const keyIdx of availableIndices) {
      const key = states[keyIdx].key;

      // Try each model with this key
      for (const modelName of GEMINI_MODELS) {
        try {
          const result = await fetchGeminiREST(key, modelName, systemPrompt, userPrompt, temperature);
          return result; // ✅ success
        } catch (err: any) {
          const status = err?.status || 0;
          const msg = err?.message || "";

          // 429 = quota exceeded for this key → mark exhausted, try next key
          if (status === 429 || msg.includes("429") || msg.toLowerCase().includes("quota")) {
            console.warn(`[LLM] Key #${keyIdx + 1} / model ${modelName} → 429 quota. Trying next key...`);
            markKeyExhausted(keyIdx, 65_000);
            break; // move to next key, skip remaining models for this key
          }

          // 404 = model not available → try next model with same key
          if (status === 404 || msg.includes("404")) {
            console.warn(`[LLM] Model ${modelName} not found, trying next model...`);
            continue;
          }

          // 503 = server overload → try next model
          if (status === 503 || msg.includes("503")) {
            console.warn(`[LLM] Model ${modelName} overloaded (503), trying next model...`);
            continue;
          }

          // Any other error → log and break to OpenAI fallback
          console.error(`[LLM] Key #${keyIdx + 1} / model ${modelName} failed critically:`, msg);
          break;
        }
      }
    }

    if (availableIndices.length === 0) {
      console.warn("[LLM] All Gemini keys are currently exhausted. Falling back to OpenAI.");
    }
  } else {
    console.warn("[LLM] No Gemini API keys configured.");
  }

  // ---------------------------------------------------------------------------
  // OpenAI fallback
  // ---------------------------------------------------------------------------
  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey && openaiKey.trim() !== "" && !openaiKey.startsWith("your-")) {
    try {
      const openai = new OpenAI({ apiKey: openaiKey });
      const response = await openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature,
      });
      return response.choices[0]?.message?.content || "";
    } catch (err) {
      console.error("[LLM] OpenAI fallback failed:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // Last resort — rule-based placeholder
  // ---------------------------------------------------------------------------
  console.warn("[LLM] No LLM available. Returning rule-based placeholder.");
  return "Analisis berbasis aturan telah diselesaikan. Tambahkan GEMINI_API_KEY atau OPENAI_API_KEY di .env.local untuk analisis AI mendalam.";
}

// ---------------------------------------------------------------------------
// Promise queue — serialises requests to respect per-key RPM limits
// ---------------------------------------------------------------------------
let promiseQueue = Promise.resolve();

export async function askLLM(
  systemPrompt: string,
  userPrompt: string,
  temperature: number = 0.2
): Promise<string> {
  return new Promise((resolve, reject) => {
    promiseQueue = promiseQueue.then(async () => {
      try {
        const res = await askLLMInternal(systemPrompt, userPrompt, temperature);
        resolve(res);
      } catch (err) {
        reject(err);
      }
      // 4-second gap between requests to stay within ~15 RPM per key
      await new Promise((r) => setTimeout(r, 4000));
    });
  });
}
