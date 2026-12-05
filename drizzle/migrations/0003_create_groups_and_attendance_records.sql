CREATE TABLE public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  member_count smallint NOT NULL CHECK (member_count BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT groups_id_user_id_unique UNIQUE (id, user_id)
);
GRANT SELECT, INSERT, UPDATE ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY groups_owner_select ON public.groups FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY groups_owner_insert ON public.groups FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY groups_owner_update ON public.groups FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.group_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  member_number smallint NOT NULL CHECK (member_number BETWEEN 1 AND 100),
  label text NOT NULL DEFAULT '' CHECK (char_length(label) <= 60),
  active_from date NOT NULL DEFAULT current_date,
  active_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_members_id_group_user_unique UNIQUE (id, group_id, user_id),
  CONSTRAINT group_members_group_owner_fkey FOREIGN KEY (group_id, user_id) REFERENCES public.groups(id, user_id) ON DELETE CASCADE,
  CONSTRAINT group_members_effective_dates_check CHECK (active_to IS NULL OR active_to >= active_from)
);
GRANT SELECT, INSERT, UPDATE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_members_owner_select ON public.group_members FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY group_members_owner_insert ON public.group_members FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY group_members_owner_update ON public.group_members FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.group_calendar_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  calendar_date date NOT NULL,
  is_holiday boolean NOT NULL DEFAULT true,
  sunday_override boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_calendar_days_group_date_unique UNIQUE (group_id, calendar_date),
  CONSTRAINT group_calendar_days_group_owner_fkey FOREIGN KEY (group_id, user_id) REFERENCES public.groups(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE ON public.group_calendar_days TO authenticated;
GRANT ALL ON public.group_calendar_days TO service_role;
ALTER TABLE public.group_calendar_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_calendar_days_owner_select ON public.group_calendar_days FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY group_calendar_days_owner_insert ON public.group_calendar_days FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY group_calendar_days_owner_update ON public.group_calendar_days FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.group_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  checklist_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('classworks', 'homeworks', 'attendance', 'miscellaneous')),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_checklists_id_group_user_unique UNIQUE (id, group_id, user_id),
  CONSTRAINT group_checklists_group_owner_fkey FOREIGN KEY (group_id, user_id) REFERENCES public.groups(id, user_id) ON DELETE CASCADE
);
GRANT SELECT, INSERT, UPDATE ON public.group_checklists TO authenticated;
GRANT ALL ON public.group_checklists TO service_role;
ALTER TABLE public.group_checklists ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_checklists_owner_select ON public.group_checklists FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY group_checklists_owner_insert ON public.group_checklists FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY group_checklists_owner_update ON public.group_checklists FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE TABLE public.group_checklist_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checklist_id uuid NOT NULL,
  group_id uuid NOT NULL,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  group_member_id uuid NOT NULL,
  member_number smallint NOT NULL CHECK (member_number BETWEEN 1 AND 100),
  member_label text NOT NULL DEFAULT '' CHECK (char_length(member_label) <= 60),
  status char(1) NOT NULL DEFAULT 'u' CHECK (status IN ('u', 'd', 'n', 'a')),
  CONSTRAINT group_checklist_members_checklist_number_unique UNIQUE (checklist_id, member_number),
  CONSTRAINT group_checklist_members_checklist_person_unique UNIQUE (checklist_id, group_member_id),
  CONSTRAINT group_checklist_members_checklist_fkey FOREIGN KEY (checklist_id, group_id, user_id) REFERENCES public.group_checklists(id, group_id, user_id) ON DELETE CASCADE,
  CONSTRAINT group_checklist_members_group_person_fkey FOREIGN KEY (group_member_id, group_id, user_id) REFERENCES public.group_members(id, group_id, user_id) ON DELETE RESTRICT
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.group_checklist_members TO authenticated;
GRANT ALL ON public.group_checklist_members TO service_role;
ALTER TABLE public.group_checklist_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY group_checklist_members_owner_select ON public.group_checklist_members FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY group_checklist_members_owner_insert ON public.group_checklist_members FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY group_checklist_members_owner_update ON public.group_checklist_members FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY group_checklist_members_owner_delete ON public.group_checklist_members FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE UNIQUE INDEX group_members_active_number_idx ON public.group_members (group_id, user_id, member_number) WHERE active_to IS NULL;
CREATE INDEX group_members_owner_group_effective_idx ON public.group_members (user_id, group_id, active_from, active_to);
CREATE INDEX group_calendar_days_owner_group_date_idx ON public.group_calendar_days (user_id, group_id, calendar_date);
CREATE INDEX group_checklists_owner_group_date_idx ON public.group_checklists (user_id, group_id, checklist_date DESC);
CREATE INDEX group_checklists_owner_group_category_date_idx ON public.group_checklists (user_id, group_id, category, checklist_date DESC);
CREATE UNIQUE INDEX group_checklists_one_attendance_per_group_day_idx ON public.group_checklists (group_id, checklist_date) WHERE category = 'attendance';
CREATE INDEX group_checklist_members_owner_checklist_number_idx ON public.group_checklist_members (user_id, checklist_id, member_number);
CREATE INDEX group_checklist_members_person_idx ON public.group_checklist_members (group_member_id, group_id, user_id);

CREATE OR REPLACE FUNCTION public.save_group(p_group_id uuid, p_name text, p_members jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
  v_member_count integer;
  v_distinct_numbers integer;
  v_min_number integer;
  v_max_number integer;
  v_member record;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_name IS NULL OR char_length(btrim(p_name)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Group name must contain 1 to 100 characters';
  END IF;
  IF jsonb_typeof(p_members) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Members must be an array';
  END IF;
  SELECT count(*), count(DISTINCT x.member_number), min(x.member_number), max(x.member_number)
    INTO v_member_count, v_distinct_numbers, v_min_number, v_max_number
    FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text);
  IF v_member_count NOT BETWEEN 1 AND 100 OR v_distinct_numbers <> v_member_count OR v_min_number < 1 OR v_max_number > 100 THEN
    RAISE EXCEPTION 'A group must have 1 to 100 uniquely numbered members';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text) WHERE x.member_number IS NULL OR x.label IS NULL OR char_length(btrim(x.label)) > 60) THEN
    RAISE EXCEPTION 'Member numbers and labels are invalid';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text) WHERE x.member_id IS NOT NULL GROUP BY x.member_id HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'A member cannot appear more than once';
  END IF;
  IF p_group_id IS NULL AND EXISTS (SELECT 1 FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text) WHERE x.member_id IS NOT NULL) THEN
    RAISE EXCEPTION 'New groups cannot reuse member records';
  END IF;

  IF p_group_id IS NULL THEN
    INSERT INTO public.groups (user_id, name, member_count)
      VALUES (v_user_id, btrim(p_name), v_member_count)
      RETURNING id INTO v_group_id;
  ELSE
    SELECT g.id INTO v_group_id
      FROM public.groups AS g
      WHERE g.id = p_group_id AND g.user_id = v_user_id
      FOR UPDATE;
    IF v_group_id IS NULL THEN
      RAISE EXCEPTION 'Group not found';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text)
      LEFT JOIN public.group_members AS m
        ON m.id = x.member_id AND m.group_id = v_group_id AND m.user_id = v_user_id AND m.active_to IS NULL
      WHERE x.member_id IS NOT NULL AND m.id IS NULL
    ) THEN
      RAISE EXCEPTION 'A selected member is not active in this group';
    END IF;
    UPDATE public.groups SET name = btrim(p_name), member_count = v_member_count, updated_at = now()
      WHERE id = v_group_id AND user_id = v_user_id;
    UPDATE public.group_members AS m SET active_to = current_date, updated_at = now()
      WHERE m.group_id = v_group_id AND m.user_id = v_user_id AND m.active_to IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text)
          WHERE x.member_id = m.id
        );
    UPDATE public.group_members AS m SET active_to = current_date + 1
      WHERE m.group_id = v_group_id AND m.user_id = v_user_id AND m.active_to IS NULL;
    FOR v_member IN
      SELECT x.member_id, x.member_number, x.label
      FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text)
      WHERE x.member_id IS NOT NULL
    LOOP
      UPDATE public.group_members SET member_number = v_member.member_number::smallint, label = btrim(v_member.label), active_to = NULL, updated_at = now()
        WHERE id = v_member.member_id AND group_id = v_group_id AND user_id = v_user_id AND active_to = current_date + 1;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'A selected member could not be updated';
      END IF;
    END LOOP;
  END IF;

  FOR v_member IN
    SELECT x.member_number, x.label
    FROM jsonb_to_recordset(p_members) AS x(member_id uuid, member_number integer, label text)
    WHERE x.member_id IS NULL
  LOOP
    INSERT INTO public.group_members (group_id, user_id, member_number, label, active_from)
      VALUES (v_group_id, v_user_id, v_member.member_number::smallint, btrim(v_member.label), current_date);
  END LOOP;
  RETURN v_group_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_group(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_group(uuid, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_group_checklist(p_group_id uuid, p_checklist_date date, p_category text, p_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
  v_member_count integer;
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
  SELECT g.id INTO v_group_id FROM public.groups AS g
    WHERE g.id = p_group_id AND g.user_id = v_user_id FOR UPDATE;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Group not found';
  END IF;
  SELECT count(*) INTO v_member_count FROM public.group_members AS m
    WHERE m.group_id = v_group_id AND m.user_id = v_user_id
      AND m.active_from <= p_checklist_date AND (m.active_to IS NULL OR p_checklist_date < m.active_to);
  IF v_member_count = 0 THEN
    RAISE EXCEPTION 'No group members were active on that date';
  END IF;
  INSERT INTO public.group_checklists (group_id, user_id, checklist_date, category, name)
    VALUES (v_group_id, v_user_id, p_checklist_date, p_category, v_name)
    RETURNING id INTO v_checklist_id;
  INSERT INTO public.group_checklist_members (checklist_id, group_id, user_id, group_member_id, member_number, member_label, status)
    SELECT v_checklist_id, v_group_id, v_user_id, m.id, m.member_number, m.label, 'u'
    FROM public.group_members AS m
    WHERE m.group_id = v_group_id AND m.user_id = v_user_id
      AND m.active_from <= p_checklist_date AND (m.active_to IS NULL OR p_checklist_date < m.active_to)
    ORDER BY m.member_number;
  RETURN v_checklist_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_group_checklist(uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_group_checklist(uuid, date, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_group_checklist_members(p_checklist_id uuid, p_version integer, p_members jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group_id uuid;
  v_current_version integer;
  v_new_version integer;
  v_existing_count integer;
  v_input_count integer;
  v_distinct_members integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF jsonb_typeof(p_members) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Member records must be an array';
  END IF;
  SELECT c.group_id, c.version INTO v_group_id, v_current_version
    FROM public.group_checklists AS c
    WHERE c.id = p_checklist_id AND c.user_id = v_user_id
    FOR UPDATE;
  IF v_group_id IS NULL THEN
    RAISE EXCEPTION 'Checklist not found';
  END IF;
  IF v_current_version <> p_version THEN
    RAISE EXCEPTION 'Checklist changed on another device' USING ERRCODE = '40001';
  END IF;
  SELECT count(*), count(DISTINCT x.group_member_id)
    INTO v_input_count, v_distinct_members
    FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text);
  SELECT count(*) INTO v_existing_count FROM public.group_checklist_members AS m
    WHERE m.checklist_id = p_checklist_id AND m.user_id = v_user_id;
  IF v_input_count NOT BETWEEN 1 AND 100 OR v_input_count <> v_existing_count OR v_distinct_members <> v_input_count THEN
    RAISE EXCEPTION 'Checklist members are invalid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text)
    WHERE x.group_member_id IS NULL OR x.member_number NOT BETWEEN 1 AND 100 OR x.member_label IS NULL
      OR char_length(btrim(x.member_label)) > 60 OR x.status NOT IN ('u', 'd', 'n', 'a')
  ) THEN
    RAISE EXCEPTION 'Member labels or statuses are invalid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text)
    LEFT JOIN public.group_checklist_members AS m
      ON m.checklist_id = p_checklist_id AND m.group_member_id = x.group_member_id AND m.member_number = x.member_number AND m.user_id = v_user_id
    WHERE m.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Historical checklist membership cannot be changed';
  END IF;
  UPDATE public.group_checklists SET version = version + 1, updated_at = now()
    WHERE id = p_checklist_id AND user_id = v_user_id AND version = p_version
    RETURNING version INTO v_new_version;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Checklist changed on another device' USING ERRCODE = '40001';
  END IF;
  DELETE FROM public.group_checklist_members WHERE checklist_id = p_checklist_id AND user_id = v_user_id;
  INSERT INTO public.group_checklist_members (checklist_id, group_id, user_id, group_member_id, member_number, member_label, status)
    SELECT p_checklist_id, v_group_id, v_user_id, x.group_member_id, x.member_number::smallint, btrim(x.member_label), x.status::char(1)
    FROM jsonb_to_recordset(p_members) AS x(group_member_id uuid, member_number integer, member_label text, status text);
  RETURN v_new_version;
END;
$$;
REVOKE ALL ON FUNCTION public.save_group_checklist_members(uuid, integer, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_group_checklist_members(uuid, integer, jsonb) TO authenticated;