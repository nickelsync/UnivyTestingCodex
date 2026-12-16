BEGIN;

CREATE FUNCTION public.protect_room_owner_membership() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    -- An explicit room deletion cascades after the parent room is gone.
    IF OLD.role = 'owner' AND EXISTS (SELECT 1 FROM public.rooms WHERE id = OLD.room_id) THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Transfer room ownership before removing the Owner';
    END IF;
    RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_room_owner_membership() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER protect_room_owner_membership
BEFORE DELETE ON public.room_members
FOR EACH ROW EXECUTE FUNCTION public.protect_room_owner_membership();

COMMIT;
