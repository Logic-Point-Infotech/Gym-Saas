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
/**
 * Analyzes meal photo via Cloud Gemma 3 Vision (Google AI Studio).
 * No mock/filename/hardcoded fallbacks: any configuration, connectivity, or detection error
 * is returned directly to the client screen.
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

    const prompt = `Identify every visible food item in this meal photo (especially Indian and international dishes, breads, curries, sides, chutneys, drinks).
Estimate realistic serving weights and nutrition macros based on the visible portions.

Return ONLY valid JSON with NO markdown fences and NO extra text using this exact schema:
{
  "items": [
    {
      "name": "Dish Name",
      "portion": "e.g. 2 medium pieces (~120g)",
      "calories": 280,
      "protein_g": 6,
      "carbs_g": 34,
      "fat_g": 13,
      "fiber_g": 3,
      "confidence": 0.92
    }
  ],
  "summary": "Brief 1-2 sentence practical note about this meal's macros and recovery value."
}

If no food is clearly visible in the photo, return: {"items": [], "summary": "No food clearly visible."}`;

    const systemPrompt = 'You are an accurate nutrition and food vision analyst for VyayamAI. Be conservative with portion estimates, distinguish similar Indian foods carefully (e.g. samosa vs dosa, pav bhaji vs dal), and return strictly valid JSON.';

    const rawOutput = await generateGemmaVision({
      imageBuffer: fileBuffer,
      mimeType,
      prompt,
      systemPrompt,
      maxTokens: 900,
      temperature: 0.15,
    });

    const jsonMatch = String(rawOutput || '').match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(502).json({
        success: false,
        error_code: 'MEAL_AI_INVALID_RESPONSE',
        message: 'Vision model returned an unexpected response format. Please try again.'
      });
    }

    let parsed = null;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      return res.status(502).json({
        success: false,
        error_code: 'MEAL_AI_PARSE_ERROR',
        message: 'Could not parse meal analysis response. Please try again.'
      });
    }

    const items = Array.isArray(parsed?.items) ? parsed.items.filter(it => it && it.name) : [];
    if (items.length === 0) {
      return res.status(422).json({
        success: false,
        error_code: 'NO_FOOD_DETECTED',
        message: 'No food items were detected in this photo. Try taking a clearer photo with better lighting.'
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

  try {
    // Tier 1: Shared food_table lookup (fast, deterministic, works even when LLM is busy)
    const [foodRows] = await db.query(
      `SELECT food_key, display_name, default_serving_g, calories_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g
       FROM food_table
       WHERE LOWER(display_name) LIKE ? OR LOWER(food_key) LIKE ?
       LIMIT 1`,
      [`%${normFood}%`, `%${normFood.replace(/\s+/g, '_')}%`]
    ).catch(() => [[]]);

    if (foodRows && foodRows.length > 0) {
      const f = foodRows[0];
      let grams = (parseFloat(f.default_serving_g) || 100) * qtyNum;

      if (qtyUnit === 'g' || qtyUnit === 'gm' || qtyUnit === 'gms' || qtyUnit === 'gram' || qtyUnit === 'grams') {
        grams = qtyNum;
      } else if (qtyUnit === 'kg') {
        grams = qtyNum * 1000;
      } else if (qtyUnit === 'ml') {
        grams = qtyNum;
      } else if (qtyUnit) {
        const [unitRows] = await db.query(
          `SELECT grams_equivalent FROM unit_table WHERE LOWER(unit_name) = ? OR LOWER(unit_name) LIKE ? LIMIT 1`,
          [qtyUnit, `${qtyUnit}%`]
        ).catch(() => [[]]);
        if (unitRows && unitRows[0]?.grams_equivalent) {
          grams = parseFloat(unitRows[0].grams_equivalent) * qtyNum;
        }
      }

      const scale = grams / 100;
      const calories = Math.round((parseFloat(f.calories_per_100g) || 0) * scale);
      const protein = Math.round((parseFloat(f.protein_per_100g) || 0) * scale);
      const carbs = Math.round((parseFloat(f.carbs_per_100g) || 0) * scale);
      const fats = Math.round((parseFloat(f.fat_per_100g) || 0) * scale);

      return res.json({
        success: true,
        source: 'Food Table',
        detected_foods: [`${f.display_name} (${quantity})`],
        calories,
        protein,
        carbs,
        fats,
        confidence: 0.95,
        inference_time_ms: Date.now() - startedAt,
        model_version: 'VyayamAI Food Table',
        llm_summary: `Calculated from food table using ${Math.round(grams)}g estimated weight.`,
      });
    }

    // Tier 2: Gemma 3 estimation for any unlisted dish/quantity
    const prompt = `Estimate realistic nutrition facts for: "${quantity} of ${foodName}".
Return ONLY valid JSON with NO markdown fences and NO extra text:
{
  "display_name": "Clean Food Name",
  "calories": 250,
  "protein_g": 8,
  "carbs_g": 30,
  "fat_g": 10,
  "summary": "Brief 1-sentence note."
}`;

    const rawOutput = await generateGemmaText(
      prompt,
      'You are an accurate nutrition estimator for Indian and global foods. Return strictly valid JSON only.',
      300,
      { strict: true, temperature: 0.1 }
    );

    const jsonMatch = String(rawOutput || '').match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return res.status(502).json({
        success: false,
        message: 'Could not estimate calories for this item. Please try a simpler name.',
      });
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const label = `${String(parsed.display_name || foodName).trim()} (${quantity})`;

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
      llm_summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : null,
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
