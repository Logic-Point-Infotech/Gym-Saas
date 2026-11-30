# 🚀 MacroMate: Comprehensive Master Project Context & Architectural Blueprint

> **Purpose**: This document serves as the absolute source of truth for the **MacroMate** codebase. An AI agent or developer reading this document will possess full context regarding the project's background, complete technical stack, database schema, module integrations, state lifecycles, deployment pipelines, and historical bug resolutions—enabling seamless, instant context continuity.

---

## 1. 📖 Executive Summary & Mission

**MacroMate** (formerly *Vyayamai*) is an enterprise-grade, AI-powered fitness and nutrition ecosystem designed for gym chains, personal trainers, and fitness athletes. It bridges the gap between daily fitness tracking and medical-grade biometrics analysis.

### Core Value Proposition
* **Member App**: AI vision meal camera (instant macro/calorie calculation), blood report PDF marker extraction (Vitamin D, Cholesterol, Hemoglobin, Blood Sugar), interactive workout routines with set logging, and assigned trainer diet guidelines.
* **Trainer Portal**: Multi-client dashboard, AI-generated daily briefings, risk score analysis, automated meal macro analysis, hyper-targeted workout recommendations, and live client biometrics monitoring.
* **Backend Platform**: RESTful Express API hosted on **Vercel Serverless Functions**, backed by a cloud **Supabase PostgreSQL** database.

---

## 2. 📜 History, Evolution & Merge Log

### Phase 1: Expo to Pure React Native CLI Migration
* **Reason**: Expo had native build conflicts with specific document pickers, camera modules, and native vector icon fonts required for offline PDF OCR and camera processing.
* **Action**: Re-initialized as a pure **React Native CLI (v0.74.1)** project (`com.vyayamaiclientapp`), patched `minSdkVersion` to `24`, and linked `react-native-vector-icons` directly into Android Gradle assets (`fonts.gradle`).

### Phase 2: Rebranding to MacroMate & OPD Member ID System
* **Rebranding**: Renamed from *Vyayamai* to *MacroMate* across `app.json`, `package.json`, Android `strings.xml`, navigation stacks, and UI themes.
* **Member ID System**: Implemented permanent OPD-style sequential IDs generated atomically inside database transactions:
  * **Clients**: `MM-YYYY-XXXXX` (e.g., `MM-2026-00001`)
  * **Trainers**: `MM-YYYY-TXXXX` (e.g., `MM-2026-T0001`)

### Phase 3: The Baseline (`gym_automation`) & Current Codebase Merge
* **Restored & Mounted**: Re-integrated unmounted UI screens from HTML baseline specifications into navigation:
  * [DietPlanScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/DietPlanScreen.js) (Timed meals, daily guidelines, trainer lock overlay).
  * [TrainerScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/TrainerScreen.js) (Trainer profile card, rating badge, daily tips, live chat UI).
  * Standalone [BloodReportScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/BloodReportScreen.js) (Rebuilt from placeholder shell to full document/PDF picker, real-time BMI calculator, and multipart upload).
* **Preserved State Architecture**: Kept [AuthContext.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/context/AuthContext.js), [ThemeContext.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/constants/ThemeContext.js) (*Kinetic Dark Theme* `#0A0A12`), and 5-tab [MemberHistoryScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/MemberHistoryScreen.js).

### Phase 4: Production Deployment Evolution (Render → Vercel + Supabase)
* **Initial Cloud**: Render Web Services (`https://gym-saas-j0f7.onrender.com`). Render's 15-minute free tier sleep cycle caused 50-second cold starts and connection timeouts on mobile devices.
* **Vercel Serverless Function**: Migrated backend to **Vercel Serverless Functions** (`https://gym-saas-src.vercel.app/api`).
* **Supabase PostgreSQL**: Connected to cloud Supabase PostgreSQL pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`).

---

## 3. 🛠️ Tech Stack & Environment Specifications

| Layer | Technology / Library | Version / Details |
| :--- | :--- | :--- |
| **Mobile Framework** | React Native CLI (Pure) | `0.74.1` (React `18.2.0`) |
| **Navigation** | React Navigation | `@react-navigation/native` `^6.1.17`, `native-stack` `^6.9.26`, `bottom-tabs` `^6.5.20` |
| **State Management** | React Context API | [AuthContext.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/context/AuthContext.js), [ThemeContext.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/constants/ThemeContext.js) |
| **UI Components** | Custom Styled Components | `react-native-vector-icons`, `react-native-chart-kit`, `react-native-svg` |
| **Camera & Pickers** | Native Pickers | `react-native-image-picker` `^7.1.2`, `react-native-document-picker` `^9.3.1` |
| **Storage** | Async Storage | `@react-native-async-storage/async-storage` `^1.23.1` |
| **Backend Runtime** | Node.js / Express | Node `v18+` / Express `^4.19.2` (Exported as Vercel Serverless Function) |
| **Serverless Host** | Vercel Serverless | `@vercel/node` with catch-all rewrites in `vercel.json` |
| **Database** | Supabase PostgreSQL | `pg` pooler `^8.11.5` on `aws-0-ap-south-1.pooler.supabase.com:6543` |
| **Auth & Security** | JWT & Bcrypt | `jsonwebtoken` `^9.0.2`, `bcryptjs` `^2.4.3` |
| **Development JDK** | Zulu JDK 17 | `OpenJDK 17.0.19 LTS` (`C:\Program Files\Zulu\zulu-17`) |
| **Android Build** | Android SDK & NDK | `compileSdk 34`, `buildTools 34.0.0`, NDK `27.1.12297006` |

---

## 4. 🗂️ Project Directory Layout

```
MacroMate/
├── .artifacts/                      # Agent session logs and execution plans
├── android/                         # Pure Android Native Project
│   ├── app/
│   │   ├── build.gradle             # Application build config (namespace: com.vyayamaiclientapp)
│   │   └── src/main/assets/         # Compiled index.android.bundle JS asset
│   ├── build.gradle                 # Root project Gradle script (compileSdk 34, buildTools 34.0.0)
│   ├── local.properties             # SDK & NDK paths (sdk.dir, ndk.dir)
│   └── gradlew / gradlew.bat        # Gradle wrapper
├── macromate-backend/               # Express / PostgreSQL Node.js Backend
│   ├── config/
│   │   └── db.js                    # PostgreSQL Pool connection wrapper with process.env.DATABASE_URL
│   ├── controllers/
│   │   ├── authController.js        # User register & login logic with JWT generation
│   │   ├── healthController.js      # Health metrics & blood report PDF uploads
│   │   ├── nutritionController.js   # Daily nutrition logs & meal entries
│   │   ├── profileController.js     # User profile, biometrics update & member history
│   │   ├── workoutController.js     # Workout plans & set logging
│   │   ├── attendanceController.js  # Gym check-in attendance
│   │   └── notificationController.js# Notifications & read status
│   ├── middlewares/
│   │   └── authMiddleware.js        # JWT Bearer token authentication middleware
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── profileRoutes.js
│   │   ├── healthRoutes.js
│   │   ├── nutritionRoutes.js
│   │   ├── workoutRoutes.js
│   │   ├── notificationRoutes.js
│   │   ├── attendanceRoutes.js
│   │   └── trainerApiRoutes.js      # Consolidated Trainer Portal API endpoints
│   ├── scripts/
│   │   ├── backfillMemberIds.js     # Backfill sequential member IDs
│   │   └── initDb.js                # Database schema initializer
│   ├── utils/
│   │   └── memberIdGenerator.js     # Atomic sequential Member ID generator
│   ├── api/
│   │   └── index.js                 # Vercel Serverless Function entry point for backend subfolder
│   ├── index.js                     # Express app setup & route mounting
│   ├── vercel.json                  # Vercel serverless rewrite config
│   └── package.json                 # Backend dependencies (express, pg, bcryptjs, jsonwebtoken)
├── api/
│   └── index.js                     # Root Vercel Serverless Function entry point
├── src/                             # React Native Mobile App Frontend
│   ├── api/                         # Named API client modules wrapping native fetch
│   │   ├── client.js                # Base API client (BASE_URL = https://gym-saas-src.vercel.app/api)
│   │   ├── authApi.js               # registerUser, loginUser
│   │   ├── healthApi.js             # getHealthMetrics, logHealthMetrics, uploadBloodReport
│   │   ├── nutritionApi.js          # getTodayLog, logMeal, getNutritionHistory
│   │   ├── profileApi.js            # getProfile, updateProfile, getMemberHistory
│   │   ├── workoutApi.js            # getWorkoutPlan, logWorkout, getWorkoutHistory
│   │   └── notificationApi.js       # getNotifications, markAsRead
│   ├── components/                  # Reusable UI widgets
│   │   ├── CalorieRing.js           # SVG Progress Ring
│   │   ├── MacroCard.js             # Macro breakdown cards (Protein, Carbs, Fats)
│   │   ├── MealLogItem.js           # Meal entry row with image thumbnail
│   │   ├── ExerciseItem.js          # Exercise set/rep checkbox row
│   │   ├── NotificationItem.js
│   │   └── ReportInsightItem.js     # Blood report marker badge (Normal, Low, High)
│   ├── constants/
│   │   ├── theme.js                 # Kinetic Dark Theme tokens (#0A0A12, #1A1A1A, #303030, #E8E840)
│   │   └── ThemeContext.js          # Dynamic Theme React Context
│   ├── context/
│   │   └── AuthContext.js           # Global authentication & active role state
│   ├── hooks/
│   │   └── useFoodAnalysis.js       # AI Meal Camera capture & macro detection state machine
│   ├── navigation/
│   │   ├── AppNavigator.js          # Root navigator (Role Selection -> Auth Stack -> Main App Tabs)
│   │   ├── AuthNavigator.js         # Login, Register, RegistrationSuccess
│   │   └── TabNavigator.js          # Main app tabs (Home, Nutrition, Workouts, Diet Plan, Trainer, Profile)
│   ├── screens/                     # Client App Screens
│   │   ├── SplashScreen.js
│   │   ├── RoleSelectionScreen.js   # Dual portal entry selector (Client App vs Trainer Portal)
│   │   ├── LoginScreen.js           # Member ID / Email authentication
│   │   ├── RegisterScreen.js        # New athlete registration
│   │   ├── RegistrationSuccessScreen.js # Displays generated Member ID with clipboard copy
│   │   ├── HomeScreen.js            # Dashboard with live server status, ring, and recent logs
│   │   ├── NutritionScreen.js       # Daily Nutrition Log & AI Meal Camera tabs
│   │   ├── WorkoutScreen.js         # Routine expansion & day set completion
│   │   ├── DietPlanScreen.js        # Timed meal sections, daily guidelines, trainer update overlay
│   │   ├── TrainerScreen.js         # Trainer profile, star rating, daily tips, and chat interface
│   │   ├── ProfileScreen.js         # Member ID header, biometrics summary, action menu
│   │   ├── HealthReportScreen.js    # Biometrics tracking & historical blood report list
│   │   ├── BloodReportScreen.js     # Standalone PDF document picker & AI biomarker analysis
│   │   ├── MemberHistoryScreen.js   # 5-Tab history (Memberships, Trainers, Health, Nutrition, Documents)
│   │   └── NotificationsScreen.js   # Notification feed with read toggle
│   └── trainer/                     # Trainer Portal Module
│       ├── context/AIContext.js     # AI Daily Briefing & Chat state
│       ├── data/mockData.js         # Fallback data models
│       ├── navigation/TrainerTabNavigator.js # Trainer tabs (Dashboard, Clients, Workouts, Insights)
│       ├── screens/
│       │   ├── TrainerLoginScreen.js
│       │   ├── TrainerRegisterScreen.js
│       │   ├── TrainerDashboardScreen.js
│       │   ├── TrainerClientsScreen.js
│       │   ├── TrainerWorkoutsScreen.js
│       │   └── TrainerInsightsScreen.js
│       ├── services/api.js          # Trainer API service wrapper
│       └── theme/colors.js          # Trainer portal theme tokens
├── App.js                           # App Root wrapped in AuthProvider & ThemeProvider
├── index.js                         # React Native CLI entry point
├── package.json                     # Root dependencies & build scripts
├── vercel.json                      # Vercel catch-all serverless rewrite rule
└── MacroMate-v1.0.apk               # Fresh compiled Android Release APK (57.7 MB)
```

---

## 5. 🗄️ Database Schema & Models (Supabase PostgreSQL)

The backend database operates on PostgreSQL with raw, parameterized queries (`mysql2` query interface compatibility layer in [config/db.js](file:///C:/Users/VICTUS/Desktop/MacroMate/macromate-backend/config/db.js)).

```sql
-- 1. Users Table
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'client', -- 'admin', 'trainer', 'client'
    member_id VARCHAR(20) UNIQUE,     -- 'MM-2026-00001' or 'MM-2026-T0001'
    phone VARCHAR(20),
    profile_photo_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Client Profiles
CREATE TABLE client_profiles (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    age INT,
    gender VARCHAR(20),
    height_cm NUMERIC(5,2),
    weight_kg NUMERIC(5,2),
    bmi NUMERIC(4,1),
    fitness_goal VARCHAR(100),       -- 'muscle_gain', 'fat_loss', 'maintenance'
    dietary_preference VARCHAR(50),  -- 'veg', 'non_veg', 'vegan', 'keto'
    activity_level VARCHAR(50),
    daily_calorie_target INT DEFAULT 2000,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Memberships & Plans
CREATE TABLE membership_plans (
    id SERIAL PRIMARY KEY,
    gym_id INT DEFAULT 1,
    name VARCHAR(100) NOT NULL,
    duration_months INT NOT NULL,
    price NUMERIC(10,2) NOT NULL
);

CREATE TABLE memberships (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT REFERENCES membership_plans(id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'active', -- 'active', 'expired', 'cancelled'
    amount_paid NUMERIC(10,2),
    payment_status VARCHAR(20) DEFAULT 'paid'
);

-- 4. Trainer Allocations
CREATE TABLE trainer_allocations (
    id SERIAL PRIMARY KEY,
    trainer_id INT REFERENCES users(id) ON DELETE CASCADE,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Health Metrics & Blood Reports
CREATE TABLE client_health_metrics (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    weight_kg NUMERIC(5,2),
    bmi NUMERIC(4,1),
    body_fat_percentage NUMERIC(4,1),
    muscle_mass_kg NUMERIC(5,2),
    notes TEXT,
    blood_report_url TEXT,
    blood_report_json JSONB,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Daily Nutrition Logs & Meal Entries
CREATE TABLE daily_nutrition_logs (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    log_date DATE NOT NULL,
    total_calories INT DEFAULT 0,
    total_protein NUMERIC(6,2) DEFAULT 0,
    total_carbs NUMERIC(6,2) DEFAULT 0,
    total_fat NUMERIC(6,2) DEFAULT 0,
    UNIQUE(client_id, log_date)
);

CREATE TABLE meal_entries (
    id SERIAL PRIMARY KEY,
    log_id INT REFERENCES daily_nutrition_logs(id) ON DELETE CASCADE,
    meal_type VARCHAR(50), -- 'Breakfast', 'Lunch', 'Snacks', 'Dinner'
    detected_foods JSONB,  -- Array of food names
    total_calories INT,
    total_protein NUMERIC(5,2),
    total_carbs NUMERIC(5,2),
    total_fat NUMERIC(5,2),
    image_url TEXT,
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. Workout Plans & Sets Logs
CREATE TABLE workout_plans (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    is_published BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE workout_days (
    id SERIAL PRIMARY KEY,
    plan_id INT REFERENCES workout_plans(id) ON DELETE CASCADE,
    day_number INT NOT NULL,
    focus VARCHAR(100) NOT NULL -- 'Chest & Triceps', 'Back & Biceps', 'Legs & Core'
);

CREATE TABLE workout_day_exercises (
    id SERIAL PRIMARY KEY,
    day_id INT REFERENCES workout_days(id) ON DELETE CASCADE,
    exercise_id INT NOT NULL,
    target_sets INT DEFAULT 3,
    target_reps INT DEFAULT 10,
    order_index INT DEFAULT 0
);

CREATE TABLE workout_logs (
    id SERIAL PRIMARY KEY,
    client_id INT REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT REFERENCES workout_plans(id),
    day_id INT REFERENCES workout_days(id),
    logged_date DATE NOT NULL,
    duration_minutes INT,
    notes TEXT,
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE workout_set_logs (
    id SERIAL PRIMARY KEY,
    workout_log_id INT REFERENCES workout_logs(id) ON DELETE CASCADE,
    exercise_id INT NOT NULL,
    set_number INT NOT NULL,
    reps_done INT NOT NULL,
    weight_kg NUMERIC(5,2),
    is_completed BOOLEAN DEFAULT false
);
```

---

## 6. 🔐 Authentication, Authorization & Networking

### Dual Portal Navigation Lifecycle
1. **[RoleSelectionScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/RoleSelectionScreen.js)**: First launch renders role selection between **Client App** and **Trainer Portal**.
2. **Client Portal**:
   * Uses [LoginScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/LoginScreen.js) (`MM-2026-00001` or `client@macromate.com` with password `password123`).
   * Authenticated state renders [TabNavigator.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/navigation/TabNavigator.js) (6 Main Tabs: Home, Nutrition, Workouts, Diet Plan, Trainer, Profile).
3. **Trainer Portal**:
   * Uses `TrainerLoginScreen.js` (`trainer@macromate.com` with password `password123`).
   * Authenticated state renders `TrainerTabNavigator.js` (4 Main Tabs: Dashboard, Clients, Workouts, Insights).

### API Client Specs ([src/api/client.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/api/client.js))
* **Base URL**: `https://gym-saas-src.vercel.app/api`
* **Native `fetch` Wrapper**: Uses native `fetch` with `AbortController` (45-second timeout to handle cold starts gracefully).
* **Console Logging**: Automatically logs `[API Request]`, `[API Response]`, and `[API Error]` in Metro bundler / ADB logcat.
* **Automatic `401` Security Invalidation**: If an endpoint responds with HTTP 401:
  * Clears `macromate_token` and `macromate_user` from `AsyncStorage`.
  * Triggers `onUnauthorizedCallback()`, immediately resetting `userToken` in [AuthContext.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/context/AuthContext.js) and switching to the login navigator.

---

## 7. 🔗 Inter-Module Data Bridging (Client ↔ Trainer Connection)

The Client and Trainer modules are **dynamically connected at the database level** via SQL joins across all endpoints:

```
+-----------------------------------------------------------------------------------+
|                                  DATABASE LAYER                                   |
|                                (Supabase PostgreSQL)                              |
+-----------------------------------------+-----------------------------------------+
                                          |
        +---------------------------------+---------------------------------+
        |                                                                   |
        v                                                                   v
+----------------------------------+               +----------------------------------+
|          CLIENT MODULE           |               |          TRAINER MODULE          |
+----------------------------------+               +----------------------------------+
| 1. Log Meals via AI Camera       | --(logMeal)-->| 1. Live Nutrition Summaries      |
|    (POST /api/nutrition/meal)    |               |    (GET /api/nutrition)          |
|                                  |               |                                  |
| 2. Upload Biometrics/Blood PDF   | --(logMetrics>| 2. Real-time Biometrics & PDF    |
|    (POST /api/health/blood-report|               |    (GET /api/health-metrics)     |
|                                  |               |                                  |
| 3. View Assigned Trainer Profile |<--(getProfile)| 3. Trainer Client Allocation     |
|    (Coach Uday on DietPlan/Trainer)|              |    (GET /api/allocations)        |
|                                  |               |                                  |
| 4. Perform Exercises & Log Sets  |<-(getWorkout)-| 4. Publish Workout Routines      |
|    (GET /api/workout/plan)       |               |    (GET /api/workouts)           |
+----------------------------------+               +----------------------------------+
```

### Specific Integration Examples:
1. **Assigned Trainer Details**:
   * Client calls `GET /api/profile`. The query LEFT JOINs `trainer_allocations` and `users t` (trainer), returning `trainer_name` (`Coach Uday`) directly into [DietPlanScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/DietPlanScreen.js) and [TrainerScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/TrainerScreen.js).
2. **Biometrics & Blood Report Inspection**:
   * Client uploads blood report PDF in [BloodReportScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/BloodReportScreen.js) (`POST /api/health/blood-report`).
   * Trainer fetches `GET /api/health-metrics`, which JOINs `users` and returns client name, email, member ID, weight, BMI, and extracted biomarker JSON (`vitamin_d`, `cholesterol`, `hemoglobin`, `blood_sugar`).
3. **Daily Nutrition Log Sync**:
   * Client logs meal via AI camera in [NutritionScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/NutritionScreen.js) (`POST /api/nutrition/meal`).
   * Trainer fetches `GET /api/nutrition`, which JOINs `daily_nutrition_logs` with `users`, showing client calorie totals and macro breakdowns in real time.

---

## 8. 📱 Mobile Screens & Component Details

### 1. [HomeScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/HomeScreen.js)
* **Header**: Greeting, athlete name, bell notification icon, and live backend connection badge (`🟢 Render Live (MM-2026-00001)`).
* **Calorie Ring**: SVG circular progress bar rendering total consumed calories vs daily target (`2000 kcal`).
* **Macro Cards**: Protein (Green), Carbs (Yellow), Fat (Orange) breakdown.
* **Tip of the Day**: Rotating daily fitness advice array indexed by `new Date().getDay()`.
* **Recent Activity**: Scrollable list displaying the latest 2 meal entries and latest completed workout sets.

### 2. [NutritionScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/NutritionScreen.js) & [useFoodAnalysis.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/hooks/useFoodAnalysis.js)
* **Dual Tabs**: 'Daily Log' and 'Meal Camera'.
* **AI Camera Flow**:
  1. `idle`: User triggers camera or gallery picker (`react-native-image-picker`).
  2. `analysing`: Displays 2.5-second simulated AI multi-food detection spinner.
  3. `results`: Renders detected food items (e.g., Dal Makhani, Jeera Rice), portion sizes, calories, and macros with confirm/cancel buttons.
  4. `success`: Calls `logMeal` API (`POST /api/nutrition/meal`) and updates daily totals.

### 3. [WorkoutScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/WorkoutScreen.js)
* **Routine Expansion**: Displays day focus (e.g., "Chest & Triceps") and exercise cards with target sets and reps.
* **Completion Checkboxes**: Interactive native check-button updating set completion states in real time.

### 4. [DietPlanScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/DietPlanScreen.js)
* **Assigned Trainer Banner**: Displays `Coach Uday` with "ELITE TRAINER" verification badge.
* **Daily Guidelines Grid**: 4 checkable guideline cards (3L Water, 7hr Sleep, Zero Sugar, Post-meal Walk).
* **Timed Meal Breakdown**: Breakfast (450 kcal), Lunch (650 kcal), Evening Snack (250 kcal), Dinner (500 kcal).
* **Trainer Lock Overlay**: Interactive lock screen overlay indicating when the trainer is actively editing the client's nutrition strategy.

### 5. [BloodReportScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/BloodReportScreen.js) & [HealthReportScreen.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/screens/HealthReportScreen.js)
* **Real-time BMI Engine**: Validated weight (30-250kg) and height (100-250cm) inputs calculating BMI live on change.
* **Dashed Upload Box**: PDF document picker (`react-native-document-picker`) with fallback document selection.
* **AI Biomarker Insights**: Displays status tags (*Normal*, *Low*, *High*) color-coded (*Green*, *Amber*, *Red*) for Vitamin D, Cholesterol, Hemoglobin, Blood Sugar, and Calcium.

---

## 9. 🛠️ Critical Bug Fixes & Lessons Learned

| Issue Encountered | Root Cause | Permanent Solution Applied |
| :--- | :--- | :--- |
| **`error: column "client" does not exist`** | PostgreSQL interprets double quotes (`"client"`) as column identifiers instead of string literals. | Changed `"client"` to `'client'` single quotes / parameterized placeholders (`?` / `$1`) in [trainerApiRoutes.js](file:///C:/Users/VICTUS/Desktop/MacroMate/macromate-backend/routes/trainerApiRoutes.js#L140) and [backfillMemberIds.js](file:///C:/Users/VICTUS/Desktop/MacroMate/macromate-backend/scripts/backfillMemberIds.js#L11). |
| **`connect ECONNREFUSED 127.0.0.1:5432` / Server Hangs** | Calling `db.query('START TRANSACTION')` across `pool.query()` checked out temporary connection objects, leaving them stuck in `IDLE IN TRANSACTION` and exhausting pool max limits. | Converted all transactional queries in controllers to `const connection = await db.getConnection()` with explicit `try / catch / finally { connection.release(); }`. Added explicit Supabase connection object fallback in [db.js](file:///C:/Users/VICTUS/Desktop/MacroMate/macromate-backend/config/db.js#L11). |
| **`MIDDLEWARE_INVOCATION_FAILED` (Vercel 500)** | Vercel misclassified `macromate-backend/middleware/` as Vercel Edge Middleware. Additionally, `package.json` ran `scripts/initDb.js` during build step. | Renamed folder to `macromate-backend/middlewares/`, updated imports across all 6 route files, and updated build script to `"echo 'Build complete'"`. |
| **GitGuardian Exposed Secret Alert** | Hardcoded plain-text Supabase URI with password in `db.js`. | Scrubbed hardcoded URI string from `db.js`, replaced with `process.env.DATABASE_URL`, and reset/force-pushed clean Git history to GitHub (`client-module` & `main`). |
| **Silent Offline Fallbacks in Trainer API** | `src/trainer/services/api.js` swallowed errors in `try/catch` and returned `mockData` without logging warnings. | Added `console.warn` logger in `services/api.js` and `console.log` request/response loggers in [client.js](file:///C:/Users/VICTUS/Desktop/MacroMate/src/api/client.js#L27). |

---

## 10. 📦 How to Build the Release APK

To compile a fresh standalone Android Release APK (`MacroMate-v1.0.apk`):

```powershell
# 1. Bundle React Native JS Code into android assets
npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle --assets-dest android/app/src/main/res

# 2. Assemble Release APK using Zulu JDK 17
$env:JAVA_HOME = "C:\Program Files\Zulu\zulu-17"
$env:ANDROID_PREFS_ROOT = "C:\Users\VICTUS\Desktop\MacroMate\android\.android_prefs"
$env:ANDROID_SDK_HOME = "C:\Users\VICTUS\Desktop\MacroMate\android\.android_prefs"
cd android
.\gradlew assembleRelease --no-daemon

# 3. Copy output APK to root
cd ..
Copy-Item -Path "android/app/build/outputs/apk/release/app-release.apk" -Destination "MacroMate-v1.0.apk" -Force
```

---

## 11. 🔑 Test Credentials & Endpoints Summary

* **Vercel API Root**: `https://gym-saas-src.vercel.app/api`
* **Supabase PostgreSQL Host**: `aws-0-ap-south-1.pooler.supabase.com:6543`
* **Test Client Credentials**:
  * Member ID: **`MM-2026-00001`** (or Email: `client@macromate.com`)
  * Password: **`password123`**
* **Test Trainer Credentials**:
  * Email: **`trainer@macromate.com`**
  * Password: **`password123`**
