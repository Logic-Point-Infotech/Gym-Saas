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

function getGemmaApiKey() {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.GEMMA_API_KEY ||
    ''
  ).trim();
}

function isGemmaConfigured() {
  return getGemmaApiKey().length > 0;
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
      const order = preferVision ? visionOrder : DEFAULT_MODEL_CANDIDATES;
      for (const candidate of order) {
        if (gemmaModels.includes(candidate)) {
          cachedResolution = { version, model: candidate, preferVision };
          cachedResolutionAt = now;
          return cachedResolution;
        }
      }
      // Otherwise pick any discovered gemma-3 model first, then any gemma model
      const anyGemma3 = gemmaModels.find((n) => n.startsWith('gemma-3'));
      const chosen = anyGemma3 || gemmaModels[0];
      cachedResolution = { version, model: chosen, preferVision };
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

async function callGenerateContent({ contents, temperature, maxTokens, timeoutMs, preferVision = false }) {
  const apiKey = getGemmaApiKey();
  if (!apiKey) {
    const err = new Error('Gemma AI is not configured. Set GEMINI_API_KEY on the backend.');
    err.code = 'GEMMA_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  const primary = await resolveGemmaModel(apiKey, preferVision);
  const visionOrder = ['gemma-3-27b-it', 'gemma-3-12b-it', 'gemma-3-4b-it'];
  const textOrder = DEFAULT_MODEL_CANDIDATES;
  const fallbackPool = (preferVision ? visionOrder : textOrder).filter((m) => m !== primary.model);
  const candidates = [primary.model, ...fallbackPool];

  let lastErr = null;
  for (const modelName of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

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

        // If overloaded (503), rate-limited (429), or model missing (404), try next Gemma model automatically
        if ([503, 429, 404].includes(response.status)) {
          if (response.status === 404 && modelName === primary.model) {
            cachedResolution = null;
          }
          console.warn(`[Gemma Fallback] ${modelName} returned ${response.status}, trying next model...`);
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
        lastErr = new Error('Gemma AI request timed out. Please try again.');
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

  throw lastErr || new Error('All Gemma models are currently busy. Please try again or enter your meal manually.');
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
