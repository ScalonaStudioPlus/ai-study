-- Fix notebook_sources: replace FOR ALL with proper FOR INSERT
DROP POLICY IF EXISTS "insert_own_notebook_sources" ON notebook_sources;
CREATE POLICY "insert_own_notebook_sources" ON notebook_sources FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM notebooks
    WHERE notebooks.id = notebook_sources.notebook_id
      AND notebooks.user_id = auth.uid()
  ));

-- Fix notebook_artifacts: replace FOR ALL with proper FOR INSERT
DROP POLICY IF EXISTS "insert_own_notebook_artifacts" ON notebook_artifacts;
CREATE POLICY "insert_own_notebook_artifacts" ON notebook_artifacts FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM notebooks
    WHERE notebooks.id = notebook_artifacts.notebook_id
      AND notebooks.user_id = auth.uid()
  ));
