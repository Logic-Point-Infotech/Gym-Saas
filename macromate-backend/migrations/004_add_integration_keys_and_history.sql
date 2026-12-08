-- macromate-backend/migrations/004_add_integration_keys_and_history.sql
-- Migration 004: Per-Gym Integration API Keys, Gym Associations History, Admin Audit Logs & Unallocated Timestamps

-- 1. Per-Gym Integration API Keys Table
CREATE TABLE IF NOT EXISTS integration_api_keys (
    id TEXT PRIMARY KEY,
    key_hash VARCHAR(255) NOT NULL UNIQUE,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE RESTRICT,
    admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    revoked_at TIMESTAMPTZ NULL,
    last_used_at TIMESTAMPTZ NULL
);
CREATE INDEX IF NOT EXISTS idx_integration_keys_gym ON integration_api_keys(gym_id);

-- 2. Gym Associations History Table (ON DELETE RESTRICT Policy)
CREATE TABLE IF NOT EXISTS gym_associations_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE RESTRICT,
    role VARCHAR(20) NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
    left_at TIMESTAMPTZ NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE' NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assoc_user ON gym_associations_history(user_id);
CREATE INDEX IF NOT EXISTS idx_assoc_gym ON gym_associations_history(gym_id);

-- 3. PostgreSQL Partial Unique Index (Applied after confirming zero duplicate active rows)
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_gym_assoc
ON gym_associations_history (user_id)
WHERE status = 'ACTIVE';

-- 4. Gym Admin Audit Logs Table
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE RESTRICT,
    action_type VARCHAR(50) NOT NULL,
    target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    details JSONB NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_gym ON admin_audit_logs(gym_id);

-- 5. Ensure unallocated_at Column Exists on trainer_allocations
ALTER TABLE trainer_allocations ADD COLUMN IF NOT EXISTS unallocated_at TIMESTAMPTZ NULL;
