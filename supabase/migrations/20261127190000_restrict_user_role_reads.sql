-- Main application database only. Preserve self-read and administrator CRUD.
-- Permissive SELECT policies are ORed: the historical non-null-auth check
-- unintentionally let every signed-in user read every user's roles.
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN
    auth.role() = 'service_role'
    OR _user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.user_roles caller_role
      WHERE caller_role.user_id = auth.uid() AND caller_role.role = 'admin'
    )
  THEN EXISTS (
    SELECT 1 FROM public.user_roles target_role
    WHERE target_role.user_id = _user_id AND target_role.role = _role
  ) ELSE false END
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

DROP POLICY IF EXISTS "Deny anonymous access to user_roles" ON public.user_roles;

CREATE POLICY "Admins can view all roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
