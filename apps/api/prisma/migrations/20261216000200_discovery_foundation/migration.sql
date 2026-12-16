BEGIN;

CREATE TYPE public.swipe_decision AS ENUM ('like', 'pass');
CREATE TYPE public.report_target AS ENUM ('user', 'room', 'room_message', 'direct_message');
CREATE TYPE public.report_status AS ENUM ('pending', 'reviewed');
CREATE TYPE public.notification_kind AS ENUM (
    'match', 'direct_message', 'mention', 'reply', 'join_request', 'join_result',
    'quiz_published', 'essay_graded', 'incoming_call', 'moderation_action'
);

CREATE TABLE public.swipes (
    actor_id UUID NOT NULL,
    target_id UUID NOT NULL,
    decision public.swipe_decision NOT NULL,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT swipes_pkey PRIMARY KEY (actor_id, target_id),
    CONSTRAINT swipes_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT swipes_target_id_fkey FOREIGN KEY (target_id) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT swipes_distinct_users_check CHECK (actor_id <> target_id)
);

CREATE TABLE public.matches (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    user_low UUID NOT NULL,
    user_high UUID NOT NULL,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMPTZ(3),
    CONSTRAINT matches_pkey PRIMARY KEY (id),
    CONSTRAINT matches_user_low_fkey FOREIGN KEY (user_low) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT matches_user_high_fkey FOREIGN KEY (user_high) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT matches_pair_order_check CHECK (user_low < user_high),
    CONSTRAINT matches_ended_at_check CHECK (ended_at >= created_at)
);

CREATE TABLE public.user_blocks (
    blocker_id UUID NOT NULL,
    blocked_id UUID NOT NULL,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT user_blocks_pkey PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT user_blocks_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT user_blocks_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT user_blocks_distinct_users_check CHECK (blocker_id <> blocked_id)
);

CREATE TABLE public.reports (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    reporter_id UUID,
    target_kind public.report_target NOT NULL,
    target_id UUID NOT NULL,
    reason TEXT NOT NULL,
    message_snapshot TEXT,
    status public.report_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT reports_pkey PRIMARY KEY (id),
    CONSTRAINT reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES auth.users (id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT reports_reason_check CHECK (reason ~ '[^[:space:]]'),
    CONSTRAINT reports_snapshot_check CHECK ((target_kind = 'direct_message') = (message_snapshot IS NOT NULL))
);

CREATE TABLE public.notifications (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL,
    kind public.notification_kind NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMPTZ(3),
    CONSTRAINT notifications_pkey PRIMARY KEY (id),
    CONSTRAINT notifications_recipient_id_fkey FOREIGN KEY (recipient_id) REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT notifications_payload_check CHECK (jsonb_typeof(payload) = 'object'),
    CONSTRAINT notifications_read_at_check CHECK (read_at >= created_at)
);

CREATE INDEX swipes_target_id_idx ON public.swipes (target_id);
CREATE INDEX matches_user_high_idx ON public.matches (user_high);
CREATE UNIQUE INDEX matches_user_low_user_high_key ON public.matches (user_low, user_high);
CREATE INDEX user_blocks_blocked_id_idx ON public.user_blocks (blocked_id);
CREATE INDEX reports_reporter_id_idx ON public.reports (reporter_id);
CREATE INDEX reports_status_created_at_id_idx ON public.reports (status, created_at DESC, id DESC);
CREATE INDEX notifications_recipient_id_created_at_id_idx ON public.notifications (recipient_id, created_at DESC, id DESC);

ALTER TABLE public.swipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- NestJS authorizes access through Prisma. No direct client access to discovery or moderation data.
REVOKE ALL ON TABLE public.swipes, public.matches, public.user_blocks, public.reports, public.notifications
    FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY swipes_deny_data_api ON public.swipes
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY matches_deny_data_api ON public.matches
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY user_blocks_deny_data_api ON public.user_blocks
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY reports_deny_data_api ON public.reports
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY notifications_deny_data_api ON public.notifications
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

COMMIT;
