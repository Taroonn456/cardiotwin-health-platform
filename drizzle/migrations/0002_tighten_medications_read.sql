DROP POLICY IF EXISTS "read meds" ON public.medications;
REVOKE ALL ON public.medications FROM anon;
GRANT SELECT ON public.medications TO authenticated;
CREATE POLICY "signed-in users read meds" ON public.medications FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);