// macromate-backend/controllers/nutritionController.js
const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const { generateGemmaVision, generateGemmaText, GEMMA_MODEL_ID } = require('../utils/gemmaLlmService');

function generateCuid() {
  return 'c' + Date.now().toString(36) + crypto.randomBytes(6).toString('hex');
}

const getTodayLog = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const today = new Date().toISOString().split('T')[0];

    // Fetch meals from daily_nutrition table for user
    const [meals] = await db.query(
      `SELECT id, image_url, detected_food as detected_foods, calories as total_calories,
              protein as total_protein, carbs as total_carbs, fats as total_fat, meal_type, logged_at
       FROM daily_nutrition
       WHERE client_id = ? AND logged_at >= ?::date
       ORDER BY logged_at DESC`,
      [userId, today]
    );

    const mealEntries = (meals || []).map(m => ({
      ...m,
      detected_foods: m.detected_foods && m.detected_foods.startsWith('[') ? m.detected_foods : JSON.stringify([m.detected_foods || 'Meal Item'])
    }));

    const totalCal = mealEntries.reduce((s, m) => s + (parseFloat(m.total_calories) || 0), 0);
    const totalP = mealEntries.reduce((s, m) => s + (parseFloat(m.total_protein) || 0), 0);
    const totalC = mealEntries.reduce((s, m) => s + (parseFloat(m.total_carbs) || 0), 0);
    const totalF = mealEntries.reduce((s, m) => s + (parseFloat(m.total_fat) || 0), 0);

    return res.json({
      id: 1,
      client_id: userId,
      log_date: today,
      total_calories: totalCal,
      total_protein: totalP,
      total_carbs: totalC,
      total_fat: totalF,
      meals: mealEntries
    });
  } catch (error) {
    console.error(`[getTodayLog Error] ${error.message}`);
    const today = new Date().toISOString().split('T')[0];
    res.json({
      id: null,
      client_id: req.user?.id,
      log_date: today,
      total_calories: 0,
      total_protein: 0,
      total_carbs: 0,
      total_fat: 0,
      meals: []
    });
  }
};

const logMeal = async (req, res, next) => {
  const { meal_type, detected_foods, total_calories, total_protein, total_carbs, total_fat, image_url, source, confidence } = req.body;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  const today = new Date().toISOString().split('T')[0];

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    const foodsStr = Array.isArray(detected_foods) ? detected_foods.join(', ') : String(detected_foods || 'Meal Scan');
    const mealCuid = generateCuid();

    const allowedSources = ['Food Table', 'Image Recognition Model', 'Member'];
    const finalSource = allowedSources.includes(source) ? source : (image_url ? 'Image Recognition Model' : 'Member');
    const finalConf = Number.isFinite(Number(confidence)) ? Math.max(0, Math.min(1, Number(confidence))) : 1.0;
    const isEstimate = finalSource !== 'Member';

    // Insert into daily_nutrition with source, confidence, estimate flag & accepted status
    await connection.query(
      `INSERT INTO daily_nutrition (id, client_id, image_url, detected_food, calories, protein, carbs, fats, meal_type, source, confidence, is_estimate, status, logged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted', NOW())`,
      [
        mealCuid,
        userId,
        image_url || '',
        foodsStr,
        parseFloat(total_calories) || 0,
        parseFloat(total_protein) || 0,
        parseFloat(total_carbs) || 0,
        parseFloat(total_fat) || 0,
        (meal_type || 'LUNCH').toUpperCase(),
        finalSource,
        finalConf,
        isEstimate
      ]
    );

    // Update daily_nutrition_logs aggregate summary
    let [logs] = await connection.query(
      'SELECT id FROM daily_nutrition_logs WHERE client_id = ? AND log_date = ?',
      [userId, today]
    );

    if (!logs || logs.length === 0) {
      await connection.query(
        'INSERT INTO daily_nutrition_logs (client_id, log_date, total_calories, total_protein, total_carbs, total_fat) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, today, total_calories || 0, total_protein || 0, total_carbs || 0, total_fat || 0]
      );
    } else {
      await connection.query(
        'UPDATE daily_nutrition_logs SET total_calories = total_calories + ?, total_protein = total_protein + ?, total_carbs = total_carbs + ?, total_fat = total_fat + ? WHERE id = ?',
        [total_calories || 0, total_protein || 0, total_carbs || 0, total_fat || 0, logs[0].id]
      );
    }

    await connection.commit();
    res.status(201).json({ id: mealCuid, message: 'Meal logged successfully in central database' });
  } catch (err) {
    await connection.rollback();
    console.error(`[logMeal Error] ${err.message}`);
    res.status(500).json({ message: 'Failed to persist meal in database' });
  } finally {
    connection.release();
  }
};

const getNutritionHistory = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const [meals] = await db.query(
      `SELECT id, image_url, detected_food as detected_foods, calories as total_calories,
              protein as total_protein, carbs as total_carbs, fats as total_fat, meal_type, logged_at
       FROM daily_nutrition
       WHERE client_id = ?
       ORDER BY logged_at DESC LIMIT 30`,
      [userId]
    );

    res.json(meals || []);
  } catch (error) {
    res.json([]);
  }
};

// Helper to normalize MEAL_AI_URL to the FastAPI /predict endpoint
function extractJsonObject(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  let cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const start = cleaned.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let end = -1;
  let inString = false;
  let escaped = false;
  for (let i = start; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }

  const candidate = end !== -1 ? cleaned.slice(start, end + 1) : cleaned.slice(start);
  const withoutTrailingCommas = candidate.replace(/,\s*([}\]])/g, '$1');

  try {
    return JSON.parse(withoutTrailingCommas);
  } catch {
    return null;
  }
}

/**
 * Analyzes meal photo via Cloud Gemma 3 Vision (Google AI Studio).
 * No mock/filename/hardcoded fallbacks: if no food is visible, returns "No food detected".
 */
const analyzeMealImage = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error_code: 'MISSING_IMAGE',
      message: 'No image file provided for AI food detection.'
    });
  }

  const cleanupTempFile = () => {
    try {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    } catch (e) {
      console.warn(`[Temp Upload Cleanup Warning] ${e.message}`);
    }
  };

  const startedAt = Date.now();
  const imageUrl = req.file.path || `/uploads/${req.file.filename}`;

  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const mimeType = req.file.mimetype || 'image/jpeg';

    const prompt = `STRICT FOOD DETECTION CHECK:
Look carefully at this image. Is there actual, OPENLY VISIBLE, edible food clearly sitting in view?

RULES (follow strictly):
1. Empty plates, empty bowls, empty cups/glasses/mugs, closed containers, lunchboxes/tiffins, jars, bottles, wrappers, utensils, tables, hands, or unclear objects are NOT food.
2. NEVER guess or imagine what might be inside a closed or opaque container.
3. If there is NO clearly visible actual food, or you are not sure, respond with EXACTLY:
{"has_food":false,"items":[],"summary":"No food detected"}
4. Only if real food is clearly and unmistakably visible, return ONLY a single JSON object (no markdown fences, no extra text):
{"has_food":true,"items":[{"name":"<exact visible dish name>","portion":"<estimated portion and grams>","calories":<number>,"protein_g":<number>,"carbs_g":<number>,"fat_g":<number>,"fiber_g":<number>,"confidence":<0.0 to 1.0>}],"summary":"<1 concise sentence about this meal>"}`;

    const systemPrompt = 'You are a strict food verification and nutrition vision analyst. Reject empty containers, closed boxes, plates, bowls, cups, and non-food objects by returning has_food=false and items=[]. Never hallucinate or guess hidden food. Output valid JSON only.';

    const rawOutput = await generateGemmaVision({
      imageBuffer: fileBuffer,
      mimeType,
      prompt,
      systemPrompt,
      maxTokens: 1200,
      temperature: 0.0,
    });

    const parsed = extractJsonObject(rawOutput);
    if (!parsed) {
      if (/no\s+food|has_food["']?\s*:\s*false|empty\s+container|not\s+food/i.test(String(rawOutput || ''))) {
        return res.status(422).json({
          success: false,
          error_code: 'NO_FOOD_DETECTED',
          message: 'No food detected'
        });
      }
      return res.status(502).json({
        success: false,
        error_code: 'MEAL_AI_PARSE_ERROR',
        message: 'Could not parse meal analysis response. Please try again.'
      });
    }

    if (parsed.has_food === false) {
      return res.status(422).json({
        success: false,
        error_code: 'NO_FOOD_DETECTED',
        message: 'No food detected'
      });
    }

    const NON_FOOD_PATTERN = /^(empty|none|n\/a|unknown|no food|nothing|container|plastic container|food container|bowl|empty bowl|plate|empty plate|dish|cup|mug|glass|bottle|jar|box|tiffin|lunchbox|lid|tray|pan|pot|utensil|spoon|fork|knife|table|napkin|wrapper|packet)$/i;
    const MIN_VISION_CONFIDENCE = 0.65;

    const items = Array.isArray(parsed?.items)
      ? parsed.items.filter((it) => {
          if (!it || typeof it.name !== 'string') return false;
          const cleanName = it.name.trim();
          if (!cleanName || /^</.test(cleanName)) return false;
          if (NON_FOOD_PATTERN.test(cleanName)) return false;
          const conf = Number.isFinite(Number(it.confidence)) ? Number(it.confidence) : 0;
          if (conf < MIN_VISION_CONFIDENCE) return false;
          return true;
        })
      : [];

    if (items.length === 0) {
      return res.status(422).json({
        success: false,
        error_code: 'NO_FOOD_DETECTED',
        message: 'No food detected'
      });
    }

    let totalCal = 0;
    let totalP = 0;
    let totalC = 0;
    let totalF = 0;
    let totalFiber = 0;

    const detections = items.map((it) => {
      const cal = Math.max(0, parseFloat(it.calories) || 0);
      const p = Math.max(0, parseFloat(it.protein_g) || 0);
      const c = Math.max(0, parseFloat(it.carbs_g) || 0);
      const f = Math.max(0, parseFloat(it.fat_g) || 0);
      const fib = Math.max(0, parseFloat(it.fiber_g) || 0);
      const conf = Number.isFinite(Number(it.confidence)) ? Math.max(0, Math.min(1, Number(it.confidence))) : 0.85;

      totalCal += cal;
      totalP += p;
      totalC += c;
      totalF += f;
      totalFiber += fib;

      return {
        food_name: String(it.name).trim(),
        portion: it.portion ? String(it.portion).trim() : null,
        confidence: conf,
        calories: Math.round(cal),
        protein_g: Math.round(p),
        carbs_g: Math.round(c),
        fat_g: Math.round(f),
        fiber_g: Math.round(fib),
      };
    });

    const detectedNames = detections.map(d => d.food_name);
    const avgConfidence = detections.reduce((s, d) => s + d.confidence, 0) / detections.length;

    return res.json({
      success: true,
      image_url: imageUrl,
      detected_foods: detectedNames,
      detections,
      calories: Math.round(totalCal),
      protein: Math.round(totalP),
      carbs: Math.round(totalC),
      fats: Math.round(totalF),
      fiber: Math.round(totalFiber),
      confidence: Number(avgConfidence.toFixed(2)),
      inference_time_ms: Date.now() - startedAt,
      model_version: GEMMA_MODEL_ID,
      llm_model: 'vyayamai-vision',
      llm_summary: typeof parsed?.summary === 'string' ? parsed.summary.trim() : null,
    });
  } catch (aiErr) {
    console.error(`[MealAI Gemma Vision Error] ${aiErr.message}`);
    return res.status(aiErr.status || 502).json({
      success: false,
      error_code: aiErr.code || 'MEAL_AI_ERROR',
      message: aiErr.message || 'Unable to analyze meal photo right now.'
    });
  } finally {
    cleanupTempFile();
  }
};

/**
 * Estimates calories & macros for a manually typed food name and quantity.
 * Checks shared food_table / unit_table first (instant & offline-safe), then falls back to Gemma 3.
 */
const estimateMealText = async (req, res) => {
  const foodName = String(req.body?.food_name || req.body?.food || '').trim();
  const quantity = String(req.body?.quantity || '1 serving').trim();

  if (!foodName) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a food name.',
    });
  }

  const startedAt = Date.now();
  const normFood = foodName.toLowerCase();

  // Helper: parse numeric amount & optional unit (e.g. "2", "150g", "1 katori", "2 bowls")
  const qtyMatch = quantity.toLowerCase().match(/(\d+(?:\.\d+)?)\s*([a-z]+)?/);
  const qtyNum = qtyMatch ? parseFloat(qtyMatch[1]) : 1;
  const qtyUnit = (qtyMatch && qtyMatch[2]) ? qtyMatch[2] : '';

  const UNIT_ALIASES = {
    g: 'g', gm: 'g', gms: 'g', gram: 'g', grams: 'g',
    kg: 'kg', kgs: 'kg', kilogram: 'kg',
    ml: 'ml', l: 'l', liter: 'l', litre: 'l',
    tbsp: 'tablespoon', tablespoon: 'tablespoon', tablespoons: 'tablespoon',
    tsp: 'teaspoon', teaspoon: 'teaspoon', teaspoons: 'teaspoon',
    scoop: 'scoop', scoops: 'scoop',
    katori: 'katori', katoris: 'katori',
    bowl: 'bowl', bowls: 'bowl',
    plate: 'plate', plates: 'plate',
    cup: 'cup', cups: 'cup',
    glass: 'glass', glasses: 'glass',
    slice: 'slice', slices: 'slice',
    piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece',
    roti: 'roti', rotis: 'roti',
  };

  const normalizedUnit = UNIT_ALIASES[qtyUnit] || qtyUnit;
  const slugFood = normFood.replace(/\s+/g, '_');

  try {
    // Tier 1: Ranked food_table lookup (exact display_name / food_key first, then prefix, then shortest match)
    const [foodRows] = await db.query(
      `SELECT food_key, display_name, default_serving_unit, calories_kcal, protein_g, carbs_g, fat_g, fiber_g, source
       FROM food_table
       WHERE LOWER(display_name) LIKE ? OR LOWER(food_key) LIKE ?
       ORDER BY
         CASE
           WHEN LOWER(display_name) = ? THEN 1
           WHEN LOWER(food_key) = ? THEN 1
           WHEN LOWER(display_name) LIKE ? THEN 2
           WHEN LOWER(food_key) LIKE ? THEN 2
           ELSE 3
         END ASC,
         LENGTH(display_name) ASC
       LIMIT 1`,
      [
        `%${normFood}%`,
        `%${slugFood}%`,
        normFood,
        slugFood,
        `${normFood}%`,
        `${slugFood}%`,
      ]
    ).catch(() => [[]]);

    if (foodRows && foodRows.length > 0) {
      const f = foodRows[0];
      const defaultUnitKey = String(f.default_serving_unit || '100g').toLowerCase();

      // Load unit weights from unit_table for exact cross-unit conversion
      const [allUnits] = await db.query('SELECT unit_key, grams_per_unit FROM unit_table').catch(() => [[]]);
      const unitGrams = { g: 1, ml: 1, kg: 1000, l: 1000, '100g': 100 };
      for (const u of (allUnits || [])) {
        if (u.unit_key && u.grams_per_unit) {
          unitGrams[String(u.unit_key).toLowerCase()] = parseFloat(u.grams_per_unit);
        }
      }

      const defaultGrams = unitGrams[defaultUnitKey] || 100;
      let scale = qtyNum;

      if (normalizedUnit && unitGrams[normalizedUnit]) {
        const requestedGrams = qtyNum * unitGrams[normalizedUnit];
        scale = defaultGrams > 0 ? requestedGrams / defaultGrams : qtyNum;
      } else if (defaultUnitKey === '100g' && !normalizedUnit) {
        // Default bare quantity like "1" for a per-100g food = 100g serving
        scale = qtyNum;
      }

      const calories = Math.round((parseFloat(f.calories_kcal) || 0) * scale);
      const protein = Math.round((parseFloat(f.protein_g) || 0) * scale);
      const carbs = Math.round((parseFloat(f.carbs_g) || 0) * scale);
      const fats = Math.round((parseFloat(f.fat_g) || 0) * scale);
      const effectiveGrams = Math.round(scale * defaultGrams);

      return res.json({
        success: true,
        source: 'Food Table',
        detected_foods: [`${f.display_name} (${quantity})`],
        calories,
        protein,
        carbs,
        fats,
        confidence: 0.96,
        inference_time_ms: Date.now() - startedAt,
        model_version: f.source || 'VyayamAI Food Table',
        llm_summary: `Verified food table (${effectiveGrams}g est. · ${f.source || 'IFCT/USDA'}).`,
      });
    }

    // Tier 2: Gemma 3 estimation for unlisted dishes (no fake numeric examples in prompt!)
    const prompt = `Calculate accurate nutrition facts for: "${quantity} of ${foodName}".
If this is NOT an edible food or drink item, return: {"is_food":false}
Otherwise respond with ONLY a single JSON object (no markdown, no code fences, no extra commentary), replacing placeholders with real calculated numbers for "${quantity} of ${foodName}":
{"is_food":true,"display_name":"<exact name of the food>","calories":<integer>,"protein_g":<number>,"carbs_g":<number>,"fat_g":<number>,"summary":"<1 short sentence>"}`;

    const rawOutput = await generateGemmaText(
      prompt,
      'You are an accurate nutrition calculator for Indian and global foods. Always compute real macros proportional to the requested quantity. Never copy placeholder text. Output valid JSON only.',
      350,
      { strict: true, temperature: 0.1 }
    );

    const parsed = extractJsonObject(rawOutput);
    if (!parsed) {
      return res.status(502).json({
        success: false,
        message: 'Could not calculate nutrition for this item. Please try again.',
      });
    }

    if (parsed.is_food === false) {
      return res.status(422).json({
        success: false,
        error_code: 'NO_FOOD_DETECTED',
        message: 'No food detected',
      });
    }

    const rawDisplay = String(parsed.display_name || '').trim();
    const isPlaceholder = !rawDisplay || /^</.test(rawDisplay) || /clean food name/i.test(rawDisplay);
    const cleanName = isPlaceholder
      ? foodName.replace(/\b\w/g, (c) => c.toUpperCase())
      : rawDisplay;
    const label = `${cleanName} (${quantity})`;

    return res.json({
      success: true,
      source: 'Member',
      detected_foods: [label],
      calories: Math.max(0, Math.round(parseFloat(parsed.calories) || 0)),
      protein: Math.max(0, Math.round(parseFloat(parsed.protein_g) || 0)),
      carbs: Math.max(0, Math.round(parseFloat(parsed.carbs_g) || 0)),
      fats: Math.max(0, Math.round(parseFloat(parsed.fat_g) || 0)),
      confidence: 0.85,
      inference_time_ms: Date.now() - startedAt,
      model_version: GEMMA_MODEL_ID,
      llm_summary: typeof parsed.summary === 'string' && !/^</.test(parsed.summary.trim()) ? parsed.summary.trim() : null,
    });
  } catch (err) {
    console.error(`[estimateMealText Error] ${err.message}`);
    return res.status(err.status || 502).json({
      success: false,
      message: err.message || 'Unable to calculate calories right now. Please try again.',
    });
  }
};

module.exports = {
  getTodayLog,
  logMeal,
  getNutritionHistory,
  analyzeMealImage,
  estimateMealText
};
