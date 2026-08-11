/*
# Add UPDATE policy for card-images storage bucket

## Why
The occlusion editor uploads images to the `card-images` bucket with `upsert: true`.
The bucket previously had INSERT, SELECT, and DELETE policies but no UPDATE policy.
Without an UPDATE policy, `upsert: true` fails silently — the upload is rejected
by RLS and the image is never saved.

## Changes
- Adds `card_images_update` policy on `storage.objects` allowing authenticated
  users to UPDATE objects in the `card-images` bucket.
- No tables altered, no data touched.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'card_images_update'
  ) THEN
    EXECUTE 'CREATE POLICY card_images_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = ''card-images'') WITH CHECK (bucket_id = ''card-images'')';
  END IF;
END $$;