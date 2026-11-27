-- The historical policy was named service-role-only but applied to PUBLIC.
-- Contact submissions are accepted through an Edge Function using service_role.
-- Browser roles must not read or write private messages directly.
DROP POLICY IF EXISTS "Service role can manage contact submissions"
ON public.contact_submissions;

REVOKE ALL ON public.contact_submissions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.contact_submissions TO service_role;

CREATE POLICY "Service role can manage contact submissions"
ON public.contact_submissions
FOR ALL
TO service_role
USING (true)
WITH CHECK (true);
