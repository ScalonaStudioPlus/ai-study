/*
# Create user_settings table

Stores per-user app preferences: appearance mode, notification toggles,
reminder time, and data/sync options.

1. New Tables
   - `user_settings`
     - `id` (uuid, pk)
     - `user_id` (uuid, fk → auth.users, unique — one row per user)
     - `appearance_mode` (text: 'light' | 'dark' | 'system', default 'dark')
     - `notifications_enabled` (bool, default true)
     - `reminder_time` (text, default '20:00')
     - `remind_daily` (bool, default true)
     - `auto_sync` (bool, default true)
     - `use_mobile_data` (bool, default false)
     - `created_at` / `updated_at` (timestamps)

2. Security
   - RLS enabled; authenticated users can only access their own row.
*/

CREATE TABLE IF NOT EXISTS user_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  appearance_mode text NOT NULL DEFAULT 'dark',
  notifications_enabled boolean NOT NULL DEFAULT true,
  reminder_time text NOT NULL DEFAULT '20:00',
  remind_daily boolean NOT NULL DEFAULT true,
  auto_sync boolean NOT NULL DEFAULT true,
  use_mobile_data boolean NOT NULL DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS user_settings_user_id_key ON user_settings(user_id);

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_settings" ON user_settings;
CREATE POLICY "select_own_settings" ON user_settings FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_settings" ON user_settings;
CREATE POLICY "insert_own_settings" ON user_settings FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_settings" ON user_settings;
CREATE POLICY "update_own_settings" ON user_settings FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_settings" ON user_settings;
CREATE POLICY "delete_own_settings" ON user_settings FOR DELETE
  TO authenticated USING (auth.uid() = user_id);
