/*
# Add best_streak to profiles

Adds a best_streak column to track the user's all-time highest study streak.
Updated whenever the current streak exceeds the stored best.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'best_streak'
  ) THEN
    ALTER TABLE profiles ADD COLUMN best_streak integer NOT NULL DEFAULT 0;
  END IF;
END $$;
