-- macromate-backend/migrations/005_add_membership_payment_requests.sql
-- Membership Payment Requests & Cash Verification Table

CREATE TABLE IF NOT EXISTS membership_payment_requests (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_name VARCHAR(100) NOT NULL,
    member_id VARCHAR(30) NOT NULL,
    gym_id TEXT NOT NULL REFERENCES gyms(id) ON DELETE RESTRICT,
    plan_id VARCHAR(100) NOT NULL,
    plan_name VARCHAR(100) NOT NULL,
    plan_tier VARCHAR(50) DEFAULT 'Gold',
    duration_months INT DEFAULT 1,
    includes_trainer BOOLEAN DEFAULT FALSE,
    trainer_id TEXT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_method VARCHAR(30) NOT NULL, -- 'CASH', 'UPI', 'CARD', 'NET_BANKING'
    payment_status VARCHAR(40) NOT NULL DEFAULT 'PENDING_ADMIN_CONFIRMATION', -- 'PENDING_ADMIN_CONFIRMATION', 'CONFIRMED', 'REJECTED', 'FAILED', 'CANCELLED'
    notes TEXT,
    verified_by_admin_id TEXT NULL,
    verified_at TIMESTAMPTZ NULL,
    rejection_reason TEXT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mpr_client_id ON membership_payment_requests(client_id);
CREATE INDEX IF NOT EXISTS idx_mpr_gym_id ON membership_payment_requests(gym_id);
CREATE INDEX IF NOT EXISTS idx_mpr_status ON membership_payment_requests(payment_status);
