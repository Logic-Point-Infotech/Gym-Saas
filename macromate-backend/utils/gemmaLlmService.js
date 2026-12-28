// macromate-backend/utils/gemmaLlmService.js
// Unified Google AI Studio / Gemini API service for Gemma 3 (text, vision, and multi-turn chat)

const GEMMA_MODEL_ID = (process.env.GEMMA_MODEL_ID || 'gemma-3-27b-it').trim();
const GEMMA_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const DEFAULT_WELLNESS_DISCLAIMER =
  'Wellness Summary: Your lab values have been compared against standard reference ranges for informational purposes only. This is not medical advice — please consult a qualified healthcare professional to review your results.';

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

function buildEndpointUrl(modelId = GEMMA_MODEL_ID) {
  const apiKey = getGemmaApiKey();
  return `${GEMMA_API_BASE}/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

function extractTextFromResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('\n')
    .trim();
}

/**
 * Generates text using Gemma 3 via Google AI Studio.
 * Note: Gemma 3 API supports embedding system instructions cleanly in the user turn.
 */
async function generateGemmaText(
  prompt,
  systemPrompt = 'You are VyayamAI Assistant. Provide clear, practical fitness and wellness guidance in concise plain language.',
  maxTokens = 1024,
  options = {}
) {
  const { strict = false, temperature = 0.3, fallback = DEFAULT_WELLNESS_DISCLAIMER, timeoutMs = 25000 } = options;
  const apiKey = getGemmaApiKey();

  if (!apiKey) {
    if (strict) {
      const err = new Error('Gemma AI is not configured. Set GEMINI_API_KEY on the backend.');
      err.code = 'GEMMA_NOT_CONFIGURED';
      err.status = 503;
      throw err;
    }
    return fallback;
  }

  const combinedPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: combinedPrompt }] }],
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
      console.warn(`[Gemma Text Warning] HTTP ${response.status}: ${msg}`);
      if (strict) {
        const err = new Error(msg);
        err.code = 'GEMMA_API_ERROR';
        err.status = response.status;
        throw err;
      }
      return fallback;
    }

    const content = extractTextFromResponse(data);
    if (!content) {
      if (strict) {
        const err = new Error('Gemma returned an empty response.');
        err.code = 'GEMMA_EMPTY_RESPONSE';
        err.status = 502;
        throw err;
      }
      return fallback;
    }

    return content;
  } catch (err) {
    if (err.name === 'AbortError') {
      const tErr = new Error('Gemma AI request timed out. Please try again.');
      tErr.code = 'GEMMA_TIMEOUT';
      tErr.status = 504;
      if (strict) throw tErr;
      return fallback;
    }
    if (strict) throw err;
    console.error(`[Gemma Text Error] ${err.message}`);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Analyzes an image with Gemma 3 Vision via Google AI Studio.
 * Strict by default: throws an explicit error if unconfigured or request fails.
 */
async function generateGemmaVision({
  imageBuffer,
  mimeType = 'image/jpeg',
  prompt,
  systemPrompt = '',
  maxTokens = 900,
  temperature = 0.2,
  timeoutMs = 35000,
}) {
  const apiKey = getGemmaApiKey();
  if (!apiKey) {
    const err = new Error('Gemma Vision is not configured. Set GEMINI_API_KEY on the backend.');
    err.code = 'GEMMA_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }

  if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
    const err = new Error('Invalid or empty image buffer.');
    err.code = 'INVALID_IMAGE';
    err.status = 400;
    throw err;
  }

  const combinedPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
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
      const msg = data?.error?.message || `Gemma Vision returned HTTP ${response.status}`;
      const err = new Error(msg);
      err.code = 'GEMMA_VISION_ERROR';
      err.status = response.status;
      throw err;
    }

    const content = extractTextFromResponse(data);
    if (!content) {
      const err = new Error('Gemma Vision returned an empty response.');
      err.code = 'GEMMA_EMPTY_RESPONSE';
      err.status = 502;
      throw err;
    }

    return content;
  } catch (err) {
    if (err.name === 'AbortError') {
      const tErr = new Error('Meal analysis timed out. Please try again.');
      tErr.code = 'GEMMA_TIMEOUT';
      tErr.status = 504;
      throw tErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Multi-turn chat using Gemma 3 (used by the Trainer Reference Coach Assistant).
 */
async function generateGemmaChat({
  messages = [],
  systemPrompt = '',
  maxTokens = 1200,
  temperature = 0.4,
  timeoutMs = 30000,
}) {
  const apiKey = getGemmaApiKey();
  if (!apiKey) {
    const err = new Error('Coach Assistant is not configured. Set GEMINI_API_KEY on the backend.');
    err.code = 'GEMMA_NOT_CONFIGURED';
    err.status = 503;
    throw err;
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(buildEndpointUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: sanitized,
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
      const msg = data?.error?.message || `Gemma Chat returned HTTP ${response.status}`;
      const err = new Error(msg);
      err.code = 'GEMMA_CHAT_ERROR';
      err.status = response.status;
      throw err;
    }

    const content = extractTextFromResponse(data);
    if (!content) {
      const err = new Error('Assistant returned an empty response.');
      err.code = 'GEMMA_EMPTY_RESPONSE';
      err.status = 502;
      throw err;
    }

    return content;
  } catch (err) {
    if (err.name === 'AbortError') {
      const tErr = new Error('Assistant timed out. Please try again.');
      tErr.code = 'GEMMA_TIMEOUT';
      tErr.status = 504;
      throw err;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  generateGemmaText,
  generateGemmaVision,
  generateGemmaChat,
  isGemmaConfigured,
  GEMMA_MODEL_ID,
  DEFAULT_WELLNESS_DISCLAIMER,
};
