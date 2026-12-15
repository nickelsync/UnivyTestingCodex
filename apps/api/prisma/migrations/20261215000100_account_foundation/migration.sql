BEGIN;

CREATE TYPE public.profile_tag AS ENUM ('student', 'mentor');
CREATE TYPE public.platform_role_kind AS ENUM ('user', 'platform_admin');

CREATE TABLE public.profiles (
    id UUID NOT NULL,
    nickname VARCHAR(30),
    bio VARCHAR(300),
    tag public.profile_tag NOT NULL DEFAULT 'student',
    avatar_path TEXT,
    suspended_at TIMESTAMPTZ(3),
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT profiles_pkey PRIMARY KEY (id),
    CONSTRAINT profiles_id_fkey FOREIGN KEY (id)
        REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT profiles_nickname_length_check CHECK (char_length(btrim(nickname)) >= 3)
);

CREATE TABLE public.terms_acceptance (
    user_id UUID NOT NULL,
    terms_version TEXT NOT NULL,
    privacy_version TEXT NOT NULL,
    age_confirmed BOOLEAN NOT NULL,
    accepted_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT terms_acceptance_pkey PRIMARY KEY (user_id, terms_version, privacy_version),
    CONSTRAINT terms_acceptance_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT terms_acceptance_terms_version_check CHECK (btrim(terms_version) <> ''),
    CONSTRAINT terms_acceptance_privacy_version_check CHECK (btrim(privacy_version) <> ''),
    CONSTRAINT terms_acceptance_age_confirmed_check CHECK (age_confirmed)
);

CREATE INDEX terms_acceptance_user_id_accepted_at_idx
    ON public.terms_acceptance (user_id, accepted_at DESC);

CREATE TABLE public.platform_roles (
    user_id UUID NOT NULL,
    role public.platform_role_kind NOT NULL DEFAULT 'user',
    CONSTRAINT platform_roles_pkey PRIMARY KEY (user_id),
    CONSTRAINT platform_roles_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.terms_acceptance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_roles ENABLE ROW LEVEL SECURITY;

-- NestJS authorizes access through Prisma. Supabase Data API roles have no access.
REVOKE ALL ON TABLE public.profiles, public.terms_acceptance, public.platform_roles
    FROM PUBLIC, anon, authenticated, service_role;

CREATE POLICY profiles_deny_data_api ON public.profiles
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY terms_acceptance_deny_data_api ON public.terms_acceptance
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY platform_roles_deny_data_api ON public.platform_roles
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

COMMIT;
