BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;

SELECT plan(17);

SELECT is(
    (SELECT count(*) FROM pg_tables
     WHERE schemaname = 'public' AND tablename IN ('profiles', 'terms_acceptance', 'platform_roles') AND rowsecurity),
    3::bigint,
    'RLS is enabled on all three account tables'
);

SELECT is_empty($$
    SELECT role_name, table_name
    FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name)
    CROSS JOIN (VALUES ('profiles'), ('terms_acceptance'), ('platform_roles')) AS tables(table_name)
    WHERE has_table_privilege(role_name, 'public.' || table_name,
                             'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
       OR has_any_column_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE, REFERENCES')
$$, 'Supabase Data API roles have no account table grants');

INSERT INTO auth.users (id) VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af');
INSERT INTO public.profiles (id) VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af');
INSERT INTO public.platform_roles (user_id) VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af');

SELECT is((SELECT nickname::text FROM public.profiles WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af'),
          NULL::text, 'onboarding can start without a nickname');
SELECT is((SELECT tag::text FROM public.profiles WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af'),
          'student', 'the profile starts with the Student tag');
SELECT is((SELECT role::text FROM public.platform_roles WHERE user_id = '86d10827-b9dd-4161-b267-fa8796cb23af'),
          'user', 'the platform role defaults to an ordinary user');

UPDATE public.profiles SET tag = 'mentor' WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af';
SELECT is((SELECT role::text FROM public.platform_roles WHERE user_id = '86d10827-b9dd-4161-b267-fa8796cb23af'),
          'user', 'choosing Mentor does not change the platform role');

SELECT throws_ok($$
    UPDATE public.profiles SET nickname = '  a ' WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af'
$$, '23514', NULL, 'a nickname with fewer than three characters after trimming is rejected');
SELECT throws_ok($$
    INSERT INTO public.profiles (id) VALUES ('096c92cf-5f99-42e6-b475-8e82614e571b')
$$, '23503', NULL, 'a profile requires a Supabase Auth user');

SELECT throws_ok($$
    INSERT INTO public.terms_acceptance (user_id, terms_version, privacy_version, age_confirmed)
    VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af', 'v1', 'v1', false)
$$, '23514', NULL, 'consent requires an affirmative age confirmation');
SELECT throws_ok($$
    INSERT INTO public.terms_acceptance (user_id, terms_version, privacy_version, age_confirmed)
    VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af', 'v1', ' ', true)
$$, '23514', NULL, 'consent requires a non-empty Privacy version');

INSERT INTO public.terms_acceptance (user_id, terms_version, privacy_version, age_confirmed)
VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af', 'v1', 'v1', true),
       ('86d10827-b9dd-4161-b267-fa8796cb23af', 'v2', 'v1', true);

SELECT is(
    (SELECT count(*) FROM public.terms_acceptance
     WHERE user_id = '86d10827-b9dd-4161-b267-fa8796cb23af' AND accepted_at IS NOT NULL),
    2::bigint,
    'both consent versions are timestamped and retained'
);
SELECT throws_ok($$
    INSERT INTO public.terms_acceptance (user_id, terms_version, privacy_version, age_confirmed)
    VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af', 'v1', 'v1', true)
$$, '23505', NULL, 'the same Terms and Privacy versions cannot be recorded twice');

-- Check the row policies separately while these test-only grants are in effect.
GRANT SELECT ON public.profiles, public.terms_acceptance, public.platform_roles TO authenticated;
GRANT INSERT ON public.platform_roles TO authenticated;
SET LOCAL ROLE authenticated;
SELECT is_empty('SELECT id FROM public.profiles', 'RLS hides profile rows');
SELECT is_empty('SELECT user_id FROM public.terms_acceptance', 'RLS hides consent records');
SELECT is_empty('SELECT user_id FROM public.platform_roles', 'RLS hides platform role records');
SELECT throws_ok($$
    INSERT INTO public.platform_roles (user_id, role)
    VALUES ('86d10827-b9dd-4161-b267-fa8796cb23af', 'platform_admin')
$$, '42501', NULL, 'RLS prevents clients from assigning a platform role');
RESET ROLE;

DELETE FROM auth.users WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af';
SELECT is_empty($$
    SELECT id FROM public.profiles WHERE id = '86d10827-b9dd-4161-b267-fa8796cb23af'
    UNION ALL
    SELECT user_id FROM public.terms_acceptance WHERE user_id = '86d10827-b9dd-4161-b267-fa8796cb23af'
    UNION ALL
    SELECT user_id FROM public.platform_roles WHERE user_id = '86d10827-b9dd-4161-b267-fa8796cb23af'
$$, 'removing the test Auth user removes the associated account records');

SELECT * FROM finish();
ROLLBACK;
