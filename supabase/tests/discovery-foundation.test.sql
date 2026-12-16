BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(11);

SELECT is((SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity
    AND tablename IN ('swipes', 'matches', 'user_blocks', 'reports', 'notifications')), 5::bigint,
    'RLS is enabled on all discovery foundation tables');

SELECT is_empty($$
    SELECT role_name, table_name
    FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name)
    CROSS JOIN (VALUES ('swipes'), ('matches'), ('user_blocks'), ('reports'), ('notifications')) AS tables(table_name)
    WHERE has_table_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_any_column_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE')
$$, 'Supabase Data API roles have no direct grants on the new tables');

INSERT INTO auth.users (id) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23'), ('2b933f91-fad9-46db-b4fc-47b619c028a4');
INSERT INTO public.swipes (actor_id, target_id, decision) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', '2b933f91-fad9-46db-b4fc-47b619c028a4', 'like'), ('2b933f91-fad9-46db-b4fc-47b619c028a4', '1bc34cf0-6fbe-40b1-9350-81ef46e85e23', 'like');
INSERT INTO public.matches (user_low, user_high) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', '2b933f91-fad9-46db-b4fc-47b619c028a4');

SELECT throws_ok($$
    INSERT INTO public.swipes (actor_id, target_id, decision) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', '1bc34cf0-6fbe-40b1-9350-81ef46e85e23', 'like')
$$, '23514', NULL, 'self swipes are rejected');

SELECT throws_ok($$
    INSERT INTO public.swipes (actor_id, target_id, decision) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', '2b933f91-fad9-46db-b4fc-47b619c028a4', 'pass')
$$, '23505', NULL, 'one decision is stored per directed pair');

SELECT throws_ok($$
    INSERT INTO public.matches (user_low, user_high) VALUES ('2b933f91-fad9-46db-b4fc-47b619c028a4', '1bc34cf0-6fbe-40b1-9350-81ef46e85e23')
$$, '23514', NULL, 'reverse match pairs are rejected');

SELECT throws_ok($$
    INSERT INTO public.matches (user_low, user_high) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', '2b933f91-fad9-46db-b4fc-47b619c028a4')
$$, '23505', NULL, 'the canonical match pair is unique');

SELECT throws_ok($$
    INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ('2b933f91-fad9-46db-b4fc-47b619c028a4', '2b933f91-fad9-46db-b4fc-47b619c028a4')
$$, '23514', NULL, 'self blocks are rejected');

SELECT throws_ok($$
    INSERT INTO public.reports (reporter_id, target_kind, target_id, reason) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', 'direct_message', '2b933f91-fad9-46db-b4fc-47b619c028a4', 'Test')
$$, '23514', NULL, 'a direct message report must retain its message snapshot');

SELECT throws_ok($$
    INSERT INTO public.reports (reporter_id, target_kind, target_id, reason, message_snapshot) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', 'user', '2b933f91-fad9-46db-b4fc-47b619c028a4', 'Test', 'Unrelated message')
$$, '23514', NULL, 'a user report cannot store a message snapshot');

SELECT throws_ok($$
    INSERT INTO public.notifications (recipient_id, kind, payload) VALUES ('1bc34cf0-6fbe-40b1-9350-81ef46e85e23', 'match', '[]')
$$, '23514', NULL, 'notification payloads must be objects');

-- Closing a match retains the row and its reference for later conversation history.
UPDATE public.matches SET ended_at = CURRENT_TIMESTAMP WHERE user_low = '1bc34cf0-6fbe-40b1-9350-81ef46e85e23' AND user_high = '2b933f91-fad9-46db-b4fc-47b619c028a4';
SELECT is((SELECT count(*) FROM public.matches
    WHERE user_low = '1bc34cf0-6fbe-40b1-9350-81ef46e85e23' AND user_high = '2b933f91-fad9-46db-b4fc-47b619c028a4' AND ended_at IS NOT NULL),
    1::bigint, 'an ended match retains its canonical row');

SELECT * FROM finish();
ROLLBACK;
