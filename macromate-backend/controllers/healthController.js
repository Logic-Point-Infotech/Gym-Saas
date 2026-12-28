// macromate-backend/controllers/healthController.js
const db = require('../config/db');
const fs = require('fs');
const { generateGemmaText } = require('../utils/gemmaLlmService');

const getHealthMetrics = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const [rows] = await db.query(
      'SELECT * FROM client_health_metrics WHERE client_id = ? ORDER BY recorded_at DESC LIMIT 20',
      [userId]
    );

    return res.json(rows || []);
  } catch (error) {
    console.error(`[getHealthMetrics Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to retrieve health metrics' });
  }
};

const logHealthMetrics = async (req, res, next) => {
  const { weight_kg, body_fat_percentage, muscle_mass_kg, notes } = req.body;
  const userId = req.user ? req.user.id : null;

  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  try {
    const [profile] = await db.query('SELECT height_cm FROM client_profiles WHERE client_id = ?', [userId]);
    const height_cm = (profile && profile[0]?.height_cm) || 170;
    const height_m = height_cm / 100;
    const weightVal = parseFloat(weight_kg) || 70.0;
    const bmi = height_m > 0 ? (weightVal / (height_m * height_m)).toFixed(1) : 24.2;

    const connection = await db.getConnection();
    try {
      await connection.beginTransaction();

      await connection.query(
        'INSERT INTO client_health_metrics (client_id, weight_kg, bmi, body_fat_percentage, muscle_mass_kg, notes) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, weightVal, bmi, parseFloat(body_fat_percentage) || 18.0, parseFloat(muscle_mass_kg) || 34.5, notes || '']
      );

      await connection.query(
        'UPDATE client_profiles SET weight_kg = ?, bmi = ? WHERE client_id = ?',
        [weightVal, bmi, userId]
      );

      await connection.commit();
      return res.status(201).json({ message: 'Health metrics logged successfully', bmi, weight_kg: weightVal });
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error(`[logHealthMetrics Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to log health metrics' });
  }
};

/**
 * Uploads and parses medical blood/health reports via Blood Report AI or Health Report AI + Nemotron 3 Ultra 550B LLM.
 */
const uploadBloodReport = async (req, res, next) => {
  const userId = req.user ? req.user.id : null;
  if (!userId) {
    return res.status(401).json({ message: 'Unauthorized session' });
  }

  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'No report document file provided for medical AI analysis.'
    });
  }

  const reportUrl = req.file.path || `/uploads/blood_reports/${req.file.filename}`;
  const bloodAiUrl = process.env.BLOOD_REPORT_AI_URL;
  const healthAiUrl = process.env.HEALTH_REPORT_AI_URL;
  let parsedBiomarkers = null;

  // 1. Forward to Deployed Blood Report OCR/Extraction Service if configured
  const targetUrl = (bloodAiUrl || healthAiUrl || '').trim();
  if (targetUrl) {
    try {
      const fileBuffer = fs.readFileSync(req.file.path);
      const mimeType = req.file.mimetype || (req.file.originalname.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      const blob = new Blob([fileBuffer], { type: mimeType });
      const formData = new FormData();
      formData.append('file', blob, req.file.originalname || 'report.pdf');

      const serviceHeaders = {};
      if (process.env.VYAYAMAI_SERVICE_API_KEY) {
        serviceHeaders.Authorization = `Bearer ${process.env.VYAYAMAI_SERVICE_API_KEY}`;
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: serviceHeaders,
        body: formData,
      });

      if (response.ok) {
        const aiData = await response.json();
        parsedBiomarkers = aiData.extracted_data || aiData.biomarkers || aiData.insights || null;
      }
    } catch (aiErr) {
      console.warn(`[BloodReportAI Remote Warning] ${aiErr.message}`);
    }
  }

  // Never fabricate synthetic lab values if extraction service is unavailable
  if (!parsedBiomarkers || typeof parsedBiomarkers !== 'object' || Object.keys(parsedBiomarkers).length === 0) {
    return res.status(503).json({
      success: false,
      message: 'Lab report extraction service is currently unavailable. No lab values were fabricated. Please try again later or enter your biometrics manually.'
    });
  }

  const biomarkerText = Object.entries(parsedBiomarkers)
    .map(([k, v]) => `${k.replace(/_/g, ' ').toUpperCase()}: ${v.value} ${v.unit} (${v.status})`)
    .join(', ');

  const prompt = `Summarize these uploaded lab report values in clear, educational wellness language (do not diagnose conditions or prescribe treatments):
${biomarkerText}

Provide a clear 4-section wellness summary:
1. OVERVIEW: Highlight which values fall within or outside standard printed reference ranges.
2. ENERGY & METABOLIC WELLNESS: Explain what the listed glucose/HbA1c values represent in general wellness terms.
3. CARDIOVASCULAR WELLNESS: Explain what the listed lipid values represent in general wellness terms.
4. GENERAL LIFESTYLE HABITS: Suggest 3 general fitness and nutrition habits and remind the user to review their report with a qualified physician.`;

  const llmSummary = await generateGemmaText(
    prompt,
    'You are VyayamAI Wellness Assistant. Explain lab values clearly for educational and fitness wellness purposes only. Never diagnose medical conditions or replace a licensed physician. Always include a brief reminder to consult a healthcare professional.',
    1500
  );

  // Standardized, neutral, non-diagnostic Health Report AI response schema
  const structuredMarkers = Object.entries(parsedBiomarkers).map(([k, v]) => {
    const rawStatus = String(v?.status || '').toLowerCase();
    let flag = 'in_range';
    if (/low|below/.test(rawStatus)) flag = 'below_range';
    else if (/high|above|elevat/.test(rawStatus)) flag = 'above_range';
    else if (/border/.test(rawStatus)) flag = 'borderline';
    return {
      name: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value: v?.value ?? null,
      unit: v?.unit || '',
      reference_range: v?.reference_range || v?.range || 'Not printed',
      flag,
      confidence: Number.isFinite(Number(v?.confidence)) ? Number(v.confidence) : null,
      needs_confirmation: Number.isFinite(Number(v?.confidence)) ? Number(v.confidence) < 0.85 : false,
    };
  });

  const structuredReport = {
    report_meta: {
      report_date: new Date().toISOString().split('T')[0],
      status: structuredMarkers.some((m) => m.needs_confirmation) ? 'needs_confirmation' : 'confirmed',
    },
    summary: llmSummary,
    markers: structuredMarkers,
    lifestyle_notes: [
      'Maintain regular sleep (7–8 hours) and hydration alongside your training plan.',
      'Share this report directly with a qualified physician before changing diet or supplements.',
    ],
    disclaimer: 'For informational and wellness purposes only — not medical advice, diagnosis, or treatment. Always consult a qualified physician.',
  };

  try {
    // Look up actual user weight & BMI instead of hardcoded defaults
    const [profileRows] = await db.query(
      'SELECT weight_kg, bmi FROM client_profiles WHERE client_id = ? LIMIT 1',
      [userId]
    ).catch(() => [[]]);
    const currentWeight = profileRows?.[0]?.weight_kg ?? null;
    const currentBmi = profileRows?.[0]?.bmi ?? null;

    await db.query(
      'INSERT INTO client_health_metrics (id, client_id, weight_kg, bmi, notes, blood_report_json) VALUES (?, ?, ?, ?, ?, ?)',
      ['health_' + Date.now(), userId, currentWeight, currentBmi, 'Lab Report Wellness Summary', JSON.stringify(parsedBiomarkers)]
    );

    return res.status(201).json({
      success: true,
      message: 'Lab report uploaded and summarized successfully.',
      blood_report_url: reportUrl,
      insights: parsedBiomarkers,
      structured_report: structuredReport,
      llm_summary: llmSummary,
      disclaimer: structuredReport.disclaimer
    });
  } catch (error) {
    console.error(`[uploadBloodReport Error] ${error.message}`);
    return res.status(500).json({
      success: false,
      message: 'Unable to save lab report summary right now.'
    });
  }
};

module.exports = { getHealthMetrics, logHealthMetrics, uploadBloodReport };
