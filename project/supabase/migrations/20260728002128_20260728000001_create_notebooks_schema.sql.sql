/*
# Create Notebook system (Cuadernos)

## Purpose
Introduce the "Cuaderno" (Notebook) as a central container so users can
import multiple sources (PDF, DOCX, PPT, web links, videos, pasted text),
process them with AI, and generate study artifacts (flashcard decks,
mind maps, image-occlusion decks) — all linked back to the same notebook.

## New Tables

1. `notebooks` — id, user_id, title, description, icon, color, status, timestamps
2. `notebook_sources` — id, notebook_id (FK CASCADE), type, title, content, url, file_path, status, created_at
3. `notebook_artifacts` — id, notebook_id (FK CASCADE), deck_id (FK SET NULL to decks), type, title, metadata (jsonb), created_at

## Security
- RLS enabled on all three tables.
- Owner-scoped CRUD via auth.uid() on notebooks.user_id.
- notebook_sources and notebook_artifacts scoped through parent notebook ownership via EXISTS subquery.
- user_id on notebooks defaults to auth.uid() so client inserts that omit user_id still satisfy WITH CHECK.

## Notes
- notebook_artifacts.deck_id links to the existing decks table so generated flashcard decks appear in the Library automatically.
- metadata jsonb allows flexible per-tool storage without schema changes.
*/

-- ── notebooks ──
CREATE TABLE IF NOT EXISTS notebooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  icon text NOT NULL DEFAULT '📓',
  color text NOT NULL DEFAULT '#5B3FDE',
  status text NOT NULL DEFAULT 'draft',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE notebooks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_notebooks" ON notebooks;
CREATE POLICY "select_own_notebooks" ON notebooks FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_notebooks" ON notebooks;
CREATE POLICY "insert_own_notebooks" ON notebooks
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_notebooks" ON notebooks;
CREATE POLICY "update_own_notebooks" ON notebooks FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_notebooks" ON notebooks;
CREATE POLICY "delete_own_notebooks" ON notebooks FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

-- ── notebook_sources ──
CREATE TABLE IF NOT EXISTS notebook_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notebook_id uuid NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  content text,
  url text,
  file_path text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE notebook_sources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_notebook_sources" ON notebook_sources;
CREATE POLICY "select_own_notebook_sources" ON notebook_sources FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_sources.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "insert_own_notebook_sources" ON notebook_sources;
CREATE POLICY "insert_own_notebook_sources" ON notebook_sources
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_sources.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "update_own_notebook_sources" ON notebook_sources;
CREATE POLICY "update_own_notebook_sources" ON notebook_sources FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_sources.notebook_id AND notebooks.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_sources.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_own_notebook_sources" ON notebook_sources;
CREATE POLICY "delete_own_notebook_sources" ON notebook_sources FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_sources.notebook_id AND notebooks.user_id = auth.uid())
  );

-- ── notebook_artifacts ──
CREATE TABLE IF NOT EXISTS notebook_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notebook_id uuid NOT NULL REFERENCES notebooks(id) ON DELETE CASCADE,
  deck_id uuid REFERENCES decks(id) ON DELETE SET NULL,
  type text NOT NULL,
  title text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE notebook_artifacts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_notebook_artifacts" ON notebook_artifacts;
CREATE POLICY "select_own_notebook_artifacts" ON notebook_artifacts FOR SELECT
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_artifacts.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "insert_own_notebook_artifacts" ON notebook_artifacts;
CREATE POLICY "insert_own_notebook_artifacts" ON notebook_artifacts
  TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_artifacts.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "update_own_notebook_artifacts" ON notebook_artifacts;
CREATE POLICY "update_own_notebook_artifacts" ON notebook_artifacts FOR UPDATE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_artifacts.notebook_id AND notebooks.user_id = auth.uid())
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_artifacts.notebook_id AND notebooks.user_id = auth.uid())
  );

DROP POLICY IF EXISTS "delete_own_notebook_artifacts" ON notebook_artifacts;
CREATE POLICY "delete_own_notebook_artifacts" ON notebook_artifacts FOR DELETE
  TO authenticated USING (
    EXISTS (SELECT 1 FROM notebooks WHERE notebooks.id = notebook_artifacts.notebook_id AND notebooks.user_id = auth.uid())
  );

-- ── Indexes ──
CREATE INDEX IF NOT EXISTS idx_notebooks_user_id ON notebooks(user_id);
CREATE INDEX IF NOT EXISTS idx_notebook_sources_notebook_id ON notebook_sources(notebook_id);
CREATE INDEX IF NOT EXISTS idx_notebook_artifacts_notebook_id ON notebook_artifacts(notebook_id);
