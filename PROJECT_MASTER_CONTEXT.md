# 🚀 Vyayamai: Comprehensive Master Project Context & Architectural Blueprint

> **Purpose**: This document serves as the absolute source of truth for the **Vyayamai** codebase. An AI agent or developer reading this document will possess full context regarding the project's background, complete technical stack, database schema, module integrations, state lifecycles, deployment pipelines, and historical bug resolutions—enabling seamless, instant context continuity.

---

## 1. 📖 Executive Summary & Mission

**Vyayamai** is an enterprise-grade, AI-powered fitness and nutrition ecosystem designed for gym chains, personal trainers, gym owners, and fitness athletes. It bridges the gap between daily fitness tracking, gym management, and medical-grade biometrics analysis.

### Core Value Proposition
* **Client App**: AI vision meal camera (IFCT Indian & International food recognition), blood report PDF marker extraction across 9 medical categories, 6-tier membership management, interactive workout routines with set logging, and assigned trainer diet guidelines.
* **Trainer Portal**: Dedicated Trainer Connection Workspace, assigned clients list, live chat messaging, workout routine publisher, diet plan builder, scheduled appointments, and client progress analytics.
* **Gym Owner Admin Portal**: Next.js / Prisma portal (`https://github.com/aaryamnate/Admin_Dashboard`) for gym management, member recruitment by universal Member ID (`MM-YYYY-XXXXX`), trainer management, and membership plan pricing.
* **Backend Platform**: RESTful Express API hosted on **Vercel Serverless Functions**, backed by a cloud **Supabase PostgreSQL** database.

---

## 2. 📜 History, Evolution & Merge Log

### Phase 1: Expo to Pure React Native CLI Migration
* **Reason**: Expo had native build conflicts with specific document pickers, camera modules, and native vector icon fonts required for offline PDF OCR and camera processing.
* **Action**: Re-initialized as a pure **React Native CLI (v0.74.1)** project (`com.vyayamaiclientapp`), patched `minSdkVersion` to `24`, and linked `react-native-vector-icons` directly into Android Gradle assets (`fonts.gradle`).

### Phase 2: Global Rebranding to Vyayamai & Member ID System
* **Rebranding**: Rebranded to **Vyayamai** across `app.json`, `package.json`, Android `strings.xml`, `MainActivity.kt` (`getMainComponentName() = "Vyayamai"`), navigation stacks, and UI themes.
* **Member ID System**: Implemented permanent OPD-style sequential IDs generated atomically inside database transactions:
  * **Clients**: `MM-YYYY-XXXXX` (e.g., `MM-2026-00001`)
  * **Trainers**: `MM-YYYY-TXXXX` (e.g., `MM-2026-T0001`)

### Phase 3: Architectural Isolation of Client & Trainer Auth
* **Isolated Endpoints**:
  * Client Auth: `POST /api/auth/client/register` & `POST /api/auth/client/login`
  * Trainer Auth: `POST /api/auth/trainer/register` & `POST /api/auth/trainer/login`
  * Session Validation: `GET /api/auth/me`
* **Server-Side Portal Enforcement**: Rejects cross-login attempts with `403 Forbidden`. If an existing Client registers on the Trainer Portal, upgrades account role to `'TRAINER'` and returns `200 OK`.

### Phase 4: Production Deployment Evolution (Vercel + Supabase)
* **Vercel Serverless Function**: Backend hosted on **Vercel Serverless Functions** (`https://gym-saas-src.vercel.app/api`).
* **Supabase PostgreSQL**: Connected to cloud Supabase PostgreSQL pooler (`aws-0-ap-south-1.pooler.supabase.com:6543`).

### Phase 5: AI Clinical Analysis & UX Expansion (v2.x Commits)
* **NVIDIA Nemotron 3 Ultra 550B LLM**: Integrated via `macromate-backend/utils/nemotronLlmService.js` for patient-friendly clinical blood report biomarker summaries and meal AI nutrition insights.
* **Workout Tab Toggle**: Added `Trainer Routine` and `Suggested Split` tab switcher in `src/screens/WorkoutScreen.js`.
* **Flexible Login Identifiers**: Expanded `loginClient` and `loginTrainer` queries to accept email, full Member ID, short identifiers, and email prefixes.
* **Rebrand & Demo Seeding**: Replaced remaining `MacroMate` UI branding with `VyayamAI` across auth/role/trainer screens and added `seedPresentationAccounts.js`.

### Phase 6: v3.0.0 Stability, Auth & UX Hardening
* **Safe JSON & Food Formatting (`src/utils/helpers.js`)**: Added `safeParseJson` and `safeFormatFoods`, plus guards in `formatCurrency` and `calculateBMI` against invalid/zero/null values.
* **Crash Prevention**: Replaced unsafe `JSON.parse` calls in `HomeScreen.js`, `MealLogItem.js`, `DietPlanScreen.js`, and `AuthContext.js` to prevent runtime crashes on malformed/array data or corrupted storage.
* **Workout Logging Error Handling (`src/screens/WorkoutScreen.js`)**: Fixed silent failure where failed workout log API calls falsely showed a success alert; added double-submit protection (`saving` state) and pull-to-refresh (`RefreshControl`).
* **Case-Insensitive Role Normalization (`src/context/AuthContext.js`)**: Normalized role checks to lowercase so uppercase `'TRAINER'` values from DB/API are properly routed to the Trainer Portal; removed unused `savedRole`.
* **API Client Reliability (`src/api/client.js`)**: Moved `clearTimeout` into `finally` to eliminate timer leaks on network errors; extended default timeout to 30s for `FormData` uploads (AI meal/PDF endpoints) and added optional per-request `timeout`.
* **Camera & Gallery UX (`src/hooks/useFoodAnalysis.js`)**: Stopped requesting `CAMERA` permission when selecting from gallery; reset `analyzedNutrition` in `resetFlow()`; removed dead axios `err.response` fallback.
* **Theme Consistency**: Removed hardcoded `#303030` divider in `HomeScreen.js` and `#0A0A12`/`#F0F0F0` header colors in `TabNavigator.js` (`ProfileStack`), replacing them with `theme.*` tokens. Also replaced hardcoded `'VM-2026-00001'` fallback member ID in `HomeScreen.js` with `'Pending'`.

### Phase 7: v3.1.0 Live MealAI YOLO Integration (Zero Fallbacks)
* **Backend (`macromate-backend/controllers/nutritionController.js`)**: Removed the embedded `IFCT_FOOD_TABLE` filename-matching fallback, hardcoded Pav Bhaji default, and fake `480/32/58/14` macro defaults. `analyzeMealImage` now calls `MEAL_AI_URL` (`POST /predict?include_nutrition_hint=true`) pointing to the standalone FastAPI service in `mealai/src/api/main.py` (YOLO11s v5 weights at `mealai/models/checkpoints/best.pt`). All errors are forwarded directly to the client with matching HTTP status codes.
* **Nutrition Hint Alignment**: Fixed macro summation to use MealAI's exact response schema (`calories_kcal`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `display_name`).
* **Temp Upload Cleanup**: Added guaranteed cleanup of temporary uploaded files in `/tmp/uploads/`.
* **Client Camera UI (`src/hooks/useFoodAnalysis.js`, `src/screens/NutritionScreen.js`)**: Added `cameraStep === 'error'` inline error card showing the exact error message with **Try Again** and **Gallery** actions. Results card now shows real `modelVersion`, top confidence %, inference time (ms), and optional `llmSummary`.

### Phase 8: v3.2.0 Cross-Platform Two-Stage On-Device MealAI (`onnxruntime-react-native`)
* **Zero External Server Required**: Migrated AI Meal Camera detection to run the **full 2-stage `detector.py` pipeline** completely **on-device** across Android & iOS via `onnxruntime-react-native@1.19.2`:
  * **Stage 1 — YOLO11s v5** (`android/app/src/main/assets/mealai/best.onnx`, **36.2 MB** FP32, `640×640`, `[1, 22, 8400]`, 18 broad categories, class-agnostic NMS `iou = max(iou, 0.55)`).
  * **Stage 2 — ConvNeXt-Tiny INT8** (`android/app/src/main/assets/mealai/classifier_best.onnx`, **26.94 MB** dynamic QUInt8 quantized from 106.3 MB FP32, `224×224` ImageNet-normalized, 33 specific Indian & international dishes).
* **Exact Parity with `mealai/src/detection/detector.py` (`src/services/mealAiOnDevice.js`)**:
  * Decodes the resized `640×640` JPEG once via `@bam.tech/react-native-image-resizer` + `base64-js` + `jpeg-js`.
  * Runs Stage-1 YOLO11s with letterbox padding (`114/255`) and class-agnostic NMS.
  * Runs Stage-2 ConvNeXt-Tiny on each detected crop with `STAGE2_ALLOWED_REFINEMENTS`, `>= 0.78` override, `>= 0.65` compatible-parent refinement (`0.4 * det + 0.6 * cls`), and full-image Stage-2 fallback only when YOLO finds 0 boxes (`cls >= 0.72` and RGB std-dev `> 12.0`).
  * Zero mock/hardcoded fallbacks — real errors go directly to `cameraStep === 'error'`.
* **Offline Nutrition & Class Data**: Added `src/data/mealAiClasses.json` (18 Stage-1 classes), `src/data/mealAiClassifierClasses.json` (33 Stage-2 dishes), and `src/data/mealAiNutrition.json` (45 verified profiles exported from `mealai/src/nutrition/food_mapping.py`).
* **Verified INT8 Accuracy**: Samosa `0.9612 (FP32) → 0.9591 (INT8)`, Pav Bhaji `0.9045 (INT8)`.
* **iOS Setup Note**: To enable on-device 2-stage inference on iOS, run `pod install` on macOS/Xcode and add both `best.onnx` and `classifier_best.onnx` to **Copy Bundle Resources**.

### Phase 9: Backend Security Lockdown & Cross-Role Allocation Integrity
* **`trainerApiRoutes.js` Auth & Active Allocation Fixes**: Added `protect` JWT middleware to all `/users`, `/memberships`, `/allocations`, `/trainer/dashboard-stats`, and `/trainer/history/:trainerId` endpoints (previously unauthenticated). Filtered `ta.is_active = TRUE` across all active allocation queries and dashboard stats so trainers no longer see former/unassigned clients. Updated `POST /allocations` to explicitly set `is_active = TRUE, allocated_at = NOW()` and stamp `unallocated_at = NOW()` when deactivating prior links.
* **Trainer-Client Ownership Checks**: Added active-allocation ownership verification to `dietPlanController.js` (`getDietPlanForClient`, `publishDietPlan`) and `workoutController.js` (`getWorkoutPlanForClient`, `publishWorkoutPlan`) so only the client, an admin, or an actively assigned trainer can access/publish plans.
* **Same-Gym Enforcement**: Updated `trainerDiscoveryController.js` (`requestTrainerAssignment`) to reject cross-gym or unassigned-user trainer assignments.
* **Removed Fake Gym Fallback**: Updated `membershipController.js` (`selectMembership`) to derive `gym_id` from the client's real `users.gym_id` instead of falling back to nonexistent `'gym_default_001'`.
* **Live DB Cleanup**: Deleted invalid self-allocated trainer row `gym_rec_mxd399vn` (`VT-2026-T0007`) and deactivated unassigned-client active link `cmxdd7oa5c31321aa4179` (`VM-2026-00014` → `VT-2026-T0011`). All 3 remaining active allocations have matching, non-null `gym_id`.

### Phase 10: End-to-End Client ↔ Trainer Workflow Fixes (Zero Preset Fallbacks)
* **Custom Workout Plan Builder & Viewer (`workoutController.js`, `TrainerConnectionScreen.js`, `WorkoutScreen.js`)**:
  * Removed silent `DEFAULT_WORKOUT_DAYS` fallback from `getWorkoutPlan`, `getWorkoutPlanForClient`, and `publishWorkoutPlan`.
  * `publishWorkoutPlan` now requires at least one real day with exercises (`400` otherwise), deactivates previous active plans (`is_active = FALSE`), and persists the trainer's exact custom days/exercises.
  * Upgraded Trainer Workspace **Workouts** tab to display the selected client's currently assigned workout plan (`Load to Edit`) plus a full day-wise & exercise-wise custom builder.
* **Custom Diet Plan Builder & Viewer (`dietPlanController.js`, `TrainerConnectionScreen.js`, `DietPlanScreen.js`)**:
  * Removed silent `DEFAULT_MEAL_SCHEDULE` fallback from `getDietPlan`, `getDietPlanForClient`, and `publishDietPlan`.
  * `publishDietPlan` now validates at least one meal with food items (`400` otherwise), deactivates previous active diet plans (`is_active = FALSE`), and stores exact macros & meal schedule.
  * Upgraded Trainer Workspace **Diet** tab to display the client's currently assigned diet plan (`Load to Edit`) plus a custom macro & meal builder.
* **Trainer Discovery & Search (`trainerDiscoveryController.js`, `TrainerDiscoveryScreen.js`)**:
  * Added working `specialization` SQL filtering in `getTrainers` and expanded `search` to match name, email, Member ID, and specialization.
  * Fixed swapped `getTrainersApi(search, gymId, specialization)` argument bug, added honest empty states, and removed fake success alert on assignment failure.
* **Chat Enforcement & Clean Unlinking (`messageController.js`, `trainerDiscoveryController.js`, `integrationController.js`)**:
  * Restricted `getConversation` to participants/admin and restricted `sendMessage` to actively linked trainer-client pairs (`is_active = TRUE`).
  * Added automatic `notifications` when a client disconnects a trainer or when a trainer leaves a gym (`disassociateMemberIntegration`), unlinking all affected clients cleanly.
  * Added `useFocusEffect` auto-refresh on `HomeScreen`, `TrainerScreen`, `WorkoutScreen`, and `DietPlanScreen` so newly assigned plans or trainer disconnects appear immediately everywhere.

### Phase 11: Professional Polish, Fake Coach Fix & Trainer Workspace Repair
* **Fixed Fake `'Assigned Coach'` Bug (`macromate-backend/controllers/profileController.js`)**: Removed the hardcoded fallback `u.trainer_name || 'Assigned Coach'` and hardcoded `'Active Gym Membership'`, returning real `trainer_id`, `trainer_name`, and `m."planName"`. Previously, any recruited client without a trainer was still treated as `ACTIVE_WITH_TRAINER_ASSIGNED` across Home, Trainer Discovery, Workout, and Diet screens.
* **Fixed Missing Color Tokens in Trainer Theme (`src/trainer/theme/colors.js`, `TrainerConnectionScreen.js`)**: Added `onAccent` and `surfaceElevated` aliases and replaced references with `colors.onPrimary` / `colors.surfaceHigh` so buttons, active chips, and incoming chat bubbles render properly. Added `useFocusEffect` auto-refresh to `TrainerConnectionScreen`.
* **Mounted Active Trainer Tab (`src/trainer/navigation/TrainerTabNavigator.js`)**: Replaced dead-mounted `TrainerClientsScreen` with the upgraded `TrainerConnectionScreen` inside the **My Clients** tab.
* **Unassigned Trainer UX (`WorkoutScreen.js`, `DietPlanScreen.js`)**: Added clear **"Find a Trainer"** CTAs and hid stale plans/coach badges whenever `accountState === ACTIVE_WITH_TRAINER_UNASSIGNED`.
* **Production Deployment Sync**: Fast-forwarded `main` branch to match `client-module` so Vercel deploys all live backend security and workflow fixes.

### Phase 12: Consent-Gated Insights, Labelled Food Logs & Workout Library Approval Flow
* **Shared Reference Tables (no `gym_id`)**: Created & seeded `food_table` (45 verified IFCT/USDA profiles), `unit_table` (11 units incl. `katori`, `bowl`, `roti`, `plate`), and `exercise_table` (24 exercises).
* **Consent & Additive Columns**: Created `member_consents` (`health_reports_consent`, `nutrition_logs_consent`), added `source`, `confidence`, `is_estimate`, `status` to `daily_nutrition`; `gym_id`, `origin`, `status`, `approved_by`, `approved_at` to `workout_plans`; `status`, `reference_ranges_json`, `neutral_summary` to `client_health_metrics`.
* **Audited Trainer Endpoints (`trainerApiRoutes.js`)**:
  * `GET /api/trainer/insights` (assigned + same `gym_id` + consented + confirmed + audit log `VIEW_CLIENT_INSIGHTS`).
  * `GET /api/trainer/nutrition-logs` (assigned + same `gym_id` + consented + accepted + labelled source/confidence/estimate + audit log `VIEW_CLIENT_NUTRITION_LOGS`).
  * `GET /api/trainer/exercises`, `GET /api/trainer/workouts`, `POST /api/trainer/workouts`, `PATCH /api/trainer/workouts/:id/approve` (AI draft gating + `APPROVE_WORKOUT_PLAN` audit log).
* **Member Privacy & Approval Enforcement**: Added `GET/PUT /api/profile/consent`; `getWorkoutPlan` strictly filters `status = 'approved'`; `logMeal` persists `source`, `confidence`, and `is_estimate` (`Image Recognition Model` for MealAI scans).
* **Trainer UI**: Upgraded `TrainerInsightsScreen.js` and `TrainerWorkoutsScreen.js` with consent/audit banners, `CONFIRMED` / `ESTIMATE` / `PENDING APPROVAL` / `APPROVED` badges, source tags, exercise picker modal, and **Approve & Publish** workflow.

### Phase 13: Dynamic Gym Logo, Official VyayamAI Branding & Daily Nemotron Tips
* **Dynamic Gym Logo + VyayamAI Fallback (`src/components/GymLogo.js`, `HomeScreen.js`, `TopNavBar.js`)**: Exposes `g.logo_url as gym_logo_url` from `GET /api/profile` and `GET /api/auth/me`. Both Client and Trainer headers render the recruited gym's logo in the top-left corner and automatically fall back to the official neon `V` VyayamAI logo (`src/assets/vyayamai_logo.jpg`) when unrecruited, after leaving a gym, or if the URL fails to load.
* **App Icon, Name & APK Branding**: Generated Android launcher icons (`ic_launcher.png` & `ic_launcher_round.png` across `mdpi`–`xxxhdpi`), updated `android/app/src/main/res/values/strings.xml` and `app.json` to **`VyayamAI`**, and standardized output APK name to **`VyayamAI-v3.2.0-release.apk`**.
* **Daily Nemotron Tips (`daily_tips` table, `GET /api/tips/daily?role=client|trainer`)**: Generates 5 fresh daily fitness/coaching tips using `nvidia/nemotron-3-ultra-550b-a55b` once per day per role, caches them in Supabase PostgreSQL (`daily_tips`), serves the same daily set to all users, and refreshes automatically the next day. Wired into both `HomeScreen.js` and `TrainerDashboardScreen.js`.

### Phase 14: Market-Readiness Merge (RN 0.79.2), Cold-Start Retry & Neutral AI Branding
* **Integrated `origin/fix/market-readiness-v3.2` (`bc18998`)**: Fast-forwarded React 19.0 / React Native 0.79.2 upgrade, ARM-only `abiFilters` (shrinks APK from 250 MB to ~106 MB), 16KB ELF alignment, adaptive/monochrome launcher icons, `ErrorBoundary.js`, `secureStorage.js`, `appConfig.js`, and bulletproof R8 ProGuard rules.
* **Cold-Start & Connection Reset Resilience (`src/api/client.js`, `macromate-backend/config/db.js`)**: Increased default timeout from `12s` → `25s` (`40s` for `FormData`) with automatic 1-time retry (900ms backoff) on timeout/network/`502`/`503`/`504` for safe `GET` and `/auth/*` requests. Enabled PostgreSQL `keepAlive: true`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 15000`.
* **Removed User-Facing Model Branding**: Stripped all user-facing `Nemotron` text from `HomeScreen.js`, `TrainerDashboardScreen.js`, `RoleSelectionScreen.js`, `trainerApiRoutes.js`, and `nutritionController.js`, displaying neutral **DAILY AI TIP** / **DAILY COACHING TIPS** / **AI Wellness Briefing** labels and `'vyayamai-ai'` API model tags.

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
Vyayamai/
├── .artifacts/                      # Agent session logs and execution plans
├── android/                         # Pure Android Native Project
│   ├── app/
│   │   ├── build.gradle             # Application build config (versionCode 5, versionName "3.2.0")
│   │   └── src/main/assets/         # Compiled index.android.bundle JS asset
│   ├── build.gradle                 # Root project Gradle script (compileSdk 34, buildTools 34.0.0)
│   ├── local.properties             # SDK & NDK paths (sdk.dir, ndk.dir)
│   └── gradlew / gradlew.bat        # Gradle wrapper
├── macromate-backend/               # Express / PostgreSQL Node.js Backend
│   ├── config/
│   │   └── db.js                    # PostgreSQL Pool connection wrapper with process.env.DATABASE_URL
│   ├── controllers/
│   │   ├── authController.js        # Isolated Client & Trainer register & login logic
│   │   ├── healthController.js      # Health metrics & blood report PDF uploads
│   │   ├── nutritionController.js   # AI meal camera analysis (IFCT DB) & meal logging
│   │   ├── profileController.js     # User profile, biometrics update & member history
│   │   ├── workoutController.js     # Workout plans & set logging
│   │   ├── membershipController.js  # 6-tier membership plans & activation
│   │   ├── trainerDiscoveryController.js # Trainer discovery, filtering & request
│   │   ├── dietPlanController.js    # Diet plans & daily guidelines checklist
│   │   └── notificationController.js# Notifications & read status
│   ├── middlewares/
│   │   └── authMiddleware.js        # JWT Bearer token authentication middleware
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── profileRoutes.js
│   │   ├── healthRoutes.js
│   │   ├── nutritionRoutes.js
│   │   ├── workoutRoutes.js
│   │   ├── membershipRoutes.js
│   │   ├── trainerDiscoveryRoutes.js
│   │   ├── dietRoutes.js
│   │   └── trainerApiRoutes.js      # Consolidated Trainer Portal API endpoints
│   ├── scripts/
│   │   ├── reset_test_accounts.js   # Database reset script for test accounts
│   │   └── test_full_system_verification.js # Full system verification test suite
│   ├── utils/
│   │   └── memberIdGenerator.js     # Atomic sequential Member ID generator
│   └── index.js                     # Express app setup & route mounting
├── src/                             # React Native Mobile App Frontend
│   ├── api/                         # Named API client modules wrapping native fetch
│   │   ├── client.js                # Base API client (BASE_URL = https://gym-saas-src.vercel.app/api)
│   │   ├── authApi.js               # Client & Trainer auth API functions
│   │   ├── membershipApi.js         # Membership plans & activation API
│   │   ├── trainerDiscoveryApi.js   # Trainer discovery & request API
│   │   └── dietApi.js               # Diet plan & guidelines API
│   ├── components/                  # Reusable UI widgets
│   ├── constants/
│   │   └── theme.js                 # Kinetic Dark Theme tokens (#0A0A12, #1A1A1A, #303030, #E8E840)
│   ├── context/
│   │   └── AuthContext.js           # Global authentication & active role state machine
│   ├── hooks/
│   │   └── useFoodAnalysis.js       # Real AI Camera capture & multipart image upload hook
│   ├── navigation/
│   │   ├── AppNavigator.js          # Root state-driven navigator
│   │   ├── AuthNavigator.js         # Client Auth stack
│   │   └── TabNavigator.js          # Main app tabs (Home, Nutrition, Workouts, Diet Plan, Profile)
│   ├── screens/                     # Client App Screens
│   │   ├── RoleSelectionScreen.js   # Dual portal entry selector
│   │   ├── LoginScreen.js           # Client Sign In
│   │   ├── RegisterScreen.js        # 4-Step Client Registration Wizard
│   │   ├── MembershipScreen.js      # 6-Tier Membership Selection
│   │   ├── TrainerDiscoveryScreen.js# Trainer Search & Selection
│   │   ├── HomeScreen.js            # Redesigned Vyayamai Dashboard
│   │   ├── NutritionScreen.js       # Daily Nutrition Log & AI Meal Camera
│   │   ├── BloodReportScreen.js     # Medical AI Blood Report Analysis
│   │   ├── MemberHistoryScreen.js   # 5-Tab History (Memberships, Trainers, Health, Nutrition, Documents)
│   │   └── ProfileScreen.js         # Client Profile Centre
│   └── trainer/                     # Trainer Portal Module
│       ├── navigation/
│       │   ├── TrainerAuthNavigator.js # Trainer Auth stack
│       │   └── TrainerTabNavigator.js  # Trainer tabs (Dashboard, Clients, Connection, Workouts, Insights)
│       └── screens/
│           ├── TrainerLoginScreen.js
│           ├── TrainerRegisterScreen.js# Multi-Step Trainer Registration Wizard
│           ├── TrainerConnectionScreen.js # Unified Trainer Workspace ("My Clients")
│           └── TrainerDashboardScreen.js
└── Vyayamai-v3.2.0-release.apk      # Compiled Android Release APK v3.2.0 (250.1 MB, 2-Stage On-Device ONNX)
```

---

## 5. 🗄️ Database Schema (Supabase PostgreSQL)

```sql
-- 1. Users Table (CUID Text Primary Key & Uppercase Roles)
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(50) DEFAULT 'CLIENT', -- 'CLIENT', 'TRAINER', 'ADMIN'
    member_id VARCHAR(20) UNIQUE,     -- 'MM-2026-00001' or 'MM-2026-T0001'
    phone TEXT,
    avatar_url TEXT,
    status TEXT DEFAULT 'ACTIVE',
    approval_status TEXT DEFAULT 'APPROVED',
    onboarding_completed BOOLEAN DEFAULT true,
    is_email_verified BOOLEAN DEFAULT true,
    is_deleted BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Client Profiles
CREATE TABLE client_profiles (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    age INT,
    gender VARCHAR(20),
    height_cm NUMERIC(5,2),
    weight_kg NUMERIC(5,2),
    bmi NUMERIC(4,1),
    fitness_goal VARCHAR(100),
    dietary_preference VARCHAR(50),
    activity_level VARCHAR(50),
    daily_calorie_target INT DEFAULT 2200,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Gyms & Membership Plans
CREATE TABLE gyms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    owner_id TEXT REFERENCES users(id),
    status TEXT DEFAULT 'ACTIVE'
);

CREATE TABLE membership_plans (
    id SERIAL PRIMARY KEY,
    gym_id TEXT REFERENCES gyms(id),
    name TEXT NOT NULL,
    tier VARCHAR(50) NOT NULL, -- 'Silver', 'Gold', 'Diamond'
    duration_months INT NOT NULL,
    price NUMERIC(10,2) NOT NULL,
    includes_trainer BOOLEAN DEFAULT false,
    benefits JSONB
);

CREATE TABLE memberships (
    id SERIAL PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT REFERENCES membership_plans(id),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'active',
    amount_paid NUMERIC(10,2),
    payment_status VARCHAR(20) DEFAULT 'paid'
);

-- 4. Trainer Allocations
CREATE TABLE trainer_allocations (
    id SERIAL PRIMARY KEY,
    trainer_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Daily Nutrition (Prisma Shared Table)
CREATE TABLE daily_nutrition (
    id TEXT PRIMARY KEY,
    client_id TEXT REFERENCES users(id) ON DELETE CASCADE,
    image_url TEXT,
    detected_food TEXT,
    calories NUMERIC(8,2) DEFAULT 0,
    protein NUMERIC(6,2) DEFAULT 0,
    carbs NUMERIC(6,2) DEFAULT 0,
    fats NUMERIC(6,2) DEFAULT 0,
    meal_type TEXT DEFAULT 'LUNCH',
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. 📦 RELEASE DELIVERABLES SUMMARY

1. **Production Vercel API**: Deployed at `https://gym-saas-src.vercel.app/api`.
2. **GitHub Source Repository**: Pushed to `Logic-Point-Infotech/Gym-Saas` (`client-module` branch).
3. **Verified Release APK**:
   * File: [**`Vyayamai-v3.2.0-release.apk`**](file:///C:/Users/VICTUS/Desktop/MacroMate/Vyayamai-v3.2.0-release.apk) (250.07 MB / 262,213,973 bytes)
   * `versionCode`: **5**
   * `versionName`: **`3.2.0`**
   * Note: Replaced in place inside the `MacroMate` root folder.
4. **On-Device AI Models**:
   * Stage 1: `android/app/src/main/assets/mealai/best.onnx` (36.2 MB FP32, YOLO11s v5, `[1, 22, 8400]` output, 18 classes).
   * Stage 2: `android/app/src/main/assets/mealai/classifier_best.onnx` (26.94 MB INT8, ConvNeXt-Tiny, `224×224`, 33 Indian & international dishes).
   * For iOS builds, run `pod install` on macOS/Xcode and add `mealai/models/exports/best.onnx` to **Copy Bundle Resources**.

---

## 7. 🔒 Security Notes & Next Steps Roadmap

1. **Rotate & Remove Hardcoded Secrets (High Priority)**:
   * `macromate-backend/config/db.js` contains a hardcoded `FALLBACK_DATABASE_URL` with live Supabase credentials. Confirm `DATABASE_URL` is set in Vercel environment variables, remove the fallback, and rotate the database password.
   * `macromate-backend/controllers/authController.js` uses a hardcoded fallback `JWT_SECRET` (`'vyayamai_secret_key_2026'`). Enforce `process.env.JWT_SECRET` in production and rotate the secret.
2. **Production Android Keystore**:
   * `android/app/build.gradle` currently signs `release` builds with `debug.keystore`. Generate a dedicated upload keystore and configure signing via environment variables before Play Store distribution.
3. **Navigation & Dependency Cleanup**:
   * Consolidate duplicate `Membership` / `Memberships` routes in `src/navigation/AppNavigator.js` and remove unused `axios` dependency once all files use `src/api/client.js`.
4. **Testing & CI**:
   * Add Jest unit tests for `src/utils/helpers.js`, `src/api/client.js`, and core auth state transitions; add a lint/test GitHub Actions workflow.
5. **UX & Theme Polish**:
   * Audit remaining client and trainer screens for hardcoded colors and add offline retry / empty-state handling.
