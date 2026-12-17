BEGIN;

CREATE TYPE public.room_audit_action AS ENUM (
    'member_role_changed', 'member_removed', 'ownership_transferred',
    'channel_created', 'channel_renamed', 'channel_deleted'
);

CREATE TABLE public.room_audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE ON UPDATE CASCADE,
    actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    channel_id uuid,
    action public.room_audit_action NOT NULL,
    old_role public.room_role,
    new_role public.room_role,
    created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX room_audit_logs_room_id_created_at_id_idx ON public.room_audit_logs (room_id, created_at, id);
CREATE INDEX room_audit_logs_actor_id_idx ON public.room_audit_logs (actor_id);
CREATE INDEX room_audit_logs_target_user_id_idx ON public.room_audit_logs (target_user_id);

ALTER TABLE public.room_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.room_audit_logs FROM PUBLIC, anon, authenticated, service_role;
CREATE POLICY room_audit_logs_deny_data_api ON public.room_audit_logs
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

COMMIT;
