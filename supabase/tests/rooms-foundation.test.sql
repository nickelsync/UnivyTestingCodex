BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(21);

SELECT is(
    (SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity
     AND tablename IN ('rooms', 'room_members', 'room_invite_codes', 'room_invites', 'room_join_requests', 'room_channels', 'room_audit_logs')),
    7::bigint, 'RLS is enabled on all room tables, including the audit log'
);

SELECT is_empty($$
    SELECT role_name, table_name
    FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS roles(role_name)
    CROSS JOIN (VALUES ('rooms'), ('room_members'), ('room_invite_codes'), ('room_invites'), ('room_join_requests'), ('room_channels'), ('room_audit_logs')) AS tables(table_name)
    WHERE has_table_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_any_column_privilege(role_name, 'public.' || table_name, 'SELECT, INSERT, UPDATE')
$$, 'Supabase Data API roles have no direct grants on room tables');

INSERT INTO auth.users (id) VALUES ('1d1d8130-809a-4e07-82ae-c83b134bc917'), ('2bf652ab-7114-4160-bcd5-d69fd2d74cdf');
INSERT INTO public.rooms (id, name, category, level, visibility)
VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', 'Room QA', 'Math', 'beginner', 'private');
INSERT INTO public.room_members (room_id, user_id, role) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '1d1d8130-809a-4e07-82ae-c83b134bc917', 'owner');
INSERT INTO public.room_invite_codes (room_id, code_hash, created_by) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', repeat('a', 64), '1d1d8130-809a-4e07-82ae-c83b134bc917');
INSERT INTO public.room_invites (room_id, inviter_id, invitee_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '1d1d8130-809a-4e07-82ae-c83b134bc917', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf');
INSERT INTO public.room_join_requests (room_id, requester_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf');
INSERT INTO public.room_channels (room_id, name) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', 'general');

SELECT is((SELECT capacity FROM public.rooms WHERE id = '19300289-7c0a-4d28-a20e-32cc44f2704a'), 50, 'the room capacity defaults to 50');

SELECT throws_ok($$
    INSERT INTO public.rooms (name, category, level, visibility, capacity) VALUES ('Overflow', 'Math', 'advanced', 'public', 201)
$$, '23514', NULL, 'room capacity cannot exceed 200');

SELECT throws_ok($$
    INSERT INTO public.room_members (room_id, user_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '1d1d8130-809a-4e07-82ae-c83b134bc917')
$$, '23505', NULL, 'a membership is unique per room and user');

SELECT throws_ok($$
    INSERT INTO public.room_members (room_id, user_id, role) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf', 'owner')
$$, '23505', NULL, 'a room cannot have two owners');

SELECT throws_ok($$
    INSERT INTO public.room_invite_codes (room_id, code_hash) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', 'plaintext')
$$, '23514', NULL, 'invite codes require a 64-character lowercase hex hash');

SELECT throws_ok($$
    INSERT INTO public.room_invite_codes (room_id, code_hash) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', repeat('a', 64))
$$, '23505', NULL, 'an exact code hash maps to only one room code');

SELECT throws_ok($$
    INSERT INTO public.room_invites (room_id, inviter_id, invitee_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '1d1d8130-809a-4e07-82ae-c83b134bc917', '1d1d8130-809a-4e07-82ae-c83b134bc917')
$$, '23514', NULL, 'a user cannot invite themselves');

SELECT throws_ok($$
    INSERT INTO public.room_invites (room_id, inviter_id, invitee_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '1d1d8130-809a-4e07-82ae-c83b134bc917', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf')
$$, '23505', NULL, 'only one pending invite per recipient and room');

SELECT throws_ok($$
    INSERT INTO public.room_join_requests (room_id, requester_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf')
$$, '23505', NULL, 'only one pending join request per user and room');

SELECT throws_ok($$
    UPDATE public.room_join_requests SET status = 'approved' WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
$$, '23514', NULL, 'approval requires a resolution timestamp');

SELECT throws_ok($$
    INSERT INTO public.room_channels (room_id, name) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', 'general')
$$, '23505', NULL, 'channel names are unique within a room');

UPDATE public.room_join_requests SET status = 'rejected', resolved_at = CURRENT_TIMESTAMP, reviewer_id = '1d1d8130-809a-4e07-82ae-c83b134bc917'
WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a';
SELECT lives_ok($$
    INSERT INTO public.room_join_requests (room_id, requester_id) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf')
$$, 'the requester can submit a new request after one is resolved');

SELECT throws_ok($$
    DELETE FROM auth.users WHERE id = '1d1d8130-809a-4e07-82ae-c83b134bc917'
$$, '23514', 'Transfer room ownership before removing the Owner', 'account deletion cannot cascade away the Owner');
SELECT throws_ok($$
    DELETE FROM public.room_members WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a' AND role = 'owner'
$$, '23514', 'Transfer room ownership before removing the Owner', 'direct removal cannot leave a room without an Owner');
SELECT is((SELECT count(*) FROM public.room_members WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a' AND role = 'owner'),
    1::bigint, 'the protected Owner remains after both attempts');
SELECT lives_ok($$
    DELETE FROM auth.users WHERE id = '2bf652ab-7114-4160-bcd5-d69fd2d74cdf'
$$, 'an account with no owned rooms can still be deleted');

INSERT INTO auth.users (id) VALUES ('2bf652ab-7114-4160-bcd5-d69fd2d74cdf');
UPDATE public.room_members SET role = 'member' WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a' AND user_id = '1d1d8130-809a-4e07-82ae-c83b134bc917';
INSERT INTO public.room_members (room_id, user_id, role) VALUES ('19300289-7c0a-4d28-a20e-32cc44f2704a', '2bf652ab-7114-4160-bcd5-d69fd2d74cdf', 'owner');
SELECT lives_ok($$
    DELETE FROM auth.users WHERE id = '1d1d8130-809a-4e07-82ae-c83b134bc917'
$$, 'the former Owner can delete their account after a transfer');
SELECT is((SELECT user_id FROM public.room_members WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a' AND role = 'owner'),
    '2bf652ab-7114-4160-bcd5-d69fd2d74cdf'::uuid, 'the new Owner retains control of the room');

DELETE FROM public.rooms WHERE id = '19300289-7c0a-4d28-a20e-32cc44f2704a';
SELECT is_empty($$
    SELECT room_id FROM public.room_members WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
    UNION ALL SELECT room_id FROM public.room_invite_codes WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
    UNION ALL SELECT room_id FROM public.room_invites WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
    UNION ALL SELECT room_id FROM public.room_join_requests WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
    UNION ALL SELECT room_id FROM public.room_channels WHERE room_id = '19300289-7c0a-4d28-a20e-32cc44f2704a'
$$, 'removing a test room cascades to its dependent rows');

SELECT * FROM finish();
ROLLBACK;
