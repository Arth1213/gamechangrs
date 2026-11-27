-- Main application database only. Preserve self-read and administrator CRUD.
-- Permissive SELECT policies are ORed: the historical non-null-auth check
-- unintentionally let every signed-in user read every user's roles.
DROP POLICY IF EXISTS "Deny anonymous access to user_roles" ON public.user_roles;

CREATE POLICY "Admins can view all roles"
ON public.user_roles
FOR SELECT
TO authenticated
USING (public.has_role((SELECT auth.uid()), 'admin'::public.app_role));
