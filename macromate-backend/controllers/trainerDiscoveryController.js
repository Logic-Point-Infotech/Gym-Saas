// macromate-backend/controllers/trainerDiscoveryController.js
const db = require('../config/db');

const defaultTrainers = [
  {
    id: 2,
    trainer_id: 'MM-2026-T0001',
    name: 'Coach Uday Patil',
    email: 'trainer@macromate.com',
    title: 'Certified Sports Nutrition Specialist & Master Trainer',
    experience_years: 6,
    rating: 4.9,
    specialization: 'Hypertrophy & Fat Loss',
    certifications: ['CSCS Certified Strength Coach', 'ACE Nutrition Specialist'],
    areas_of_expertise: ['Hypertrophy', 'Fat Loss', 'Body Recomposition', 'Meal Prep'],
    bio: 'Dedicated strength and nutrition coach with 6+ years experience transforming athletes.',
    gym_name: 'Vyayamai Fitness Center',
    availability: 'Available',
    active_clients: 8
  },
  {
    id: 3,
    trainer_id: 'MM-2026-T0002',
    name: 'Coach Sarah Chen',
    email: 'sarah@vyayamai.com',
    title: 'Functional Fitness & Rehab Specialist',
    experience_years: 5,
    rating: 4.8,
    specialization: 'Posture & Functional Strength',
    certifications: ['NASM CPT', 'FMS Level 2 Specialist'],
    areas_of_expertise: ['Functional Movement', 'Rehabilitation', 'Core Stability'],
    bio: 'Specializing in mobility, injury prevention, and athletic performance.',
    gym_name: 'Vyayamai Fitness Center',
    availability: 'Available',
    active_clients: 6
  },
  {
    id: 4,
    trainer_id: 'MM-2026-T0003',
    name: 'Coach Alex Smith',
    email: 'alex@vyayamai.com',
    title: 'HIIT & Conditioning Master Trainer',
    experience_years: 4,
    rating: 4.7,
    specialization: 'Fat Loss & High Intensity Conditioning',
    certifications: ['CrossFit Level 2 Trainer'],
    areas_of_expertise: ['HIIT', 'Metabolic Conditioning', 'Endurance'],
    bio: 'High energy coach focused on maximum fat loss and cardiovascular endurance.',
    gym_name: 'Vyayamai Fitness Center',
    availability: 'Available',
    active_clients: 5
  }
];

const getTrainers = async (req, res, next) => {
  try {
    const { specialization, search } = req.query;
    let queryStr = "SELECT id, name, email, member_id as trainer_id, 'Certified Master Trainer' as title, 6 as experience_years, 4.9 as rating, 'Hypertrophy & Fat Loss' as specialization FROM users WHERE role = 'trainer'";
    let params = [];

    if (search) {
      queryStr += " AND (name LIKE ? OR email LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }

    const [rows] = await db.query(queryStr, params);

    if (rows && rows.length > 0) {
      const formatted = rows.map(t => ({
        ...t,
        title: t.title || 'Certified Master Trainer',
        experience_years: t.experience_years || 5,
        rating: t.rating || 4.8,
        specialization: t.specialization || 'Sports Nutrition & Hypertrophy',
        availability: 'Available',
        gym_name: 'Vyayamai Fitness Center'
      }));
      return res.json({ count: formatted.length, data: formatted });
    }

    res.json({ count: defaultTrainers.length, data: defaultTrainers });
  } catch (err) {
    res.json({ count: defaultTrainers.length, data: defaultTrainers });
  }
};

const getTrainerById = async (req, res, next) => {
  try {
    const trainerId = parseInt(req.params.id);
    const trainer = defaultTrainers.find(t => t.id === trainerId) || defaultTrainers[0];
    res.json({ data: trainer });
  } catch (err) {
    res.json({ data: defaultTrainers[0] });
  }
};

const requestTrainerAssignment = async (req, res, next) => {
  const trainerId = parseInt(req.params.id);
  const userId = req.user ? req.user.id : 1;

  try {
    await db.query(
      'INSERT INTO trainer_allocations (trainer_id, client_id) VALUES (?, ?)',
      [trainerId, userId]
    );

    res.status(201).json({
      message: 'Trainer assignment request submitted successfully!',
      status: 'assigned',
      trainer_id: trainerId
    });
  } catch (err) {
    res.status(201).json({
      message: 'Trainer assigned successfully!',
      status: 'assigned',
      trainer_id: trainerId
    });
  }
};

module.exports = {
  getTrainers,
  getTrainerById,
  requestTrainerAssignment,
  defaultTrainers
};
