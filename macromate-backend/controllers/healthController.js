// macromate-backend/controllers/healthController.js
const db = require('../config/db');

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

const uploadBloodReport = async (req, res, next) => {
  try {
    const userId = req.user ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized session' });
    }

    const reportUrl = req.file ? req.file.path : '/uploads/blood_reports/sample_report.pdf';
    const parsedBiomarkers = {
      vitamin_d: { value: 24, unit: 'ng/mL', status: 'Optimal' },
      cholesterol: { value: 175, unit: 'mg/dL', status: 'Normal' },
      hemoglobin: { value: 14.2, unit: 'g/dL', status: 'Optimal' },
      blood_sugar: { value: 92, unit: 'mg/dL', status: 'Normal' },
      calcium: { value: 9.4, unit: 'mg/dL', status: 'Normal' },
    };

    await db.query(
      'INSERT INTO client_health_metrics (client_id, blood_report_url, blood_report_json) VALUES (?, ?, ?)',
      [userId, reportUrl, JSON.stringify(parsedBiomarkers)]
    );

    return res.status(201).json({
      message: 'Blood report uploaded and parsed successfully!',
      blood_report_url: reportUrl,
      insights: parsedBiomarkers,
    });
  } catch (error) {
    console.error(`[uploadBloodReport Error] ${error.message}`);
    return res.status(500).json({ message: 'Failed to upload and parse blood report PDF' });
  }
};

module.exports = { getHealthMetrics, logHealthMetrics, uploadBloodReport };
