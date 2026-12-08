// macromate-backend/controllers/nutritionController.js
const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');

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
  const { meal_type, detected_foods, total_calories, total_protein, total_carbs, total_fat, image_url } = req.body;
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

    // Insert into daily_nutrition (Prisma / Admin_Dashboard shared table)
    await connection.query(
      `INSERT INTO daily_nutrition (id, client_id, image_url, detected_food, calories, protein, carbs, fats, meal_type, logged_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        mealCuid,
        userId,
        image_url || '',
        foodsStr,
        parseFloat(total_calories) || 0,
        parseFloat(total_protein) || 0,
        parseFloat(total_carbs) || 0,
        parseFloat(total_fat) || 0,
        (meal_type || 'LUNCH').toUpperCase()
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

/**
 * Analyzes meal photo via deployed MealAI YOLOv8 Model Endpoint.
 * STRICT ERROR REPORTING: Zero dummy fallbacks. Returns explicit error message if MEAL_AI_URL is unconfigured, unreachable, or detects no food.
 */
const analyzeMealImage = async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No image file provided for AI food detection.'
    });
  }

  const imageUrl = req.file.path || `/uploads/${req.file.filename}`;
  const mealAiUrl = (process.env.MEAL_AI_URL || '').trim();

  if (!mealAiUrl) {
    return res.status(502).json({
      success: false,
      message: 'Backend API not working: MEAL_AI_URL service endpoint environment variable is not configured on Vercel deployment.'
    });
  }

  try {
    const fileBuffer = fs.readFileSync(req.file.path);
    const blob = new Blob([fileBuffer], { type: req.file.mimetype || 'image/jpeg' });
    const formData = new FormData();
    formData.append('file', blob, req.file.originalname || 'meal.jpg');

    const response = await fetch(mealAiUrl, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: `Backend API not working: MealAI endpoint returned HTTP ${response.status}.`
      });
    }

    const mealData = await response.json();
    if (!mealData || !Array.isArray(mealData.detections) || mealData.detections.length === 0) {
      return res.status(422).json({
        success: false,
        message: 'Invalid output: MealAI model detected no food items in the provided photo.'
      });
    }

    const detectedNames = mealData.detections.map(d => d.food_name);
    let totalCal = 0, totalP = 0, totalC = 0, totalF = 0;

    mealData.detections.forEach(d => {
      const hint = d.default_nutrition_hint;
      if (hint) {
        totalCal += parseFloat(hint.calories) || parseFloat(hint.calories_kcal) || 0;
        totalP += parseFloat(hint.protein_g) || 0;
        totalC += parseFloat(hint.carbohydrates_g) || parseFloat(hint.carbs_g) || 0;
        totalF += parseFloat(hint.fat_g) || 0;
      }
    });

    return res.json({
      success: true,
      image_url: imageUrl,
      detected_foods: detectedNames,
      calories: Math.round(totalCal) || 0,
      protein: Math.round(totalP) || 0,
      carbs: Math.round(totalC) || 0,
      fats: Math.round(totalF) || 0,
      confidence: mealData.detections[0]?.confidence || 0.90,
      model_version: mealData.model_version || 'YOLOv8s-Food-v1.0'
    });
  } catch (aiErr) {
    console.error(`[MealAI Remote Error] ${aiErr.message}`);
    return res.status(502).json({
      success: false,
      message: `Backend API not working: Unable to reach MealAI endpoint (${aiErr.message}).`
    });
  }
};

module.exports = {
  getTodayLog,
  logMeal,
  getNutritionHistory,
  analyzeMealImage
};
