CREATE OR REPLACE FUNCTION public.save_new_group_checklist(p_group_id uuid, p_checklist_date date, p_category text, p_name text, p_members jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
  v_active_count integer;
  v_input_count integer;
  v_distinct_members integer;
  v_distinct_numbers integer;
  v_min_number integer;
  v_max_number integer;
  v_checklist_id uuid;
  v_name text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_checklist_date IS NULL OR p_category NOT IN ('classworks', 'homeworks', 'attendance', 'miscellaneous') THEN
    RAISE EXCEPTION 'Date or category is invalid';
  END IF;
  IF p_category = 'attendance' THEN
    v_name := 'Attendance';
  ELSE
    IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Checklist name must contain 1 to 100 characters';
    END IF;
    v_name := btrim(p_name);
  END IF;
  IF jsonb_typeof(p_members) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Member records must be an array';
  END IF;
  SELECT count(*), count(DISTINCT x.group_member_id), count(DISTINCT x.member_number), min(x.member_number), max(x.member_number)
    INTO v_input_count, v_distinct_members, v_distinct_numbers, v_min_number, v_max_number
    FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text);
  IF v_input_count NOT BETWEEN 1 AND 100 OR v_distinct_members <> v_input_count OR v_distinct_numbers <> v_input_count OR v_min_number < 1 OR v_max_number > 100 THEN
    RAISE EXCEPTION 'Checklist members are invalid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text)
    WHERE x.group_member_id IS NULL OR x.member_number IS NULL OR x.member_label IS NULL
      OR char_length(btrim(x.member_label)) > 60 OR x.status NOT IN ('u', 'd', 'n', 'a')
  ) THEN
    RAISE EXCEPTION 'Member labels or statuses are invalid';
  END IF;
  SELECT g.id INTO v_group_id FROM public.groups AS g
    WHERE g.id = p_group_id AND g.user_id = v_user_id FOR UPDATE;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;
  SELECT count(*) INTO v_active_count FROM public.group_members AS m
    WHERE m.group_id = v_group_id AND m.user_id = v_user_id
      AND m.active_from <= p_checklist_date AND (m.active_to IS NULL OR p_checklist_date < m.active_to);
  IF v_active_count <> v_input_count THEN
    RAISE EXCEPTION 'The group roster changed. Reload the current member list.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text)
    LEFT JOIN public.group_members AS m
      ON m.id = x.group_member_id AND m.group_id = v_group_id AND m.user_id = v_user_id
        AND m.member_number = x.member_number AND m.active_from <= p_checklist_date
        AND (m.active_to IS NULL OR p_checklist_date < m.active_to)
    WHERE m.id IS NULL
  ) THEN
    RAISE EXCEPTION 'The group roster changed. Reload the current member list.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.group_members AS m
    WHERE m.group_id = v_group_id AND m.user_id = v_user_id
      AND m.active_from <= p_checklist_date AND (m.active_to IS NULL OR p_checklist_date < m.active_to)
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text)
        WHERE x.group_member_id = m.id
      )
  ) THEN
    RAISE EXCEPTION 'The group roster changed. Reload the current member list.';
  END IF;
  INSERT INTO public.group_checklists (group_id, user_id, checklist_date, category, name)
    VALUES (v_group_id, v_user_id, p_checklist_date, p_category, v_name)
    RETURNING id INTO v_checklist_id;
  INSERT INTO public.group_checklist_members (checklist_id, group_id, user_id, group_member_id, member_number, member_label, status)
    SELECT v_checklist_id, v_group_id, v_user_id, x.group_member_id, x.member_number::smallint, btrim(x.member_label), x.status::char(1)
    FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text);
  RETURN v_checklist_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_new_group_checklist(uuid, date, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_new_group_checklist(uuid, date, text, text, jsonb) TO authenticated;