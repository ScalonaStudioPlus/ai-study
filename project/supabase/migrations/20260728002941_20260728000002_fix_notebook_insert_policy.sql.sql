/*
# Fix notebooks INSERT RLS policy

## Problem
The original migration created the INSERT policy on `notebooks` without
the `FOR INSERT` clause. Without it, the policy defaults to `FOR ALL`,
which is incorrect for an insert-only policy and can cause the insert
to be rejected by RLS.

## Fix
Drop the broken `insert_own_notebooks` policy and recreate it with the
correct `FOR INSERT` clause. All other policies remain unchanged.
*/

DROP POLICY IF EXISTS "insert_own_notebooks" ON notebooks;
CREATE POLICY "insert_own_notebooks" ON notebooks FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);
