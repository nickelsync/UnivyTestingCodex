BEGIN;

CREATE TYPE public.preference_locale AS ENUM ('id', 'en');
CREATE TYPE public.preference_theme AS ENUM ('dark', 'light', 'system');

-- Bounded slots and the primary key enforce the limit even during concurrent inserts.
CREATE TABLE public.profile_skills (
    profile_id UUID NOT NULL,
    slot SMALLINT NOT NULL,
    name TEXT NOT NULL,
    CONSTRAINT profile_skills_pkey PRIMARY KEY (profile_id, slot),
    CONSTRAINT profile_skills_profile_id_fkey FOREIGN KEY (profile_id)
        REFERENCES public.profiles (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT profile_skills_slot_check CHECK (slot BETWEEN 1 AND 10),
    CONSTRAINT profile_skills_name_check CHECK (name ~ '[^[:space:]]' AND name = btrim(name))
);

CREATE UNIQUE INDEX profile_skills_profile_id_name_key ON public.profile_skills (profile_id, name);

CREATE TABLE public.profile_interests (
    profile_id UUID NOT NULL,
    slot SMALLINT NOT NULL,
    name TEXT NOT NULL,
    CONSTRAINT profile_interests_pkey PRIMARY KEY (profile_id, slot),
    CONSTRAINT profile_interests_profile_id_fkey FOREIGN KEY (profile_id)
        REFERENCES public.profiles (id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT profile_interests_slot_check CHECK (slot BETWEEN 1 AND 10),
    CONSTRAINT profile_interests_name_check CHECK (name ~ '[^[:space:]]' AND name = btrim(name))
);

CREATE UNIQUE INDEX profile_interests_profile_id_name_key ON public.profile_interests (profile_id, name);

CREATE TABLE public.user_preferences (
    user_id UUID NOT NULL,
    discoverable BOOLEAN NOT NULL DEFAULT false,
    show_skills_interests BOOLEAN NOT NULL DEFAULT false,
    locale public.preference_locale NOT NULL DEFAULT 'id',
    theme public.preference_theme NOT NULL DEFAULT 'dark',
    CONSTRAINT user_preferences_pkey PRIMARY KEY (user_id),
    CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id)
        REFERENCES auth.users (id) ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE public.profile_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_interests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profile_skills, public.profile_interests, public.user_preferences
    FROM PUBLIC, anon, authenticated, service_role;
CREATE POLICY profile_skills_deny_data_api ON public.profile_skills
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY profile_interests_deny_data_api ON public.profile_interests
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
CREATE POLICY user_preferences_deny_data_api ON public.user_preferences
    AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);

INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', false)
ON CONFLICT (id) DO UPDATE SET public = false;

-- The API authorizes requests and issues signed URLs via Storage.
CREATE POLICY avatars_require_server_access ON storage.objects
    AS RESTRICTIVE FOR ALL TO anon, authenticated
    USING (bucket_id <> 'avatars') WITH CHECK (bucket_id <> 'avatars');

COMMIT;
