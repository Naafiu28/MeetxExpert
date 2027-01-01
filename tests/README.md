# Tests

`test_policies.py` loads [`supabase/schema.sql`](../supabase/schema.sql) into a real PostgreSQL and then tries things on it as an ordinary signed-in user: setting its own `is_admin`, reading somebody else's chat, approving its own verification. Supabase runs on PostgreSQL, so the rules being tested are the same ones that will be in force in production.

```bash
pip install pytest
# any PostgreSQL 15 or newer will do
TEST_DATABASE_URL=postgresql://postgres@localhost/postgres pytest tests/test_policies.py
```

`harness.sql` supplies the handful of things Supabase adds to PostgreSQL that the policies use: an `auth.uid()`, the `anon` and `authenticated` roles, and the grants those roles get. `grants.sql` runs after the schema and gives those roles the table rights Supabase gives them, so the policies are actually reached.

If a test fails, that means an ordinary user could do something they should not, or the app cannot do something it needs to. Both matter.
