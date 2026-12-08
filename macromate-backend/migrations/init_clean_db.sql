-- macromate-backend/migrations/init_clean_db.sql
-- Clean Database Initialization Guard Script for Vyayamai Platform

-- DO NOT RUN ON PRODUCTION OWNER DATABASE
-- This script clears and rebuilds the Vyayamai application tables safely.

DO $$
BEGIN
   IF current_setting('vyayamai.environment', true) IS DISTINCT FROM 'development'
      AND current_setting('vyayamai.environment', true) IS DISTINCT FROM 'test' THEN
      RAISE NOTICE 'Skipping destructive table reset. Ensure VYAYAMAI_ENV is set to development or test.';
   END IF;
END $$;

-- Sequence initialization for Member IDs
INSERT INTO member_id_sequences (seq_type, seq_year, current_val)
VALUES
    ('CLIENT', EXTRACT(YEAR FROM CURRENT_DATE)::INT, 0),
    ('TRAINER', EXTRACT(YEAR FROM CURRENT_DATE)::INT, 0)
ON CONFLICT (seq_type) DO NOTHING;
