CREATE INDEX group_calendar_days_group_owner_idx ON public.group_calendar_days (group_id, user_id);
CREATE INDEX group_checklist_members_checklist_owner_idx ON public.group_checklist_members (checklist_id, group_id, user_id);
CREATE INDEX group_checklists_group_owner_idx ON public.group_checklists (group_id, user_id);