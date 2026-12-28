// macromate-backend/utils/gemmaLlmService.js
// Unified Google AI Studio API service for open-source Gemma models (text, vision, multi-turn chat)
// Automatically resolves an available Gemma model from ListModels to avoid v1/v1beta 404 mismatches.

const API_BASE = 'https://generativelanguage.googleapis.com';
const DEFAULT_MODEL_CANDIDATES = [
  'gemma-3-27b-it',
  'gemma-3-12b-it',
  'gemma-3-4b-it',
  'gemma-3-1b-it',
  'gemma-2-27b-it',
  'gemma-2-9b-it',
];

const DEFAULT_WELLNESS_DISCLAIMER =
  'Wellness Summary: Your lab values have been compared against standard reference ranges for informational purposes only. This is not medical advice — please consult a qualified healthcare professional to review your results.';

let cachedResolution = null;
let cachedResolutionAt = 0;
const RESOLUTION_TTL_MS = 10 * 60 * 1000;

function getGemmaBaseUrl() {
  return (process.env.GEMMA_BASE_URL || '').trim().replace(/\/+$/, '');
}

function getGemmaApiKey() {
  return (
    process.env.GEMMA_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

function isGemmaConfigured() {
  return getGemmaBaseUrl().length > 0 || getGemmaApiKey().length > 0;
}

/**
 * Calls an OpenAI-compatible Gemma server (Ollama / Modal / RunPod / vLLM) when GEMMA_BASE_URL is set.
 */
async function callOpenAiCompatible({ messages, temperature, maxTokens, timeoutMs = 45000 }) {
  const baseUrl = getGemmaBaseUrl();
  const model = (process.env.GEMMA_MODEL_ID || 'gemma3:4b').trim();
  const endpoint = /\/chat\/completions$/i.test(baseUrl)
    ? baseUrl
    : (/\/v1$/i.test(baseUrl) ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`);

  const headers = { 'Content-Type': 'application/json' };
  const apiKey = getGemmaApiKey();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        keep_alive: -1,
        stream: false,
      }),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let data = null;
    try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }

    if (!response.ok) {
      const msg = data?.error?.message || rawText || `Gemma server returned HTTP ${response.status}`;
      const err = new Error(msg);
      err.code = 'GEMMA_SERVER_ERROR';
      err.status = response.status;
      throw err;
    }

    const content = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!content) {
      const err = new Error('Gemma server returned an empty response.');
      err.code = 'GEMMA_EMPTY_RESPONSE';
      err.status = 502;
      throw err;
    }

    return { content, model };
  } catch (err) {
    if (err.name === 'AbortError') {
      const tErr = new Error('Gemma server timed out. Please try again.');
      tErr.code = 'GEMMA_TIMEOUT';
      tErr.status = 504;
      throw tErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function buildUrl(version, modelName, apiKey) {
  const cleanName = modelName.startsWith('models/') ? modelName : `models/${modelName}`;
  return `${API_BASE}/${version}/${cleanName}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

async function listAvailableModels(version, apiKey) {
  try {
    const res = await fetch(`${API_BASE}/${version}/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.models) ? data.models : [];
  } catch {
    return [];
  }
}

async function resolveGemmaModel(apiKey, preferVision = false) {
  const envModel = (process.env.GEMMA_MODEL_ID || '').trim().replace(/^models\//, '');
  const now = Date.now();
  if (
    cachedResolution &&
    cachedResolution.preferVision === preferVision &&
    now - cachedResolutionAt < RESOLUTION_TTL_MS
  ) {
    return cachedResolution;
  }

  const versions = ['v1beta', 'v1'];
  let discoveredGemma = [];

  for (const version of versions) {
    const models = await listAvailableModels(version, apiKey);
    const supported = models.filter(
      (m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent')
    );

    if (envModel) {
      const exact = supported.find((m) => m.name === `models/${envModel}`);
      if (exact) {
        cachedResolution = { version, model: envModel, preferVision };
        cachedResolutionAt = now;
        return cachedResolution;
      }
    }

    const gemmaModels = supported
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n.toLowerCase().includes('gemma'));

    if (gemmaModels.length > 0) {
      discoveredGemma = gemmaModels;
      const visionOrder = ['gemma-3-27b-it', 'gemma-3-12b-it', 'gemma-3-4b-it'];
      const preferredOrder = preferVision ? visionOrder : DEFAULT_MODEL_CANDIDATES;
      const ordered = [
        ...preferredOrder.filter((c) => gemmaModels.includes(c)),
        ...gemmaModels.filter((n) => !preferredOrder.includes(n) && n.startsWith('gemma-3')),
        ...gemmaModels.filter((n) => !preferredOrder.includes(n) && !n.startsWith('gemma-3')),
      ];
      const chosen = envModel && gemmaModels.includes(envModel)
        ? [envModel, ...ordered.filter((n) => n !== envModel)]
        : ordered;

      cachedResolution = { version, model: chosen[0], models: chosen, preferVision };
      cachedResolutionAt = now;
      return cachedResolution;
    }
  }

  const err = new Error(
    discoveredGemma.length > 0
      ? `Configured Gemma model is unavailable. Available Gemma models: ${discoveredGemma.join(', ')}`
      : 'No Gemma models supporting generateContent were found for this API key on Google AI Studio (v1beta/v1). Please verify your key and model availability.'
  );
  err.code = 'GEMMA_MODEL_NOT_FOUND';
  err.status = 404;
  throw err;
}

function extractTextFromResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

async function callGenerateContent({ contents, temperature, maxTokens, timeoutMs = 15000, preferVision = false }) {
  const apiKey = getGemmaApiKey();
  if (!apiKey) {
    const err = new Error('Gemma AI is not configured. Set GEMINI_API_KEY on the backend.');
    err.code = 'GEMMA_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  const primary = await resolveGemmaModel(apiKey, preferVision);
  const discovered = Array.isArray(primary.models) && primary.models.length > 0
    ? primary.models
    : [primary.model];

  // Try each discovered model once, with 1 short retry on transient 503 for the primary model
  const attempts = [];
  if (discovered[0]) {
    attempts.push({ modelName: discovered[0], delayMs: 0 });
    attempts.push({ modelName: discovered[0], delayMs: 700 });
  }
  for (let i = 1; i < Math.min(discovered.length, 4); i++) {
    attempts.push({ modelName: discovered[i], delayMs: 300 });
  }

  const perAttemptMs = preferVision ? Math.min(timeoutMs, 16000) : Math.min(timeoutMs, 11000);
  const overallDeadline = Date.now() + (preferVision ? 32000 : 24000);
  let lastErr = null;

  for (const { modelName, delayMs } of attempts) {
    const remaining = overallDeadline - Date.now();
    if (remaining < 3000) break;

    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(perAttemptMs, remaining - 500));

    try {
      const response = await fetch(buildUrl(primary.version, modelName, apiKey), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        }),
        signal: controller.signal,
      });

      const rawText = await response.text();
      let data = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!response.ok) {
        const msg = data?.error?.message || `Gemma API returned HTTP ${response.status}`;
        const err = new Error(msg);
        err.code = 'GEMMA_API_ERROR';
        err.status = response.status;
        lastErr = err;

        if ([503, 429, 404].includes(response.status)) {
          if (response.status === 404 && modelName === primary.model) {
            cachedResolution = null;
          }
          console.warn(`[Gemma Fallback] ${modelName} returned ${response.status}, retrying/rotating...`);
          continue;
        }
        throw err;
      }

      const content = extractTextFromResponse(data);
      if (!content) {
        const err = new Error('Gemma returned an empty response.');
        err.code = 'GEMMA_EMPTY_RESPONSE';
        err.status = 502;
        lastErr = err;
        continue;
      }

      return { content, model: modelName };
    } catch (err) {
      if (err.name === 'AbortError') {
        lastErr = new Error('Model response timed out. Please try again.');
        lastErr.code = 'GEMMA_TIMEOUT';
        lastErr.status = 504;
        continue;
      }
      if (![503, 429, 404].includes(err.status)) {
        throw err;
      }
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastErr || new Error('All Gemma models are currently busy. Please try again or use Type Food Manually.');
}

async function generateGemmaText(
  prompt,
  systemPrompt = 'You are VyayamAI Assistant. Provide clear, practical fitness and wellness guidance in concise plain language.',
  maxTokens = 1024,
  options = {}
) {
  const { strict = false, temperature = 0.3, fallback = DEFAULT_WELLNESS_DISCLAIMER, timeoutMs = 25000 } = options;
  const combinedPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;

  try {
    if (getGemmaBaseUrl()) {
      const oaiMessages = [];
      if (systemPrompt) oaiMessages.push({ role: 'system', content: systemPrompt });
      oaiMessages.push({ role: 'user', content: prompt });
      const { content } = await callOpenAiCompatible({
        messages: oaiMessages,
        temperature,
        maxTokens,
        timeoutMs,
      });
      return content;
    }

    const { content } = await callGenerateContent({
      contents: [{ role: 'user', parts: [{ text: combinedPrompt }] }],
      temperature,
      maxTokens,
      timeoutMs,
      preferVision: false,
    });
    return content;
  } catch (err) {
    if (strict) throw err;
    console.warn(`[Gemma Text Warning] ${err.message}`);
    return fallback;
  }
}

async function generateGemmaVision({
  imageBuffer,
  mimeType = 'image/jpeg',
  prompt,
  systemPrompt = '',
  maxTokens = 900,
  temperature = 0.2,
  timeoutMs = 35000,
}) {
  if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    const err = new Error('Invalid or empty image buffer.');
    err.code = 'INVALID_IMAGE';
    err.status = 400;
    throw err;
  }

  if (getGemmaBaseUrl()) {
    const oaiMessages = [];
    if (systemPrompt) oaiMessages.push({ role: 'system', content: systemPrompt });
    oaiMessages.push({
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        {
          type: 'image_url',
          image_url: { url: `data:${mimeType};base64,${imageBuffer.toString('base64')}` },
        },
      ],
    });
    const { content } = await callOpenAiCompatible({
      messages: oaiMessages,
      temperature,
      maxTokens,
      timeoutMs,
    });
    return content;
  }

  const combinedPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  const { content } = await callGenerateContent({
    contents: [
      {
        role: 'user',
        parts: [
          { text: combinedPrompt },
          {
            inline_data: {
              mime_type: mimeType,
              data: imageBuffer.toString('base64'),
            },
          },
        ],
      },
    ],
    temperature,
    maxTokens,
    timeoutMs,
    preferVision: true,
  });

  return content;
}

async function generateGemmaChat({
  messages = [],
  systemPrompt = '',
  maxTokens = 1100,
  temperature = 0.4,
  timeoutMs = 30000,
}) {
  if (getGemmaBaseUrl()) {
    const oaiMessages = [];
    if (systemPrompt) oaiMessages.push({ role: 'system', content: systemPrompt });
    (Array.isArray(messages) ? messages : [])
      .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
      .slice(-10)
      .forEach((m) => {
        oaiMessages.push({
          role: m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user',
          content: m.content.trim(),
        });
      });
    if (oaiMessages.length === 0) {
      const err = new Error('At least one message is required.');
      err.code = 'EMPTY_MESSAGES';
      err.status = 400;
      throw err;
    }
    const { content } = await callOpenAiCompatible({
      messages: oaiMessages,
      temperature,
      maxTokens,
      timeoutMs,
    });
    return content;
  }

  const sanitized = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .slice(-10)
    .map((m, idx) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      parts: [
        {
          text:
            idx === 0 && systemPrompt && m.role !== 'assistant' && m.role !== 'model'
              ? `${systemPrompt}\n\n${m.content.trim()}`
              : m.content.trim(),
        },
      ],
    }));

  if (sanitized.length === 0) {
    const err = new Error('At least one message is required.');
    err.code = 'EMPTY_MESSAGES';
    err.status = 400;
    throw err;
  }

  const { content } = await callGenerateContent({
    contents: sanitized,
    temperature,
    maxTokens,
    timeoutMs,
    preferVision: false,
  });

  return content;
}

module.exports = {
  generateGemmaText,
  generateGemmaVision,
  generateGemmaChat,
  isGemmaConfigured,
  GEMMA_MODEL_ID: (process.env.GEMMA_MODEL_ID || 'gemma-3-27b-it').trim(),
  DEFAULT_WELLNESS_DISCLAIMER,
};
