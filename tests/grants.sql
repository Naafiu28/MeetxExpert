-- Supabase grants its app roles on anything that already exists when a project is set up.
-- Tables the schema creates are covered by the "alter default privileges" in harness.sql,
-- which runs first, exactly as a real Supabase project does. Nothing here may undo a
-- revoke the schema makes on purpose.
grant usage on schema public to anon, authenticated;
