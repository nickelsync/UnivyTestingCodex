BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(17);

SELECT is(
    (SELECT count(*) FROM pg_tables WHERE schemaname = 'public'
     AND tablename IN ('profile_skills', 'profile_interests', 'user_preferences') AND rowsecurity),
    3::bigint, 'profile data and preferences use RLS'
);
SELECT is_empty($$
    SELECT role_name, table_name
    FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name)
    CROSS JOIN (VALUES ('profile_skills'), ('profile_interests'), ('user_preferences')) AS tables(table_name)
    WHERE has_table_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_any_column_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE')
$$, 'Supabase Data API roles have no access to profile details or preferences');

INSERT INTO auth.users (id) VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb');
INSERT INTO public.profiles (id) VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb');
INSERT INTO public.user_preferences (user_id) VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb');
INSERT INTO public.profile_skills (profile_id, slot, name)
    SELECT 'd74601a8-3c99-4632-b6cb-6adb80d270eb', slot, 'Skill ' || slot
    FROM generate_series(1, 10) AS slot;
INSERT INTO public.profile_interests (profile_id, slot, name)
    SELECT 'd74601a8-3c99-4632-b6cb-6adb80d270eb', slot, 'Interest ' || slot
    FROM generate_series(1, 10) AS slot;

SELECT results_eq($$
    SELECT discoverable, show_skills_interests, locale::text, theme::text
    FROM public.user_preferences WHERE user_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb'
$$, $$VALUES (false, false, 'id'::text, 'dark'::text)$$, 'preference defaults match privacy and locale choices');

SELECT throws_ok($$
    INSERT INTO public.profile_skills VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb', 11, 'Overflow')
$$, '23514', NULL, 'an eleventh skill is rejected');
SELECT throws_ok($$
    INSERT INTO public.profile_interests VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb', 11, 'Overflow')
$$, '23514', NULL, 'an eleventh interest is rejected');
SELECT throws_ok($$
    INSERT INTO public.profile_interests VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb', 1, 'Duplicate slot')
$$, '23505', NULL, 'a slot cannot hold two entries');
SELECT throws_ok($$
    UPDATE public.profile_skills SET name = 'Skill 1' WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb' AND slot = 2
$$, '23505', NULL, 'skill names must be unique per profile');
SELECT throws_ok($$
    UPDATE public.profile_interests SET name = E' \t ' WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb' AND slot = 1
$$, '23514', NULL, 'a whitespace-only interest is rejected');

SELECT is((SELECT public FROM storage.buckets WHERE id = 'avatars'), false, 'the avatar bucket is private');
-- Temporary grants and permissive policies prove the restrictive policies work independently.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_skills, public.profile_interests, public.user_preferences
    TO anon, authenticated;
CREATE POLICY test_skills_allow_all ON public.profile_skills FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY test_interests_allow_all ON public.profile_interests FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY test_preferences_allow_all ON public.user_preferences FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY test_storage_allow_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK (true);
SET LOCAL ROLE anon;
SELECT is_empty($$
    SELECT profile_id FROM public.profile_skills
    UNION ALL SELECT profile_id FROM public.profile_interests
    UNION ALL SELECT user_id FROM public.user_preferences
$$, 'RLS filters anonymous reads despite temporary grants and a permissive policy');
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT is_empty('SELECT profile_id FROM public.profile_skills', 'RLS hides skills even with a grant');
SELECT is_empty('SELECT profile_id FROM public.profile_interests', 'RLS hides interests even with a grant');
SELECT is_empty('SELECT user_id FROM public.user_preferences', 'RLS hides preferences even with a grant');
SELECT throws_ok($$
    INSERT INTO public.profile_skills VALUES ('d74601a8-3c99-4632-b6cb-6adb80d270eb', 1, 'Unapproved skill')
$$, '42501', NULL, 'RLS rejects direct profile inserts even with a permissive policy');
UPDATE public.user_preferences SET discoverable = true WHERE user_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb';
DELETE FROM public.profile_interests WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb';
SELECT throws_ok($$
    INSERT INTO storage.objects (bucket_id, name) VALUES ('avatars', 'test-avatar.png')
$$, '42501', NULL, 'a permissive policy cannot grant clients direct writes to the avatar bucket');
RESET ROLE;

SELECT results_eq($$
    SELECT discoverable, (SELECT count(*) FROM public.profile_interests
                          WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb')
    FROM public.user_preferences WHERE user_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb'
$$, $$VALUES (false, 10::bigint)$$, 'direct preference updates and interest deletes leave the rows unchanged');

DELETE FROM auth.users WHERE id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb';
SELECT is_empty($$
    SELECT profile_id FROM public.profile_skills WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb'
    UNION ALL
    SELECT profile_id FROM public.profile_interests WHERE profile_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb'
    UNION ALL
    SELECT user_id FROM public.user_preferences WHERE user_id = 'd74601a8-3c99-4632-b6cb-6adb80d270eb'
$$, 'account deletion cascades to skills, interests, and preferences');

SELECT * FROM finish();
ROLLBACK;
