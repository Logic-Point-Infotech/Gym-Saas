const db = require('../config/db');
const bcrypt = require('bcryptjs');

async function seedPresentationData() {
  try {
    console.log('[SEED] Starting Presentation Accounts & Heavy Demo Data Seeding...');

    const timestamp = Date.now();
    const gymId = 'gym_mumbai_001';
    const ownerId = 'usr_owner_demo';
    const trainerId = 'usr_test_trainer_1';
    const clientId = 'usr_test_client_1';

    // Password hash for 'password123'
    const passwordHash = await bcrypt.hash('password123', 10);

    // 1. Ensure Gym Owner User exists
    await db.query(`
      INSERT INTO users (id, name, email, password_hash, role, member_id, status, updated_at)
      VALUES (?, 'Admin Master', 'admin@vyayamai.com', ?, 'ADMIN', 'VM-ADM-001', 'ACTIVE', NOW())
      ON CONFLICT (id) DO UPDATE SET updated_at = NOW()
    `, [ownerId, passwordHash]).catch(() => {});

    // 2. Ensure Master Gym exists
    await db.query(`
      INSERT INTO gyms (id, name, owner_id, status, updated_at)
      VALUES (?, 'VyayamAI Master Fitness Club', ?, 'ACTIVE', NOW())
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, status = 'ACTIVE'
    `, [gymId, ownerId]).catch(() => {});

    // 3. Create Test Trainer Account (testtrainer1)
    await db.query(`
      INSERT INTO users (id, name, email, password_hash, role, member_id, gym_id, status, updated_at)
      VALUES (?, 'Coach TestTrainer1', 'testtrainer1@vyayamai.com', ?, 'TRAINER', 'VT-2026-T001', ?, 'ACTIVE', NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        password_hash = EXCLUDED.password_hash,
        gym_id = EXCLUDED.gym_id,
        status = 'ACTIVE'
    `, [trainerId, passwordHash, gymId]);

    // Insert/Update Trainer Profile
    await db.query(`
      INSERT INTO trainer_profiles (trainer_id, specialization, experience_years, bio)
      VALUES (?, 'Elite Hypertrophy & Athletic Transformation', 8, 'Certified Master Strength Coach specializing in athletic transformation, progressive overload & metabolic optimization.')
      ON CONFLICT (trainer_id) DO UPDATE SET
        specialization = EXCLUDED.specialization,
        experience_years = EXCLUDED.experience_years,
        bio = EXCLUDED.bio
    `, [trainerId]);

    // 4. Create Test Client Account (testclient1)
    await db.query(`
      INSERT INTO users (id, name, email, password_hash, role, member_id, gym_id, status, updated_at)
      VALUES (?, 'Athlete TestClient1', 'testclient1@vyayamai.com', ?, 'CLIENT', 'VM-2026-0001', ?, 'ACTIVE', NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        password_hash = EXCLUDED.password_hash,
        gym_id = EXCLUDED.gym_id,
        status = 'ACTIVE'
    `, [clientId, passwordHash, gymId]);

    // Insert/Update Client Profile
    await db.query(`
      INSERT INTO client_profiles (client_id, age, gender, height_cm, weight_kg, bmi, fitness_goal, dietary_preference, daily_calorie_target)
      VALUES (?, 26, 'male', 180, 78.5, 24.2, 'muscle_gain', 'high_protein', 2800)
      ON CONFLICT (client_id) DO UPDATE SET
        height_cm = EXCLUDED.height_cm,
        weight_kg = EXCLUDED.weight_kg,
        bmi = EXCLUDED.bmi,
        fitness_goal = EXCLUDED.fitness_goal,
        daily_calorie_target = EXCLUDED.daily_calorie_target
    `, [clientId]);

    // 5. Connect Client and Trainer in trainer_allocations (Active Allocation)
    await db.query(`
      UPDATE trainer_allocations SET is_active = FALSE WHERE client_id = ?
    `, [clientId]).catch(() => {});

    await db.query(`
      INSERT INTO trainer_allocations (id, trainer_id, client_id, is_active, allocated_at)
      VALUES ('ta_presentation_001', ?, ?, TRUE, NOW() - INTERVAL '30 days')
      ON CONFLICT (id) DO UPDATE SET is_active = TRUE
    `, [trainerId, clientId]);

    // Log in Gym Associations History
    await db.query(`
      INSERT INTO gym_associations_history (id, user_id, gym_id, role, joined_at, status)
      VALUES ('gah_test_client_1', ?, ?, 'CLIENT', NOW() - INTERVAL '60 days', 'ACTIVE')
      ON CONFLICT (id) DO NOTHING
    `, [clientId, gymId]).catch(() => {});

    // 6. Create Active Diamond Membership Plan for testclient1
    await db.query(`
      UPDATE memberships SET status = 'expired' WHERE client_id = ?
    `, [clientId]).catch(() => {});

    const notesJson = JSON.stringify({ includes_trainer: true, plan_id: 'plan_diamond_trainer' });
    await db.query(`
      INSERT INTO memberships (id, client_id, "planName", amount, start_date, end_date, status, notes, created_at, updated_at)
      VALUES ('mem_presentation_001', ?, 'Diamond VIP Coaching Plan', 8999.00, NOW() - INTERVAL '15 days', NOW() + INTERVAL '165 days', 'active', ?, NOW(), NOW())
      ON CONFLICT (id) DO UPDATE SET status = 'active', "planName" = 'Diamond VIP Coaching Plan', notes = EXCLUDED.notes
    `, [clientId, notesJson]);

    // 7. Seed Custom Trainer Workout Plan & Workout Days
    await db.query(`DELETE FROM workout_plans WHERE client_id = ?`, [clientId]).catch(() => {});

    const [planRes] = await db.query(`
      INSERT INTO workout_plans (trainer_id, client_id, name, title, description, created_at)
      VALUES (?, ?, 'Diamond 5-Day Hypertrophy Split', 'Diamond 5-Day Hypertrophy Split', 'Progressive Overload Strength & Definition Split', NOW())
      RETURNING id
    `, [trainerId, clientId]);

    const planId = planRes[0].id;

    const daysData = [
      {
        day_name: 'Monday',
        focus: 'Legs & Calves Hypertrophy',
        exercises: [
          { id: 'ex_101', name: 'Barbell Back Squats', sets: 4, reps: '10-12 reps', instructions: 'Deep squat below parallel, drive through heels.' },
          { id: 'ex_102', name: 'Romanian Deadlifts', sets: 4, reps: '12 reps', instructions: 'Hinge at hips, stretch hamstrings.' },
          { id: 'ex_103', name: 'Incline Leg Press', sets: 3, reps: '15 reps', instructions: 'Controlled descent, squeeze quads.' },
          { id: 'ex_104', name: 'Standing Calf Raises', sets: 4, reps: '20 reps', instructions: 'Full extension at top pause 2 sec.' }
        ]
      },
      {
        day_name: 'Tuesday',
        focus: 'Chest & Triceps Power',
        exercises: [
          { id: 'ex_105', name: 'Incline Dumbbell Press', sets: 4, reps: '10 reps', instructions: '30-degree incline bench, drive dumbbell up.' },
          { id: 'ex_106', name: 'Barbell Flat Bench Press', sets: 4, reps: '8-10 reps', instructions: 'Arch upper back, retract shoulder blades.' },
          { id: 'ex_107', name: 'Cable Flyes', sets: 3, reps: '15 reps', instructions: 'Squeeze chest at peak contraction.' },
          { id: 'ex_108', name: 'Triceps Rope Pushdowns', sets: 4, reps: '12 reps', instructions: 'Elbows locked to sides.' }
        ]
      },
      {
        day_name: 'Wednesday',
        focus: 'Back & Biceps Thickness',
        exercises: [
          { id: 'ex_109', name: 'Wide-Grip Lat Pulldowns', sets: 4, reps: '10-12 reps', instructions: 'Pull to upper chest, retract lats.' },
          { id: 'ex_110', name: 'Seated Rows', sets: 4, reps: '12 reps', instructions: 'Chest out, drive elbows backward.' },
          { id: 'ex_111', name: 'Single-Arm Dumbbell Row', sets: 3, reps: '10 reps', instructions: 'Pull to hip crease.' },
          { id: 'ex_112', name: 'Incline Dumbbell Bicep Curls', sets: 4, reps: '12 reps', instructions: 'Strict movement, full stretch.' }
        ]
      },
      {
        day_name: 'Thursday',
        focus: 'Shoulders & Traps Definition',
        exercises: [
          { id: 'ex_113', name: 'Standing Overhead Military Press', sets: 4, reps: '10 reps', instructions: 'Barbell overhead press, core tight.' },
          { id: 'ex_114', name: 'Dumbbell Lateral Raises', sets: 4, reps: '15 reps', instructions: 'Lead with elbows for lateral delts.' },
          { id: 'ex_115', name: 'Face Pulls', sets: 4, reps: '15 reps', instructions: 'Rear delt & rotator cuff health.' }
        ]
      },
      {
        day_name: 'Friday',
        focus: 'Arms & Core Conditioning',
        exercises: [
          { id: 'ex_116', name: 'Barbell EZ-Curl', sets: 4, reps: '12 reps', instructions: 'Squeeze biceps at top.' },
          { id: 'ex_117', name: 'Skull Crushers', sets: 4, reps: '12 reps', instructions: 'Lower bar to forehead smoothly.' },
          { id: 'ex_118', name: 'Hanging Leg Raises', sets: 4, reps: '15 reps', instructions: 'Engage lower abs, no swinging.' }
        ]
      }
    ];

    for (const d of daysData) {
      await db.query(
        `INSERT INTO workout_days (plan_id, day_name, focus, exercises)
         VALUES (?, ?, ?, ?)`,
        [planId, d.day_name, d.focus, JSON.stringify(d.exercises)]
      );
    }

    // 8. Seed Custom Trainer Diet Plan
    await db.query(`DELETE FROM diet_plans WHERE client_id = ?`, [clientId]).catch(() => {});

    const mealSchedule = [
      { meal_type: 'Breakfast (8:00 AM)', time_slot: '8:00 AM', target_calories: 650, items: ['4 Whole Eggs + 2 Whites Scrambled', 'Oatmeal with Almonds & Whey Scoop', '1 Cup Black Coffee'] },
      { meal_type: 'Lunch (1:30 PM)', time_slot: '1:30 PM', target_calories: 750, items: ['200g Grilled Chicken Breast / Paneer Tikka', '1.5 Cups Brown Rice / 2 Tandoori Roti', '1 Bowl Yellow Dal Tadka', 'Fresh Salad'] },
      { meal_type: 'Evening Snack (5:30 PM)', time_slot: '5:30 PM', target_calories: 400, items: ['1 Scoop Whey Protein Isolate Shake', 'Handful Almonds & Walnuts', '1 Large Banana'] },
      { meal_type: 'Dinner (8:30 PM)', time_slot: '8:30 PM', target_calories: 600, items: ['200g Cottage Cheese / Tofu / Fish Curry', '2 Whole Wheat Rotis', '1 Bowl Steamed Broccoli & Green Beans'] }
    ];

    await db.query(`
      INSERT INTO diet_plans (trainer_id, client_id, title, daily_calories, daily_protein, daily_carbs, daily_fat, meals_json, created_at, updated_at)
      VALUES (?, ?, 'High-Protein 2800 kcal Lean Muscle Strategy', 2800, 185, 310, 75, ?, NOW(), NOW())
    `, [trainerId, clientId, JSON.stringify(mealSchedule)]);

    // 9. Seed Chat Conversation History
    await db.query(`DELETE FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)`, [trainerId, clientId, clientId, trainerId]).catch(() => {});

    const messagesData = [
      { sender: trainerId, receiver: clientId, msg: 'Welcome to VyayamAI Diamond VIP Coaching, Athlete TestClient1! I have assigned your customized 2800 kcal high-protein diet strategy and 5-day hypertrophy split.', offsetMin: 120 },
      { sender: clientId, receiver: trainerId, msg: 'Thank you Coach TestTrainer1! I reviewed the Monday leg day routine. Feeling great and ready to hit the gym targets!', offsetMin: 90 },
      { sender: trainerId, receiver: clientId, msg: 'Awesome energy! Remember to log your completed workout sets in the app and keep your daily hydration at 4 liters.', offsetMin: 60 },
      { sender: clientId, receiver: trainerId, msg: 'Logged my squat session today and uploaded my blood report PDF for Medical AI analysis too!', offsetMin: 30 },
      { sender: trainerId, receiver: clientId, msg: 'Great job! Your blood report biomarkers and macro logs look fantastic. Keep crushing it!', offsetMin: 5 }
    ];

    for (const m of messagesData) {
      await db.query(`
        INSERT INTO messages (sender_id, receiver_id, content, is_read, created_at)
        VALUES (?, ?, ?, TRUE, NOW() - (? * INTERVAL '1 minute'))
      `, [m.sender, m.receiver, m.msg, m.offsetMin]);
    }

    // 10. Seed Health Metrics & Medical AI Blood Report Insights
    await db.query(`DELETE FROM client_health_metrics WHERE client_id = ?`, [clientId]).catch(() => {});

    const sampleBiomarkers = {
      vitamin_d: { value: 38, unit: 'ng/mL', status: 'Optimal' },
      total_cholesterol: { value: 165, unit: 'mg/dL', status: 'Normal' },
      hemoglobin: { value: 15.2, unit: 'g/dL', status: 'Optimal' },
      fasting_glucose: { value: 88, unit: 'mg/dL', status: 'Normal' },
      hba1c: { value: 5.2, unit: '%', status: 'Normal' },
      vitamin_b12: { value: 540, unit: 'pg/mL', status: 'Optimal' },
      serum_calcium: { value: 9.8, unit: 'mg/dL', status: 'Normal' },
      thyroid_tsh: { value: 1.8, unit: 'uIU/mL', status: 'Optimal' },
      triglycerides: { value: 110, unit: 'mg/dL', status: 'Normal' }
    };

    await db.query(`
      INSERT INTO client_health_metrics (id, client_id, weight_kg, bmi, body_fat_percent, notes, blood_report_json, recorded_at)
      VALUES ('health_pres_001', ?, 78.5, 24.2, 14.5, 'Medical AI Blood Lab Report - All Parameters Optimal', ?, NOW())
    `, [clientId, JSON.stringify(sampleBiomarkers)]);

    // 11. Seed Workout Logs History for Client
    await db.query(`DELETE FROM workout_logs WHERE client_id = ?`, [clientId]).catch(() => {});

    for (let i = 1; i <= 7; i++) {
      await db.query(`
        INSERT INTO workout_logs (client_id, logged_date, notes)
        VALUES (?, CURRENT_DATE - (? * INTERVAL '1 day'), ?)
      `, [clientId, i, `Completed Training Day ${i} - High Intensity Session`]);
    }

    // 12. Seed Daily Nutrition Logs History
    await db.query(`DELETE FROM daily_nutrition_logs WHERE client_id = ?`, [clientId]).catch(() => {});

    for (let i = 0; i <= 7; i++) {
      await db.query(`
        INSERT INTO daily_nutrition_logs (client_id, log_date, total_calories, total_protein, total_carbs, total_fat)
        VALUES (?, CURRENT_DATE - (? * INTERVAL '1 day'), 2780, 182, 305, 72)
      `, [clientId, i]);
    }

    // 13. Audit Log for Admin Dashboard Visibility
    const auditId = 'audit_presentation_' + timestamp;
    await db.query(`
      INSERT INTO admin_audit_logs (id, admin_id, gym_id, action_type, target_user_id, details, created_at)
      VALUES (?, ?, ?, 'ALLOCATE_TRAINER', ?, ?, NOW())
    `, [auditId, ownerId, gymId, clientId, JSON.stringify({
      client_name: 'Athlete TestClient1',
      client_member_id: 'VM-2026-0001',
      trainer_name: 'Coach TestTrainer1',
      trainer_member_id: 'VT-2026-T001',
      membership_plan: 'Diamond VIP Coaching Plan'
    })]).catch(() => {});

    console.log('\n==========================================================');
    console.log('🎉 PRESENTATION ACCOUNTS SEEDED SUCCESSFULLY ON DATABASE!');
    console.log('==========================================================');
    console.log('1. CLIENT ACCOUNT CREDENTIALS:');
    console.log('   - Email: testclient1@vyayamai.com');
    console.log('   - Member ID: VM-2026-0001');
    console.log('   - Password: password123');
    console.log('   - Membership: Diamond VIP Coaching Plan (ACTIVE)');
    console.log('   - Personal Coach: Coach TestTrainer1 (VT-2026-T001)\n');
    console.log('2. TRAINER ACCOUNT CREDENTIALS:');
    console.log('   - Email: testtrainer1@vyayamai.com');
    console.log('   - Trainer ID: VT-2026-T001');
    console.log('   - Password: password123');
    console.log('   - Gym: VyayamAI Master Fitness Club (gym_mumbai_001)');
    console.log('   - Assigned Client: Athlete TestClient1 (VM-2026-0001)\n');
    console.log('3. ADMIN DASHBOARD INTEGRATION:');
    console.log('   - Gym ID: gym_mumbai_001');
    console.log('   - Association History & Audit Logs: Active & Synchronized');
    console.log('==========================================================\n');

  } catch (err) {
    console.error('❌ SEEDING FAILED:', err.stack || err.message);
  } finally {
    await db.pool.end();
  }
}

seedPresentationData();
