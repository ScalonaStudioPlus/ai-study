-- Image columns for cards
ALTER TABLE cards ADD COLUMN IF NOT EXISTS front_images TEXT[] DEFAULT '{}';
ALTER TABLE cards ADD COLUMN IF NOT EXISTS back_images TEXT[] DEFAULT '{}';

-- Storage bucket for card images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'card-images',
  'card-images',
  true,
  5242880,
  ARRAY['image/jpeg','image/png','image/gif','image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='card_images_insert') THEN
    EXECUTE 'CREATE POLICY card_images_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = ''card-images'')';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='card_images_select') THEN
    EXECUTE 'CREATE POLICY card_images_select ON storage.objects FOR SELECT USING (bucket_id = ''card-images'')';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='card_images_delete') THEN
    EXECUTE 'CREATE POLICY card_images_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = ''card-images'')';
  END IF;
END $$;