CREATE OR REPLACE FUNCTION public.create_group(p_name text, p_members jsonb)
RETURNS uuid
LANGUAGE sql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  SELECT public.save_group(NULL::uuid, p_name, p_members);
$$;
REVOKE ALL ON FUNCTION public.create_group(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group(text, jsonb) TO authenticated;