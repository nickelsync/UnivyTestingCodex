BEGIN;
SET LOCAL search_path TO public, pg_catalog;

CREATE TYPE "room_level" AS ENUM ('beginner', 'intermediate', 'advanced');


CREATE TYPE "room_visibility" AS ENUM ('public', 'private');


CREATE TYPE "room_role" AS ENUM ('owner', 'admin', 'mentor', 'moderator', 'member');


CREATE TYPE "room_invite_status" AS ENUM ('pending', 'accepted', 'declined', 'revoked');


CREATE TYPE "room_join_request_status" AS ENUM ('pending', 'approved', 'rejected', 'cancelled');

CREATE TABLE "rooms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "level" "room_level" NOT NULL,
    "visibility" "room_visibility" NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 50,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "room_members" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "room_role" NOT NULL DEFAULT 'member',
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_members_pkey" PRIMARY KEY ("room_id","user_id")
);

CREATE TABLE "room_invite_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "room_id" UUID NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "room_invite_codes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "room_invites" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "room_id" UUID NOT NULL,
    "inviter_id" UUID,
    "invitee_id" UUID NOT NULL,
    "status" "room_invite_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "room_invites_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "room_join_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "room_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "reviewer_id" UUID,
    "status" "room_join_request_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(3),

    CONSTRAINT "room_join_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "room_channels" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "room_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_channels_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "rooms_visibility_created_at_id_idx" ON "rooms"("visibility", "created_at" DESC, "id" DESC);

CREATE INDEX "room_members_user_id_idx" ON "room_members"("user_id");

CREATE UNIQUE INDEX "room_invite_codes_code_hash_key" ON "room_invite_codes"("code_hash");

CREATE INDEX "room_invite_codes_room_id_idx" ON "room_invite_codes"("room_id");

CREATE INDEX "room_invite_codes_created_by_idx" ON "room_invite_codes"("created_by");

CREATE INDEX "room_invites_room_id_status_idx" ON "room_invites"("room_id", "status");

CREATE INDEX "room_invites_inviter_id_idx" ON "room_invites"("inviter_id");

CREATE INDEX "room_invites_invitee_id_status_idx" ON "room_invites"("invitee_id", "status");

CREATE INDEX "room_join_requests_room_id_status_created_at_id_idx" ON "room_join_requests"("room_id", "status", "created_at", "id");

CREATE INDEX "room_join_requests_requester_id_idx" ON "room_join_requests"("requester_id");

CREATE INDEX "room_join_requests_reviewer_id_idx" ON "room_join_requests"("reviewer_id");

CREATE UNIQUE INDEX "room_channels_room_id_name_key" ON "room_channels"("room_id", "name");

ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_members" ADD CONSTRAINT "room_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_invite_codes" ADD CONSTRAINT "room_invite_codes_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_invite_codes" ADD CONSTRAINT "room_invite_codes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_inviter_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "room_invites" ADD CONSTRAINT "room_invites_invitee_id_fkey" FOREIGN KEY ("invitee_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_join_requests" ADD CONSTRAINT "room_join_requests_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_join_requests" ADD CONSTRAINT "room_join_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "room_join_requests" ADD CONSTRAINT "room_join_requests_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "room_channels" ADD CONSTRAINT "room_channels_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE public.rooms
    ADD CONSTRAINT rooms_name_check CHECK (name ~ '[^[:space:]]'),
    ADD CONSTRAINT rooms_category_check CHECK (category ~ '[^[:space:]]'),
    ADD CONSTRAINT rooms_tags_check CHECK (tags IS NOT NULL AND array_position(tags, NULL) IS NULL),
    ADD CONSTRAINT rooms_capacity_check CHECK (capacity BETWEEN 1 AND 200);

-- Transfers can demote the old owner and promote the new owner in one transaction.
CREATE UNIQUE INDEX room_members_one_owner_idx ON public.room_members (room_id) WHERE role = 'owner';

ALTER TABLE public.room_invite_codes
    ADD CONSTRAINT room_invite_codes_hash_check CHECK (code_hash ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT room_invite_codes_expires_at_check CHECK (expires_at > created_at),
    ADD CONSTRAINT room_invite_codes_revoked_at_check CHECK (revoked_at >= created_at);

ALTER TABLE public.room_invites
    ADD CONSTRAINT room_invites_distinct_users_check CHECK (inviter_id <> invitee_id),
    ADD CONSTRAINT room_invites_resolution_check CHECK ((status = 'pending') = (resolved_at IS NULL)),
    ADD CONSTRAINT room_invites_resolved_at_check CHECK (resolved_at >= created_at);
CREATE UNIQUE INDEX room_invites_one_pending_idx ON public.room_invites (room_id, invitee_id) WHERE status = 'pending';

ALTER TABLE public.room_join_requests
    ADD CONSTRAINT room_join_requests_resolution_check CHECK ((status = 'pending') = (resolved_at IS NULL)),
    ADD CONSTRAINT room_join_requests_resolved_at_check CHECK (resolved_at >= created_at),
    ADD CONSTRAINT room_join_requests_reviewer_check CHECK (
        reviewer_id IS NULL OR (reviewer_id <> requester_id AND status IN ('approved', 'rejected'))
    );
CREATE UNIQUE INDEX room_join_requests_one_pending_idx ON public.room_join_requests (room_id, requester_id) WHERE status = 'pending';

ALTER TABLE public.room_channels
    ADD CONSTRAINT room_channels_name_check CHECK (name ~ '[^[:space:]]');

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_channels ENABLE ROW LEVEL SECURITY;

-- NestJS authorizes room discovery, membership and management.
REVOKE ALL ON TABLE public.rooms, public.room_members, public.room_invite_codes,
    public.room_invites, public.room_join_requests, public.room_channels FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY rooms_deny_data_api ON public.rooms
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY room_members_deny_data_api ON public.room_members
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY room_invite_codes_deny_data_api ON public.room_invite_codes
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY room_invites_deny_data_api ON public.room_invites
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY room_join_requests_deny_data_api ON public.room_join_requests
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY room_channels_deny_data_api ON public.room_channels
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

COMMIT;
