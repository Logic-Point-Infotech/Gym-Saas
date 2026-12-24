// macromate-backend/controllers/nutritionController.js
const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const { generateNemotronSummary } = require('../utils/nemotronLlmService');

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
function buildMealAiPredictUrl(rawUrl) {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  const baseUrl = /\/predict$/i.test(trimmed) ? trimmed : `${trimmed}/predict`;
  const url = new URL(baseUrl);
  if (!url.searchParams.has('include_nutrition_hint')) {
    url.searchParams.set('include_nutrition_hint', 'true');
  }
  return url.toString();
}

/**
 * Analyzes meal photo exclusively via the live MealAI YOLO FastAPI service (mealai/src/api/main.py).
 * No mock/filename/hardcoded fallbacks: any configuration, connectivity, model, or detection error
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

  const rawMealAiUrl = (process.env.MEAL_AI_URL || '').trim();
  if (!rawMealAiUrl) {
    cleanupTempFile();
    return res.status(503).json({
      success: false,
      error_code: 'MEAL_AI_NOT_CONFIGURED',
      message: 'MealAI YOLO service is not configured. Set MEAL_AI_URL on the backend to your live mealai FastAPI endpoint.'
    });
  }

  let predictUrl;
  try {
    predictUrl = buildMealAiPredictUrl(rawMealAiUrl);
  } catch (urlErr) {
    cleanupTempFile();
    return res.status(500).json({
      success: false,
      error_code: 'MEAL_AI_INVALID_URL',
      message: `Invalid MEAL_AI_URL configuration: ${urlErr.message}`
    });
  }

  const imageUrl = req.file.path || `/uploads/${req.file.filename}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const blob = new Blob([fileBuffer], { type: req.file.mimetype || 'image/jpeg' });
    const formData = new FormData();
    formData.append('file', blob, req.file.originalname || 'meal.jpg');

    const response = await fetch(predictUrl, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let mealData = null;
    try {
      mealData = rawText ? JSON.parse(rawText) : null;
    } catch {
      mealData = null;
    }

    if (!response.ok) {
      const remoteError = mealData?.detail || mealData?.message || rawText || `MealAI returned HTTP ${response.status}`;
      console.error(`[MealAI Remote Error] HTTP ${response.status}: ${remoteError}`);
      return res.status(response.status).json({
        success: false,
        error_code: 'MEAL_AI_SERVICE_ERROR',
        message: `MealAI YOLO error (${response.status}): ${remoteError}`
      });
    }

    if (!mealData || !Array.isArray(mealData.detections)) {
      return res.status(502).json({
        success: false,
        error_code: 'MEAL_AI_INVALID_RESPONSE',
        message: 'MealAI YOLO returned an unexpected response format.'
      });
    }

    if (mealData.detections.length === 0) {
      return res.status(422).json({
        success: false,
        error_code: 'NO_FOOD_DETECTED',
        message: 'No food items were detected by the YOLO model. Try taking a clearer photo with better lighting.'
      });
    }

    const detectedNames = mealData.detections.map((d) => {
      const hint = d.default_nutrition_hint;
      return hint?.display_name || d.food_name;
    });

    let totalCal = 0;
    let totalP = 0;
    let totalC = 0;
    let totalF = 0;
    let totalFiber = 0;

    mealData.detections.forEach((d) => {
      const hint = d.default_nutrition_hint;
      if (hint && hint.supported !== false) {
        totalCal += parseFloat(hint.calories_kcal ?? hint.calories) || 0;
        totalP += parseFloat(hint.protein_g) || 0;
        totalC += parseFloat(hint.carbs_g ?? hint.carbohydrates_g) || 0;
        totalF += parseFloat(hint.fat_g) || 0;
        totalFiber += parseFloat(hint.fiber_g) || 0;
      }
    });

    // Optional LLM summary enrichment (never fails the real YOLO result)
    let llmSummary = null;
    try {
      const prompt = `Analyze this meal: ${detectedNames.join(', ')} providing Total Calories: ${Math.round(totalCal)} kcal, Protein: ${Math.round(totalP)}g, Carbs: ${Math.round(totalC)}g, Fats: ${Math.round(totalF)}g. Write a brief 2-sentence summary explaining its nutritional value for workout recovery and fitness in simple language.`;
      llmSummary = await generateNemotronSummary(prompt);
    } catch (llmErr) {
      console.warn(`[MealAI LLM Summary Warning] ${llmErr.message}`);
    }

    return res.json({
      success: true,
      image_url: imageUrl,
      detected_foods: detectedNames,
      detections: mealData.detections,
      calories: Math.round(totalCal),
      protein: Math.round(totalP),
      carbs: Math.round(totalC),
      fats: Math.round(totalF),
      fiber: Math.round(totalFiber),
      confidence: mealData.detections[0]?.confidence ?? null,
      inference_time_ms: mealData.inference_time_ms ?? null,
      model_version: mealData.model_version || null,
      llm_model: llmSummary ? 'nvidia/nemotron-3-ultra-550b-a55b' : null,
      llm_summary: llmSummary
    });
  } catch (aiErr) {
    console.error(`[MealAI Request Failed] ${aiErr.message}`);
    if (aiErr.name === 'AbortError') {
      return res.status(504).json({
        success: false,
        error_code: 'MEAL_AI_TIMEOUT',
        message: 'MealAI YOLO service timed out after 30 seconds. Please try again.'
      });
    }
    return res.status(502).json({
      success: false,
      error_code: 'MEAL_AI_UNREACHABLE',
      message: `Unable to reach MealAI YOLO service: ${aiErr.message}`
    });
  } finally {
    clearTimeout(timeoutId);
    cleanupTempFile();
  }
};

module.exports = {
  getTodayLog,
  logMeal,
  getNutritionHistory,
  analyzeMealImage
};
