BEGIN;

-- Objects created by the migration role require explicit grants to Supabase API roles.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;

-- Prisma creates its migration history before applying migrations on the target database.
-- A shadow database may replay this SQL without a migration history table.
DO $$
BEGIN
    IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
        ALTER TABLE public._prisma_migrations ENABLE ROW LEVEL SECURITY;
        REVOKE ALL ON TABLE public._prisma_migrations FROM PUBLIC, anon, authenticated, service_role;
    END IF;
END;
$$;

COMMIT;
