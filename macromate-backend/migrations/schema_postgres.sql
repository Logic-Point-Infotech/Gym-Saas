-- macromate-backend/migrations/schema_postgres.sql
-- Clean PostgreSQL Production/Development Schema for Vyayamai Platform

-- 1. Gyms Table (Gym Admin Scoping)
CREATE TABLE IF NOT EXISTS gyms (
    id TEXT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    address TEXT,
    location_lat DECIMAL(10,8),
    location_lng DECIMAL(11,8),
    owner_id TEXT,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table (CUID string keys, permanent member_id, gym_id reference)
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'CLIENT', -- 'CLIENT', 'TRAINER', 'ADMIN'
    member_id VARCHAR(30) UNIQUE NOT NULL, -- Permanent: 'VM-YYYY-XXXXX' or 'VT-YYYY-TXXXX'
    gym_id TEXT NULL, -- Linked upon Gym Admin recruitment
    phone VARCHAR(20),
    avatar_url TEXT,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    approval_status VARCHAR(20) DEFAULT 'APPROVED',
    onboarding_completed BOOLEAN DEFAULT TRUE,
    is_email_verified BOOLEAN DEFAULT TRUE,
    is_deleted BOOLEAN DEFAULT FALSE,
    last_login TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_member_id ON users(member_id);
CREATE INDEX IF NOT EXISTS idx_users_gym_id ON users(gym_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 3. Atomic Sequence Counter Table for Permanent ID Generation
CREATE TABLE IF NOT EXISTS member_id_sequences (
    seq_type VARCHAR(20) PRIMARY KEY, -- 'CLIENT', 'TRAINER'
    seq_year INT NOT NULL,
    current_val INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 4. Gym Associations History Table
CREATE TABLE IF NOT EXISTS gym_associations_history (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT NOT NULL,
    role VARCHAR(20) NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMPTZ NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE' -- 'ACTIVE', 'LEFT', 'REMOVED'
);

CREATE INDEX IF NOT EXISTS idx_assoc_user ON gym_associations_history(user_id);
CREATE INDEX IF NOT EXISTS idx_assoc_gym ON gym_associations_history(gym_id);

-- 5. Gym Admin Audit Logs Table
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL,
    gym_id TEXT NOT NULL,
    action_type VARCHAR(50) NOT NULL, -- 'RECRUIT_CLIENT', 'RECRUIT_TRAINER', 'REMOVE_MEMBER', 'ALLOCATE_TRAINER'
    target_user_id TEXT NOT NULL,
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_gym ON admin_audit_logs(gym_id);
CREATE INDEX IF NOT EXISTS idx_audit_admin ON admin_audit_logs(admin_id);

-- 6. Per-Gym Integration API Keys Table
CREATE TABLE IF NOT EXISTS integration_api_keys (
    id TEXT PRIMARY KEY,
    key_hash VARCHAR(255) NOT NULL UNIQUE,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
    admin_id TEXT NOT NULL,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMPTZ NULL,
    last_used_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_integration_keys_gym ON integration_api_keys(gym_id);
CREATE INDEX IF NOT EXISTS idx_integration_keys_hash ON integration_api_keys(key_hash);

-- 7. Client Profiles
CREATE TABLE IF NOT EXISTS client_profiles (
    id SERIAL PRIMARY KEY,
    client_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    age INT,
    gender VARCHAR(20),
    height_cm DECIMAL(5,2),
    weight_kg DECIMAL(5,2),
    bmi DECIMAL(5,2),
    fitness_goal VARCHAR(50),
    dietary_preference VARCHAR(50),
    activity_level VARCHAR(50),
    daily_calorie_target INT DEFAULT 2200,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 8. Trainer Profiles
CREATE TABLE IF NOT EXISTS trainer_profiles (
    trainer_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(100) DEFAULT 'Certified Master Trainer',
    specialization VARCHAR(100) DEFAULT 'Hypertrophy & Functional Strength',
    experience_years INT DEFAULT 5,
    rating DECIMAL(3,2) DEFAULT 4.9,
    bio TEXT,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 9. Membership Plans (Admin Managed)
CREATE TABLE IF NOT EXISTS membership_plans (
    id SERIAL PRIMARY KEY,
    gym_id TEXT NOT NULL,
    name VARCHAR(100) NOT NULL,
    tier VARCHAR(50) NOT NULL, -- 'Silver', 'Gold', 'Diamond'
    duration_months INT NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    includes_trainer BOOLEAN DEFAULT FALSE,
    description TEXT,
    benefits JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 10. Memberships (Client Subscriptions)
CREATE TABLE IF NOT EXISTS memberships (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT NOT NULL,
    plan_id INT REFERENCES membership_plans(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    amount_paid DECIMAL(10,2) DEFAULT 0,
    payment_status VARCHAR(20) DEFAULT 'paid',
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_memberships_client_id ON memberships(client_id);
CREATE INDEX IF NOT EXISTS idx_memberships_gym_id ON memberships(gym_id);

-- 11. Trainer Allocations (Admin Assignment)
CREATE TABLE IF NOT EXISTS trainer_allocations (
    id TEXT PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    trainer_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT,
    assigned_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    unallocated_at TIMESTAMPTZ NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_allocations_client ON trainer_allocations(client_id);
CREATE INDEX IF NOT EXISTS idx_allocations_trainer ON trainer_allocations(trainer_id);

-- 12. Messages (Client-Trainer Direct Messaging)
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    sender_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    receiver_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT,
    message TEXT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(sender_id, receiver_id);

-- 13. Appointments (Trainer Scheduling)
CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    trainer_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT,
    title VARCHAR(100) DEFAULT 'Consultation & Personal Session',
    scheduled_at TIMESTAMPTZ NOT NULL,
    duration_minutes INT DEFAULT 45,
    status VARCHAR(20) DEFAULT 'scheduled', -- 'scheduled', 'completed', 'cancelled'
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 14. Client Health Metrics
CREATE TABLE IF NOT EXISTS client_health_metrics (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    weight_kg DECIMAL(5,2),
    bmi DECIMAL(5,2),
    body_fat_percentage DECIMAL(5,2),
    muscle_mass_kg DECIMAL(5,2),
    blood_report_url TEXT,
    blood_report_json JSONB,
    notes TEXT,
    recorded_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 15. Daily Nutrition Logs
CREATE TABLE IF NOT EXISTS daily_nutrition_logs (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    log_date DATE DEFAULT CURRENT_DATE,
    total_calories INT DEFAULT 0,
    total_protein DECIMAL(5,2) DEFAULT 0,
    total_carbs DECIMAL(5,2) DEFAULT 0,
    total_fat DECIMAL(5,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 16. Meal Entries
CREATE TABLE IF NOT EXISTS meal_entries (
    id SERIAL PRIMARY KEY,
    log_id INT REFERENCES daily_nutrition_logs(id) ON DELETE CASCADE,
    meal_type VARCHAR(50), -- 'BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'
    detected_foods JSONB,
    total_calories INT,
    total_protein DECIMAL(5,2) DEFAULT 0,
    total_carbs DECIMAL(5,2) DEFAULT 0,
    total_fat DECIMAL(5,2) DEFAULT 0,
    image_url TEXT,
    logged_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 17. Exercises Catalogue
CREATE TABLE IF NOT EXISTS exercises (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    muscle_group VARCHAR(50),
    equipment VARCHAR(50),
    description TEXT
);

-- 18. Workout Plans
CREATE TABLE IF NOT EXISTS workout_plans (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    trainer_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    split_type VARCHAR(50),
    is_published BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 19. Workout Days & Exercises
CREATE TABLE IF NOT EXISTS workout_days (
    id SERIAL PRIMARY KEY,
    plan_id INT REFERENCES workout_plans(id) ON DELETE CASCADE,
    day_name VARCHAR(50),
    focus VARCHAR(100),
    day_number INT
);

CREATE TABLE IF NOT EXISTS workout_day_exercises (
    id SERIAL PRIMARY KEY,
    day_id INT REFERENCES workout_days(id) ON DELETE CASCADE,
    exercise_id INT REFERENCES exercises(id) ON DELETE CASCADE,
    sets INT,
    reps INT,
    rest_seconds INT,
    order_index INT
);

-- 20. Workout Logs & Set Tracking
CREATE TABLE IF NOT EXISTS workout_logs (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT REFERENCES workout_plans(id) ON DELETE CASCADE,
    day_id INT REFERENCES workout_days(id) ON DELETE CASCADE,
    logged_date DATE DEFAULT CURRENT_DATE,
    duration_minutes INT DEFAULT 0,
    notes TEXT,
    completed_sets INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workout_set_logs (
    id SERIAL PRIMARY KEY,
    workout_log_id INT REFERENCES workout_logs(id) ON DELETE CASCADE,
    exercise_id INT REFERENCES exercises(id) ON DELETE CASCADE,
    set_number INT,
    reps_done INT,
    weight_kg DECIMAL(5,2),
    is_completed BOOLEAN DEFAULT TRUE
);

-- 21. Diet Plans
CREATE TABLE IF NOT EXISTS diet_plans (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    trainer_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    daily_calories INT DEFAULT 2200,
    daily_protein DECIMAL(5,2) DEFAULT 150,
    daily_carbs DECIMAL(5,2) DEFAULT 220,
    daily_fat DECIMAL(5,2) DEFAULT 65,
    meal_schedule JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 22. Notifications
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50),
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 23. Attendance
CREATE TABLE IF NOT EXISTS attendance (
    id SERIAL PRIMARY KEY,
    user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    gym_id TEXT,
    check_in_time TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    check_out_time TIMESTAMPTZ
);
