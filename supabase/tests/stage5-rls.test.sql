BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path TO public, extensions;
SELECT plan(112);

INSERT INTO auth.users (id) VALUES
    ('84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('85df0274-6279-4ac4-be70-ba5c67805663'),
    ('86c3038a-37c5-4404-8681-6900f2e92873');

INSERT INTO public.swipes (actor_id, target_id, decision) VALUES ('84dcae12-4e83-4f12-a620-e9e95956ac61', '85df0274-6279-4ac4-be70-ba5c67805663', 'like');
INSERT INTO public.matches (user_low, user_high) VALUES ('84dcae12-4e83-4f12-a620-e9e95956ac61', '85df0274-6279-4ac4-be70-ba5c67805663');
INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ('84dcae12-4e83-4f12-a620-e9e95956ac61', '85df0274-6279-4ac4-be70-ba5c67805663');
INSERT INTO public.reports (reporter_id, target_kind, target_id, reason)
VALUES ('84dcae12-4e83-4f12-a620-e9e95956ac61', 'user', '85df0274-6279-4ac4-be70-ba5c67805663', 'Stage 5 test report');
INSERT INTO public.notifications (recipient_id, kind) VALUES ('84dcae12-4e83-4f12-a620-e9e95956ac61', 'match');

INSERT INTO public.rooms (id, name, category, level, visibility) VALUES
    ('88a63341-71ba-4cec-972c-6925ae3ccbc2', 'RLS private room', 'Study', 'beginner', 'private'),
    ('88a63341-71ba-4cec-972c-6925ae3ccbc3', 'RLS public room', 'Study', 'beginner', 'public');
INSERT INTO public.room_members (room_id, user_id, role) VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', '84dcae12-4e83-4f12-a620-e9e95956ac61', 'owner');
INSERT INTO public.room_invite_codes (room_id, code_hash, created_by)
VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', repeat('d', 64), '84dcae12-4e83-4f12-a620-e9e95956ac61');
INSERT INTO public.room_invites (room_id, inviter_id, invitee_id)
VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', '85df0274-6279-4ac4-be70-ba5c67805663', '84dcae12-4e83-4f12-a620-e9e95956ac61');
INSERT INTO public.room_join_requests (room_id, requester_id) VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', '85df0274-6279-4ac4-be70-ba5c67805663');
INSERT INTO public.room_channels (room_id, name) VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', 'general');
INSERT INTO public.room_audit_logs (room_id, actor_id, action)
VALUES ('88a63341-71ba-4cec-972c-6925ae3ccbc2', '84dcae12-4e83-4f12-a620-e9e95956ac61', 'channel_created');

CREATE TEMP TABLE rls_room_fixtures (table_name name PRIMARY KEY, key_column name, key_value uuid, fixture jsonb);
INSERT INTO rls_room_fixtures (table_name, key_column, key_value) VALUES
    ('swipes', 'actor_id', '84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('matches', 'user_low', '84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('user_blocks', 'blocker_id', '84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('reports', 'reporter_id', '84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('notifications', 'recipient_id', '84dcae12-4e83-4f12-a620-e9e95956ac61'),
    ('rooms', 'id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_members', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_invite_codes', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_invites', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_join_requests', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_channels', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2'),
    ('room_audit_logs', 'room_id', '88a63341-71ba-4cec-972c-6925ae3ccbc2');

-- Capture existing fixture rows as the database owner. Temporary grants and pass-through
-- policies isolate the effect of the production restrictive policies.
DO $fixtures$
DECLARE
    item record;
    row_data jsonb;
BEGIN
    FOR item IN SELECT * FROM rls_room_fixtures LOOP
        EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE %I = $1', item.table_name, item.key_column)
            INTO STRICT row_data USING item.key_value;
        UPDATE rls_room_fixtures SET fixture = row_data WHERE table_name = item.table_name;

        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO anon, authenticated', item.table_name);
        EXECUTE format(
            'CREATE POLICY stage5_test_allow ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)',
            item.table_name
        );
    END LOOP;
END
$fixtures$;
GRANT SELECT ON rls_room_fixtures TO anon, authenticated;

SELECT is((SELECT count(fixture) FROM rls_room_fixtures), 12::bigint,
    'the database owner can read each discovery, room, and audit fixture');

CREATE FUNCTION pg_temp.stage5_affected_rows(statement text)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER AS $body$
DECLARE
    affected bigint;
BEGIN
    EXECUTE statement;
    GET DIAGNOSTICS affected = ROW_COUNT;
    RETURN affected;
END
$body$;

CREATE FUNCTION pg_temp.verify_stage5_direct_access(persona text)
RETURNS SETOF text LANGUAGE plpgsql SECURITY INVOKER AS $body$
BEGIN
    RETURN QUERY
        SELECT is_empty(
            format('SELECT 1 FROM public.%I WHERE %I = %L', table_name, key_column, key_value),
            format('%s cannot read %s', persona, table_name))
        FROM pg_temp.rls_room_fixtures ORDER BY table_name;

    -- Replaying an existing row is rejected by RLS before uniqueness checks can run.
    RETURN QUERY
        SELECT throws_ok(
            format('INSERT INTO public.%1$I SELECT (jsonb_populate_record(NULL::public.%1$I, %2$L)).*', table_name, fixture),
            '42501', NULL, format('%s cannot insert into %s', persona, table_name))
        FROM pg_temp.rls_room_fixtures ORDER BY table_name;

    RETURN QUERY
        SELECT is(pg_temp.stage5_affected_rows(
            format('UPDATE public.%1$I SET %2$I = %2$I WHERE %2$I = %3$L', table_name, key_column, key_value)),
            0::bigint, format('%s cannot update %s', persona, table_name))
        FROM pg_temp.rls_room_fixtures ORDER BY table_name;

    RETURN QUERY
        SELECT is(pg_temp.stage5_affected_rows(
            format('DELETE FROM public.%I WHERE %I = %L', table_name, key_column, key_value)),
            0::bigint, format('%s cannot delete from %s', persona, table_name))
        FROM pg_temp.rls_room_fixtures ORDER BY table_name;
END
$body$;

SET LOCAL ROLE anon;
SELECT * FROM pg_temp.verify_stage5_direct_access('anonymous visitor');
SELECT is_empty($$
    SELECT id FROM public.rooms WHERE id = '88a63341-71ba-4cec-972c-6925ae3ccbc3'
$$, 'the public room is visible through the application API boundary only');
RESET ROLE;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub":"84dcae12-4e83-4f12-a620-e9e95956ac61","role":"authenticated"}';
SELECT is(auth.uid(), '84dcae12-4e83-4f12-a620-e9e95956ac61'::uuid, 'the authenticated fixture uses the room owner subject');
SELECT * FROM pg_temp.verify_stage5_direct_access('authenticated owner and data participant');

SET LOCAL request.jwt.claims TO '{"sub":"86c3038a-37c5-4404-8681-6900f2e92873","role":"authenticated"}';
SELECT is(auth.uid(), '86c3038a-37c5-4404-8681-6900f2e92873'::uuid, 'the unrelated account has a different authenticated subject');
SELECT is_empty(
    format('SELECT 1 FROM public.%I WHERE %I = %L', table_name, key_column, key_value),
    format('unrelated authenticated account cannot read %s', table_name))
FROM rls_room_fixtures ORDER BY table_name;
RESET ROLE;

SELECT * FROM finish();
ROLLBACK;
