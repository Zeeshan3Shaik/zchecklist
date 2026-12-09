import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type {
  GroupAttendanceRecord,
  GroupCalendarOverride,
  GroupMemberDraft,
  GroupMemberRecord,
  GroupChecklistMemberSnapshot,
} from "./groups";
import type { StatusCode } from "./zchecklist";

export type Group = Tables<"groups">;
export type GroupMember = Tables<"group_members">;
export type GroupCalendarDay = Tables<"group_calendar_days">;
export type GroupChecklist = Tables<"group_checklists">;
export type GroupChecklistMember = Tables<"group_checklist_members">;

export interface GroupChecklistWithMembers extends GroupChecklist {
  members: GroupChecklistMember[];
}

const PAGE_SIZE = 500;

function safeStatus(value: string): StatusCode {
  return value === "d" || value === "n" || value === "a" || value === "u" ? value : "u";
}

function asMemberRecord(member: GroupMember): GroupMemberRecord {
  return {
    id: member.id,
    member_number: member.member_number,
    label: member.label,
    active_from: member.active_from,
    active_to: member.active_to,
  };
}

export async function listGroups(): Promise<Group[]> {
  const rows: Group[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from("groups").select("*").order("name").range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function listGroupMembers(groupId: string, activeOnly = false): Promise<GroupMember[]> {
  const rows: GroupMember[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from("group_members").select("*").eq("group_id", groupId).order("member_number").range(from, from + PAGE_SIZE - 1);
    if (activeOnly) query = query.is("active_to", null);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function fetchGroup(groupId: string): Promise<{ group: Group | null; members: GroupMember[] }> {
  const { data, error } = await supabase.from("groups").select("*").eq("id", groupId).maybeSingle();
  if (error) throw error;
  if (!data) return { group: null, members: [] };
  return { group: data, members: await listGroupMembers(groupId, true) };
}

function memberPayload(members: GroupMemberDraft[]) {
  return members.map((member) => ({
    member_id: member.member_id,
    member_number: member.member_number,
    label: member.label,
  }));
}

export async function createGroup(name: string, members: GroupMemberDraft[]): Promise<string> {
  const { data, error } = await supabase.rpc("create_group", { p_name: name, p_members: memberPayload(members) });
  if (error) throw error;
  return data;
}

export async function updateGroup(groupId: string, name: string, members: GroupMemberDraft[]): Promise<string> {
  const { data, error } = await supabase.rpc("save_group", { p_group_id: groupId, p_name: name, p_members: memberPayload(members) });
  if (error) throw error;
  return data;
}

export async function listGroupCalendarDays(groupId: string): Promise<GroupCalendarDay[]> {
  const rows: GroupCalendarDay[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from("group_calendar_days").select("*").eq("group_id", groupId).order("calendar_date").range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function setGroupCalendarDay(groupId: string, date: string, isHoliday: boolean, sundayOverride: boolean): Promise<void> {
  const { error } = await supabase.from("group_calendar_days").upsert({
    group_id: groupId,
    calendar_date: date,
    is_holiday: isHoliday,
    sunday_override: sundayOverride,
    updated_at: new Date().toISOString(),
  }, { onConflict: "group_id,calendar_date" });
  if (error) throw error;
}

export async function listGroupChecklists(groupId: string, options: { date?: string; category?: string } = {}): Promise<GroupChecklist[]> {
  const rows: GroupChecklist[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    let query = supabase.from("group_checklists").select("*").eq("group_id", groupId)
      .order("checklist_date", { ascending: false }).order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (options.date) query = query.eq("checklist_date", options.date);
    if (options.category) query = query.eq("category", options.category);
    const { data, error } = await query;
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

export async function getGroupChecklist(checklistId: string): Promise<GroupChecklistWithMembers | null> {
  const { data: checklist, error: checklistError } = await supabase.from("group_checklists").select("*").eq("id", checklistId).maybeSingle();
  if (checklistError) throw checklistError;
  if (!checklist) return null;
  const rows: GroupChecklistMember[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase.from("group_checklist_members").select("*")
      .eq("checklist_id", checklistId).order("member_number").range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return { ...checklist, members: rows };
  }
}

export async function createGroupChecklist(
  groupId: string,
  date: string,
  category: string,
  name: string,
  members: GroupChecklistMemberSnapshot[],
): Promise<GroupChecklistWithMembers> {
  const { data: checklistId, error } = await supabase.rpc("save_new_group_checklist", {
    p_group_id: groupId,
    p_checklist_date: date,
    p_category: category,
    p_name: name,
    p_members: members.map((member) => ({
      group_member_id: member.group_member_id,
      member_number: member.member_number,
      member_label: member.member_label,
      status: member.status,
    })),
  });
  if (error) throw error;
  const checklist = await getGroupChecklist(checklistId);
  if (!checklist) throw new Error("The new checklist could not be loaded.");
  return checklist;
}

export async function saveGroupChecklistMembers(
  checklistId: string,
  version: number,
  members: GroupChecklistMemberSnapshot[],
): Promise<GroupChecklistWithMembers> {
  const { error } = await supabase.rpc("save_group_checklist_members", {
    p_checklist_id: checklistId,
    p_version: version,
    p_members: members.map((member) => ({
      group_member_id: member.group_member_id,
      member_number: member.member_number,
      member_label: member.member_label,
      status: member.status,
    })),
  });
  if (error) throw error;
  const updated = await getGroupChecklist(checklistId);
  if (!updated) throw new Error("The saved checklist could not be reloaded.");
  return updated;
}

export async function loadGroupAttendanceData(groupId: string): Promise<{
  members: GroupMemberRecord[];
  records: GroupAttendanceRecord[];
  calendar: GroupCalendarOverride[];
}> {
  const [memberRows, checklistRows, calendarRows] = await Promise.all([
    listGroupMembers(groupId),
    listGroupChecklists(groupId, { category: "attendance" }),
    listGroupCalendarDays(groupId),
  ]);
  if (checklistRows.length === 0) {
    return { members: memberRows.map(asMemberRecord), records: [], calendar: calendarRows };
  }

  const byChecklist = new Map<string, GroupChecklistMember[]>();
  const ids = checklistRows.map((checklist) => checklist.id);
  for (let start = 0; start < ids.length; start += 100) {
    const chunk = ids.slice(start, start + 100);
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase.from("group_checklist_members").select("*")
        .in("checklist_id", chunk).order("member_number").range(from, from + PAGE_SIZE - 1);
      if (error) throw error;
      for (const row of data ?? []) {
        const current = byChecklist.get(row.checklist_id) ?? [];
        current.push(row);
        byChecklist.set(row.checklist_id, current);
      }
      if (!data || data.length < PAGE_SIZE) break;
    }
  }
  return {
    members: memberRows.map(asMemberRecord),
    records: checklistRows.map((checklist) => ({
      checklist_date: checklist.checklist_date,
      members: (byChecklist.get(checklist.id) ?? []).map(toChecklistSnapshot),
    })),
    calendar: calendarRows,
  };
}

export function toGroupMemberRecord(member: GroupMember): GroupMemberRecord {
  return asMemberRecord(member);
}

export function toChecklistSnapshot(member: GroupChecklistMember): GroupChecklistMemberSnapshot {
  return {
    group_member_id: member.group_member_id,
    member_number: member.member_number,
    member_label: member.member_label,
    status: safeStatus(member.status),
  };
}
