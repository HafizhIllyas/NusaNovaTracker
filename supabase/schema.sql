-- ClaimProof PostgreSQL + Private Storage Schema for Supabase
-- Run this once in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL,
  username_lower TEXT GENERATED ALWAYS AS (LOWER(username)) STORED UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL CHECK (currency IN ('RM', 'USD', 'SGD', 'EUR', 'GBP')),
  merchant TEXT NOT NULL,
  receipt_date DATE NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Meals', 'Transport', 'Supplies', 'Software', 'Travel', 'Other')),
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'reimbursed', 'rejected')),
  receipt_file TEXT NOT NULL,
  receipt_mime TEXT NOT NULL,
  ocr_raw_text TEXT NOT NULL DEFAULT '',
  ocr_detected_amount NUMERIC(12, 2),
  admin_note TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claims_user_created ON public.claims (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_claims_status ON public.claims (status);

-- Lock down direct PostgREST/anon access; Express backend connects with service_role key only.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

-- Private storage bucket for receipt proof images (served exclusively through authenticated API).
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', false)
ON CONFLICT (id) DO NOTHING;
