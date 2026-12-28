// macromate-backend/controllers/nutritionController.js
const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const { generateGemmaVision, GEMMA_MODEL_ID } = require('../utils/gemmaLlmService');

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

module.exports = {
  getTodayLog,
  logMeal,
  getNutritionHistory,
  analyzeMealImage
};
