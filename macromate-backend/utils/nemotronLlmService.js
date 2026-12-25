// macromate-backend/utils/nemotronLlmService.js
const NEMOTRON_API_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NEMOTRON_MODEL_ID = 'nvidia/nemotron-3-ultra-550b-a55b';

/**
 * Calls NVIDIA Nemotron 3 Ultra 550B LLM to generate detailed, patient-friendly medical & nutrition analysis.
 * @param {string} prompt - Detailed user prompt describing lab report biomarkers or meal items
 * @param {string} systemPrompt - Role system prompt for Nemotron
 * @param {number} maxTokens - Maximum output tokens (default 1500)
 * @returns {Promise<string>} Detailed patient-friendly Nemotron 3 Ultra 550B clinical analysis string
 */
const DEFAULT_WELLNESS_DISCLAIMER =
  'Wellness Summary: Your lab values have been compared against standard reference ranges for informational purposes only. This is not medical advice — please consult a qualified healthcare professional to review your results.';

async function generateNemotronSummary(
  prompt,
  systemPrompt = 'You are VyayamAI Wellness Assistant. Provide clear, educational fitness and wellness summaries in simple language without making medical diagnoses.',
  maxTokens = 1500
) {
  const apiKey = process.env.NVIDIA_API_KEY || process.env.NEMOTRON_API_KEY;

  if (!apiKey || !apiKey.trim()) {
    return DEFAULT_WELLNESS_DISCLAIMER;
  }

  try {
    const response = await fetch(NEMOTRON_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey.trim()}`
      },
      body: JSON.stringify({
        model: NEMOTRON_MODEL_ID,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt }
        ],
        temperature: 0.2,
        max_tokens: maxTokens
      })
    });

    if (!response.ok) {
      console.warn(`[Wellness AI Warning] HTTP ${response.status}`);
      return DEFAULT_WELLNESS_DISCLAIMER;
    }

    const data = await response.json();
    const content = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null;
    return content || DEFAULT_WELLNESS_DISCLAIMER;
  } catch (err) {
    console.error(`[Wellness AI Error] ${err.message}`);
    return DEFAULT_WELLNESS_DISCLAIMER;
  }
}

module.exports = {
  generateNemotronSummary,
  NEMOTRON_MODEL_ID,
  NEMOTRON_API_URL
};
