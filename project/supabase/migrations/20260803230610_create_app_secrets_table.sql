/*
# Create app_secrets table for storing API keys

1. New Tables
- `app_secrets` — stores key-value pairs for API keys and other secrets
  - `id` (uuid, primary key)
  - `key` (text, unique, not null) — the secret name
  - `value` (text, not null) — the secret value
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)

2. Security
- RLS enabled on `app_secrets`.
- NO policies for anon or authenticated roles — only the service role (used by edge functions) can read/write.
- This ensures API keys are never exposed to the frontend.
*/

CREATE TABLE IF NOT EXISTS app_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text UNIQUE NOT NULL,
  value text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE app_secrets ENABLE ROW LEVEL SECURITY;

-- Insert or update the Gemini API key
INSERT INTO app_secrets (key, value)
VALUES ('GEMINI_API_KEY', 'AQ.Ab8RN6JyLB2p0LWldoYwhN4Q59AAWOaNFRtD-rjKx9us2gDujg')
ON CONFLICT (key)
DO UPDATE SET value = EXCLUDED.value, updated_at = now();
