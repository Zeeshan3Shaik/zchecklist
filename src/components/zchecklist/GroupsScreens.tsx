import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, BookOpen, CalendarDays, Check, ChevronDown, ClipboardCheck, FolderOpen,
  GraduationCap, Layers, MoreVertical, Pencil, Plus, Save, Trash2, UserRound, UserX, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MemberLabelDialog } from "./MemberLabelDialog";
import {
  createGroup, createGroupChecklist, fetchGroup, getGroupChecklist, listGroupCalendarDays,
  listGroupChecklists, listGroupMembers, saveGroupChecklistMembers, setGroupCalendarDay,
  toChecklistSnapshot, toGroupMemberRecord, updateGroup, type Group, type GroupCalendarDay,
  type GroupChecklist, type GroupChecklistMember, type GroupMember,
} from "@/lib/groups-api";
import {
  makeGroupRoster, membersActiveOnDate, nextAvailableMemberNumber,
  type GroupChecklistMemberSnapshot, type GroupMemberDraft,
} from "@/lib/groups";
import { CATEGORIES, validateChecklistName, validateCount, type Category, type StatusCode } from "@/lib/zchecklist";

type View =
  | "list" | "newName" | "newCount" | "newMembers" | "edit" | "options"
  | "newDate" | "newCategory" | "newChecklistName" | "checklist"
  | "loadDate" | "loadList" | "calendar";

interface ChecklistEditorData {
  id: string | null;
  group_id: string;
  checklist_date: string;
  category: Category;
  name: string;
  version: number;
  members: GroupChecklistMemberSnapshot[];
}

const input = "w-full rounded-2xl border border-glass-border bg-card px-4 py-3 text-foreground outline-none focus:ring-4 focus:ring-ring/30";
const btn = "min-h-11 rounded-2xl px-5 py-3 font-semibold";
const categoryIcons: Record<Category, typeof BookOpen> = {
  classworks: BookOpen,
  homeworks: GraduationCap,
  attendance: CalendarDays,
  miscellaneous: Layers,
};

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateFromISO(iso: string): Date {
  const [year = 2026, month = 1, day = 1] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function todayISO(): string {
  return isoDate(new Date());
}

function isSunday(iso: string): boolean {
  return dateFromISO(iso).getDay() === 0;
}

function displayDate(iso: string): string {
  return dateFromISO(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function editorDataFromRows(checklist: { id: string; group_id: string; checklist_date: string; category: string; name: string; version: number; members: GroupChecklistMember[] }): ChecklistEditorData {
  const category = CATEGORIES.find((item) => item.id === checklist.category)?.id ?? "miscellaneous";
  return {
    id: checklist.id,
    group_id: checklist.group_id,
    checklist_date: checklist.checklist_date,
    category,
    name: checklist.name,
    version: checklist.version,
    members: checklist.members.map(toChecklistSnapshot),
  };
}

function stateLabel(status: StatusCode): string {
  if (status === "d") return "Done";
  if (status === "n") return "Not Done";
  if (status === "a") return "Absent";
  return "Unmarked";
}

function stateStyle(status: StatusCode): string {
  if (status === "d") return "bg-done-soft text-done-ink";
  if (status === "n") return "bg-notdone-soft text-notdone-ink";
  if (status === "a") return "bg-ink text-ink-foreground";
  return "bg-amber-soft text-amber-ink";
}

function RosterTiles({
  members,
  onLabel,
  onRemove,
}: {
  members: GroupMemberDraft[];
  onLabel: (number: number) => void;
  onRemove?: (number: number) => void;
}) {
  return (
    <ul aria-label="Group members" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {members.map((member) => (
        <li key={`${member.member_id ?? "new"}-${member.member_number}`}>
          <div className="glass relative flex min-h-32 flex-col items-center justify-center gap-2 rounded-[22px] p-3 text-center">
            <span className="text-3xl font-extrabold text-foreground">{member.member_number}</span>
            <Button
              variant="ghost"
              onClick={() => onLabel(member.member_number)}
              aria-label={`${member.label ? "Edit" : "Add"} label for member ${member.member_number}`}
              className="max-w-full truncate text-sm font-semibold text-primary"
            >
              {member.label || "Add Label"}
            </Button>
            {onRemove && (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove member ${member.member_number}`}
                title={`Remove member ${member.member_number}`}
                onClick={() => onRemove(member.member_number)}
                className="absolute right-2 top-2 h-8 w-8 text-notdone-ink"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

function GroupChecklistEditor({
  checklist,
  onSave,
  onBack,
}: {
  checklist: ChecklistEditorData;
  onSave: (members: GroupChecklistMemberSnapshot[]) => Promise<void>;
  onBack: () => void;
}) {
  const [members, setMembers] = useState(checklist.members);
  const [labelMember, setLabelMember] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = !checklist.id || JSON.stringify(members) !== JSON.stringify(checklist.members);

  useEffect(() => setMembers(checklist.members), [checklist.id, checklist.version, checklist.members]);

  const changeStatus = (memberId: string, status: StatusCode) => {
    setMembers((current) => current.map((member) => member.group_member_id === memberId ? { ...member, status } : member));
  };
  const changeLabel = (memberId: string, label: string | null) => {
    setMembers((current) => current.map((member) => member.group_member_id === memberId ? { ...member, member_label: label ?? "" } : member));
  };
  const save = async () => {
    if (saving || !dirty) return;
    setSaving(true);
    try {
      await onSave(members);
    } finally {
      setSaving(false);
    }
  };
  const back = () => {
    if (dirty && !window.confirm("Leave without saving these checklist changes?")) return;
    onBack();
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold text-foreground">{checklist.name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{displayDate(checklist.checklist_date)} · {checklist.members.length} members</p>
        </div>
        <Button variant="outline" onClick={back}><ArrowLeft className="mr-2 h-4 w-4" />Back</Button>
      </div>
      <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((member) => (
          <li key={member.group_member_id} className="glass flex min-w-0 items-center gap-3 rounded-[22px] p-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-lg font-extrabold text-primary">{member.member_number}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold text-foreground">{member.member_label || "Unlabelled"}</p>
              <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${stateStyle(member.status)}`}>{stateLabel(member.status)}</span>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label={`Actions for member ${member.member_number}`} title={`Actions for member ${member.member_number}`}>
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="glass">
                <DropdownMenuItem onSelect={() => changeStatus(member.group_member_id, "d")}><Check className="text-done-ink" />Done</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => changeStatus(member.group_member_id, "n")}><X className="text-notdone-ink" />Not Done</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => changeStatus(member.group_member_id, "a")}><UserX />Absent</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setLabelMember(member.group_member_id)}><Pencil />Add Label</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex justify-center">
        <Button disabled={saving || !dirty} onClick={() => void save()} className={`${btn} btn-blue min-w-48`}>
          <Save className="mr-2 h-4 w-4" />{saving ? "Saving…" : checklist.id ? "Save Checklist" : "Save Checklist"}
        </Button>
      </div>
      {labelMember && (() => {
        const member = members.find((item) => item.group_member_id === labelMember);
        if (!member) return null;
        return <MemberLabelDialog
          member={member.member_number}
          initial={member.member_label}
          onSave={(value) => changeLabel(labelMember, value)}
          onClose={() => setLabelMember(null)}
        />;
      })()}
    </section>
  );
}

export function GroupsScreens({ onBackHome }: { onBackHome: () => void }) {
  const [view, setView] = useState<View>("list");
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [groupName, setGroupName] = useState("");
  const [memberCount, setMemberCount] = useState("");
  const [roster, setRoster] = useState<GroupMemberDraft[]>([]);
  const [labelNumber, setLabelNumber] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [checklistName, setChecklistName] = useState("");
  const [editor, setEditor] = useState<ChecklistEditorData | null>(null);
  const [dateChecklists, setDateChecklists] = useState<GroupChecklist[]>([]);
  const [calendarRows, setCalendarRows] = useState<GroupCalendarDay[]>([]);
  const [calendarChecklists, setCalendarChecklists] = useState<GroupChecklist[]>([]);
  const [calendarMembers, setCalendarMembers] = useState<GroupMember[]>([]);

  const refreshGroups = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { listGroups } = await import("@/lib/groups-api");
      setGroups(await listGroups());
    } catch {
      setError("Couldn't load your groups. Please retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshGroups(); }, [refreshGroups]);

  const goBack = () => {
    setError("");
    if (view === "list") return onBackHome();
    if (view === "newName" || view === "edit") { setView("list"); return; }
    if (view === "newCount") { setView("newName"); return; }
    if (view === "newMembers") { setView("newCount"); return; }
    if (view === "options" || view === "calendar") { setView("list"); return; }
    if (view === "newDate" || view === "loadDate") { setView("options"); return; }
    if (view === "newCategory") { setView("newDate"); return; }
    if (view === "newChecklistName") { setView("newCategory"); return; }
    if (view === "loadList") { setView("loadDate"); return; }
    if (view === "checklist") { setView("options"); return; }
  };

  const beginCreate = () => {
    setEditingGroup(null);
    setGroupName("");
    setMemberCount("");
    setRoster([]);
    setView("newName");
  };

  const startEdit = async (group: Group) => {
    setBusy(true);
    try {
      const data = await fetchGroup(group.id);
      if (!data.group) throw new Error("Group not found");
      setSelectedGroup(data.group);
      setEditingGroup(data.group);
      setGroupName(data.group.name);
      setRoster(data.members.map((member) => ({ member_id: member.id, member_number: member.member_number, label: member.label })));
      setView("edit");
    } catch {
      toast.error("Couldn't open this group for editing.");
    } finally {
      setBusy(false);
    }
  };

  const saveRoster = async () => {
    const validName = validateChecklistName(groupName);
    if (!validName.ok) { setError("Enter a group name of 1–100 characters."); return; }
    if (roster.length < 1 || roster.length > 100) { setError("A group must have between 1 and 100 members."); return; }
    setBusy(true);
    setError("");
    try {
      const id = editingGroup ? await updateGroup(editingGroup.id, validName.value, roster) : await createGroup(validName.value, roster);
      const data = await fetchGroup(id);
      if (data.group) setSelectedGroup(data.group);
      await refreshGroups();
      setView(editingGroup ? "list" : "options");
      toast.success(editingGroup ? "Group updated." : "Group saved.");
    } catch {
      setError("Couldn't save this group. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const labelDraftMember = (number: number, label: string | null) => {
    setRoster((current) => current.map((member) => member.member_number === number ? { ...member, label: label ?? "" } : member));
  };

  const openNewChecklist = () => {
    setSelectedDate(todayISO());
    setView("newDate");
  };

  const chooseCategory = async (category: Category) => {
    setSelectedCategory(category);
    if (category === "attendance") {
      await prepareChecklist(category, "Attendance");
    } else {
      setChecklistName("");
      setView("newChecklistName");
    }
  };

  const prepareChecklist = async (category: Category, name: string) => {
    if (!selectedGroup) return;
    setBusy(true);
    try {
      const allMembers = await listGroupMembers(selectedGroup.id);
      const active = membersActiveOnDate(allMembers.map(toGroupMemberRecord), selectedDate);
      if (active.length === 0) {
        toast.error("There were no group members active on that date.");
        return;
      }
      setEditor({
        id: null,
        group_id: selectedGroup.id,
        checklist_date: selectedDate,
        category,
        name,
        version: 0,
        members: active.flatMap((member) => member.member_id ? [{
          group_member_id: member.member_id,
          member_number: member.member_number,
          member_label: member.label,
          status: "u" as const,
        }] : []),
      });
      setView("checklist");
    } catch {
      toast.error("Couldn't load this group's members.");
    } finally {
      setBusy(false);
    }
  };

  const saveEditor = async (members: GroupChecklistMemberSnapshot[]) => {
    if (!editor) return;
    try {
      const saved = editor.id
        ? await saveGroupChecklistMembers(editor.id, editor.version, members)
        : await createGroupChecklist(editor.group_id, editor.checklist_date, editor.category, editor.name, members);
      setEditor(editorDataFromRows(saved));
      setView("checklist");
      toast.success("Checklist saved.");
    } catch {
      toast.error("Couldn't save this checklist. Your changes are still on screen; reload the saved record if another device changed it.");
      throw new Error("Checklist save failed");
    }
  };

  const openPrevious = async () => {
    if (!selectedGroup) return;
    setBusy(true);
    try {
      setCalendarChecklists(await listGroupChecklists(selectedGroup.id));
      setSelectedDate(todayISO());
      setView("loadDate");
    } catch {
      toast.error("Couldn't load this group's saved checklists.");
    } finally {
      setBusy(false);
    }
  };

  const chooseLoadDate = () => {
    const rows = calendarChecklists.filter((item) => item.checklist_date === selectedDate);
    setDateChecklists(rows);
    setView("loadList");
  };

  const openPreviousChecklist = async (row: GroupChecklist) => {
    setBusy(true);
    try {
      const data = await getGroupChecklist(row.id);
      if (!data) throw new Error("Checklist not found");
      setEditor(editorDataFromRows(data));
      setView("checklist");
    } catch {
      toast.error("Couldn't open that saved checklist.");
    } finally {
      setBusy(false);
    }
  };

  const openCalendar = async (group: Group) => {
    setSelectedGroup(group);
    setSelectedDate(todayISO());
    setBusy(true);
    try {
      const [days, checklists, members] = await Promise.all([
        listGroupCalendarDays(group.id), listGroupChecklists(group.id), listGroupMembers(group.id),
      ]);
      setCalendarRows(days);
      setCalendarChecklists(checklists);
      setCalendarMembers(members);
      setView("calendar");
    } catch {
      toast.error("Couldn't load this group's calendar.");
    } finally {
      setBusy(false);
    }
  };

  const toggleHoliday = async () => {
    if (!selectedGroup || !selectedDate) return;
    const row = calendarRows.find((item) => item.calendar_date === selectedDate);
    const currentlyHoliday = row ? row.is_holiday : isSunday(selectedDate);
    const isHoliday = !currentlyHoliday;
    const sundayOverride = isSunday(selectedDate) && !isHoliday;
    setBusy(true);
    try {
      await setGroupCalendarDay(selectedGroup.id, selectedDate, isHoliday, sundayOverride);
      setCalendarRows((rows) => {
        const next = rows.filter((item) => item.calendar_date !== selectedDate);
        next.push({
          id: row?.id ?? crypto.randomUUID(),
          group_id: selectedGroup.id,
          user_id: row?.user_id ?? "",
          calendar_date: selectedDate,
          is_holiday: isHoliday,
          sunday_override: sundayOverride,
          updated_at: new Date().toISOString(),
        });
        return next;
      });
      toast.success(isHoliday ? "Date marked as a holiday." : "Date restored as a working day.");
    } catch {
      toast.error("Couldn't update the calendar. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const overrideMap = useMemo(() => new Map(calendarRows.map((row) => [row.calendar_date, row])), [calendarRows]);
  const recordDates = useMemo(() => new Set(calendarChecklists.map((item) => item.checklist_date)), [calendarChecklists]);
  const attendanceDates = useMemo(() => new Set(calendarChecklists.filter((item) => item.category === "attendance").map((item) => item.checklist_date)), [calendarChecklists]);
  const dateModifiers = useMemo(() => ({
    holiday: (date: Date) => {
      const iso = isoDate(date);
      const row = overrideMap.get(iso);
      return row ? row.is_holiday : isSunday(iso);
    },
    recorded: (date: Date) => recordDates.has(isoDate(date)),
    pending: (date: Date) => {
      const iso = isoDate(date);
      const row = overrideMap.get(iso);
      const holiday = row ? row.is_holiday : isSunday(iso);
      return iso <= todayISO() && !holiday && !attendanceDates.has(iso) && membersActiveOnDate(calendarMembers.map(toGroupMemberRecord), iso).length > 0;
    },
  }), [attendanceDates, calendarMembers, overrideMap, recordDates]);

  const selectedCalendarRow = overrideMap.get(selectedDate);
  const selectedIsHoliday = selectedCalendarRow ? selectedCalendarRow.is_holiday : isSunday(selectedDate);
  const activeMembersAtDate = selectedGroup ? membersActiveOnDate(calendarMembers.map(toGroupMemberRecord), selectedDate).length : 0;
  const selectedHasAttendance = attendanceDates.has(selectedDate);

  const titleByView: Record<View, string> = {
    list: "Groups",
    newName: "Enter your group name",
    newCount: "Number of members",
    newMembers: groupName,
    edit: "Edit Group",
    options: selectedGroup?.name ?? "Group",
    newDate: "Select a date",
    newCategory: "Select a category",
    newChecklistName: "Name your checklist",
    checklist: editor?.name ?? "Group Checklist",
    loadDate: "Load Previous Checklist",
    loadList: displayDate(selectedDate),
    calendar: `${selectedGroup?.name ?? "Group"} Calendar`,
  };

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold text-foreground sm:text-4xl">{titleByView[view]}</h1>
        <Button variant="outline" onClick={goBack} disabled={busy}><ArrowLeft className="mr-2 h-4 w-4" />{view === "list" ? "Back Home" : "Back"}</Button>
      </div>

      {view === "list" && (
        <>
          <Button onClick={beginCreate} className={`${btn} btn-blue`}><Plus className="mr-2 h-5 w-5" />Create a Group</Button>
          {error && <p role="alert" className="mt-4 text-sm font-medium text-notdone-ink">{error}</p>}
          {loading ? <p className="mt-8 text-muted-foreground">Loading groups…</p> : groups.length === 0 ? (
            <div className="glass mt-8 rounded-[24px] p-8 text-center">
              <UserRound className="mx-auto h-9 w-9 text-primary" />
              <p className="mt-3 text-lg font-bold text-foreground">No groups yet</p>
              <Button onClick={beginCreate} className={`${btn} btn-blue mt-5`}>Create a Group</Button>
            </div>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {groups.map((group) => (
                <li key={group.id} className="glass anim-rise rounded-[24px] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Button variant="ghost" onClick={() => { setSelectedGroup(group); setView("options"); }} className="h-auto min-w-0 flex-1 justify-start whitespace-normal p-0 text-left">
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><GraduationCap className="h-6 w-6" /></span>
                        <span className="min-w-0"><span className="block break-words text-lg font-bold text-foreground">{group.name}</span><span className="mt-1 block text-sm text-muted-foreground">{group.member_count} {group.member_count === 1 ? "member" : "members"}</span></span>
                      </span>
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={`Options for ${group.name}`} title={`Options for ${group.name}`}><MoreVertical className="h-5 w-5" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="glass">
                        <DropdownMenuItem onSelect={() => void openCalendar(group)}><CalendarDays />Open Group Calendar</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void startEdit(group)}><Pencil />Edit Group</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <Button variant="outline" onClick={() => { setSelectedGroup(group); setView("options"); }} className="mt-5 w-full">Open Group</Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {view === "newName" && (
        <form className="max-w-lg space-y-4" onSubmit={(event) => { event.preventDefault(); const result = validateChecklistName(groupName); if (!result.ok) { setError("Enter a group name of 1–100 characters."); return; } setError(""); setView("newCount"); }}>
          <label className="block font-semibold text-foreground">Group name<input autoFocus aria-label="Group name" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={100} className={`${input} mt-2`} placeholder="Class 10-B" /></label>
          {error && <p role="alert" className="text-sm text-notdone-ink">{error}</p>}
          <Button type="submit" className={`${btn} btn-blue`}>Continue</Button>
        </form>
      )}

      {view === "newCount" && (
        <form className="max-w-lg space-y-4" onSubmit={(event) => { event.preventDefault(); const result = validateCount(memberCount); if (!result.ok) { setError(result.error); return; } setRoster(makeGroupRoster(result.value)); setError(""); setView("newMembers"); }}>
          <label className="block font-semibold text-foreground">Members · Maximum 100<input autoFocus aria-label="Number of members" inputMode="numeric" value={memberCount} onChange={(event) => setMemberCount(event.target.value)} className={`${input} mt-2`} placeholder="1–100" /></label>
          {error && <p role="alert" className="text-sm text-notdone-ink">{error}</p>}
          <Button type="submit" className={`${btn} btn-blue`}>Continue</Button>
        </form>
      )}

      {view === "newMembers" && (
        <>
          <p className="text-sm text-muted-foreground">{roster.length} members</p>
          <RosterTiles members={roster} onLabel={setLabelNumber} />
          {error && <p role="alert" className="mt-4 text-sm text-notdone-ink">{error}</p>}
          <Button disabled={busy} onClick={() => void saveRoster()} className={`${btn} btn-blue mt-6`}><Save className="mr-2 h-4 w-4" />{busy ? "Saving…" : "Save Group"}</Button>
        </>
      )}

      {view === "edit" && (
        <>
          <label className="block max-w-lg font-semibold text-foreground">Group name<input aria-label="Group name" value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={100} className={`${input} mt-2`} /></label>
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold text-foreground">{roster.length} members</h2><Button variant="outline" disabled={roster.length >= 100} onClick={() => { const number = nextAvailableMemberNumber(roster); if (number === null) return; setRoster((current) => [...current, { member_id: null, member_number: number, label: "" }].sort((a, b) => a.member_number - b.member_number)); }}><Plus className="mr-2 h-4 w-4" />Add Member</Button></div>
          <RosterTiles
            members={roster}
            onLabel={setLabelNumber}
            onRemove={(number) => setRoster((current) => current.filter((member) => member.member_number !== number))}
          />
          {error && <p role="alert" className="mt-4 text-sm text-notdone-ink">{error}</p>}
          <Button disabled={busy} onClick={() => void saveRoster()} className={`${btn} btn-blue mt-6`}><Save className="mr-2 h-4 w-4" />{busy ? "Saving…" : "Save Group"}</Button>
        </>
      )}

      {view === "options" && selectedGroup && (
        <div className="grid gap-4 md:grid-cols-2">
          <Button onClick={openNewChecklist} className="glass flex min-h-48 flex-col items-start justify-between rounded-[24px] p-6 text-left">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ClipboardCheck className="h-6 w-6" /></span>
            <span><span className="block text-xl font-bold text-foreground">Create New Checklist</span><span className="mt-1 block text-sm text-muted-foreground">{selectedGroup.member_count} members</span></span>
          </Button>
          <Button onClick={() => void openPrevious()} disabled={busy} className="glass flex min-h-48 flex-col items-start justify-between rounded-[24px] p-6 text-left">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-done-soft text-done-ink"><FolderOpen className="h-6 w-6" /></span>
            <span><span className="block text-xl font-bold text-foreground">Load Previous Checklist</span><span className="mt-1 block text-sm text-muted-foreground">Open a saved record</span></span>
          </Button>
        </div>
      )}

      {(view === "newDate" || view === "loadDate") && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="glass rounded-[24px] p-3 sm:p-5">
            <Calendar
              mode="single"
              selected={dateFromISO(selectedDate)}
              onSelect={(date) => { if (date) setSelectedDate(isoDate(date)); }}
              defaultMonth={dateFromISO(selectedDate)}
              modifiers={view === "loadDate" ? { saved: (date) => calendarChecklists.some((row) => row.checklist_date === isoDate(date)) } : undefined}
              modifiersClassNames={view === "loadDate" ? { saved: "bg-done-soft text-done-ink" } : undefined}
              className="mx-auto"
            />
            <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs font-semibold text-muted-foreground">
              {view === "loadDate" && <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-done" />Saved record</span>}
              {view === "newDate" && <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-primary" />Selected date</span>}
            </div>
          </div>
          <div className="glass h-fit rounded-[24px] p-5">
            <p className="text-sm font-semibold text-muted-foreground">Selected date</p>
            <p className="mt-2 text-lg font-bold text-foreground">{displayDate(selectedDate)}</p>
            <Button className={`${btn} btn-blue mt-5 w-full`} disabled={busy} onClick={() => view === "newDate" ? setView("newCategory") : chooseLoadDate()}>{view === "newDate" ? "Continue" : "Show Checklists"}</Button>
          </div>
        </div>
      )}

      {view === "newCategory" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CATEGORIES.map((category) => {
            const Icon = categoryIcons[category.id];
            return <Button key={category.id} onClick={() => void chooseCategory(category.id)} disabled={busy} className="glass flex min-h-28 items-center justify-start gap-4 rounded-[22px] p-5 text-left text-lg font-bold text-foreground"><span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-6 w-6" /></span>{category.label}</Button>;
          })}
        </div>
      )}

      {view === "newChecklistName" && selectedCategory && (
        <form className="max-w-lg space-y-4" onSubmit={(event) => { event.preventDefault(); const result = validateChecklistName(checklistName); if (!result.ok) { setError(result.error); return; } setError(""); void prepareChecklist(selectedCategory, result.value); }}>
          <label className="block font-semibold text-foreground">Checklist name<input autoFocus aria-label="Checklist name" value={checklistName} onChange={(event) => setChecklistName(event.target.value)} maxLength={100} className={`${input} mt-2`} /></label>
          {error && <p role="alert" className="text-sm text-notdone-ink">{error}</p>}
          <Button type="submit" disabled={busy} className={`${btn} btn-blue`}>{busy ? "Loading members…" : "Continue"}</Button>
        </form>
      )}

      {view === "loadList" && (
        <div className="space-y-3">
          {dateChecklists.length === 0 ? <p className="glass rounded-[22px] p-6 text-muted-foreground">No saved checklists for this date.</p> : dateChecklists.map((row) => (
            <Button key={row.id} variant="ghost" disabled={busy} onClick={() => void openPreviousChecklist(row)} className="glass flex h-auto w-full items-center justify-between gap-3 rounded-[22px] p-5 text-left">
              <span><span className="block text-lg font-bold text-foreground">{row.name}</span><span className="mt-1 block text-sm text-muted-foreground">{CATEGORIES.find((category) => category.id === row.category)?.label ?? row.category}</span></span>
              <ChevronDown className="h-5 w-5 -rotate-90 text-muted-foreground" />
            </Button>
          ))}
        </div>
      )}

      {view === "calendar" && selectedGroup && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="glass rounded-[24px] p-3 sm:p-5">
            <Calendar
              mode="single"
              selected={dateFromISO(selectedDate)}
              onSelect={(date) => { if (date) setSelectedDate(isoDate(date)); }}
              defaultMonth={dateFromISO(selectedDate)}
              modifiers={dateModifiers}
              modifiersClassNames={{ holiday: "bg-primary/15 text-primary", recorded: "bg-done-soft text-done-ink", pending: "bg-amber-soft text-amber-ink" }}
              className="mx-auto"
            />
            <div className="mt-3 flex flex-wrap justify-center gap-4 text-xs font-semibold text-muted-foreground">
              <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-primary/40" />Holiday</span>
              <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-background ring-1 ring-border" />Working day</span>
              <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-amber" />Pending</span>
              <span className="flex items-center gap-2"><i className="size-3 rounded-full bg-done" />Recorded</span>
            </div>
          </div>
          <div className="glass h-fit rounded-[24px] p-5">
            <p className="text-sm font-semibold text-muted-foreground">Selected date</p>
            <p className="mt-2 text-lg font-bold text-foreground">{displayDate(selectedDate)}</p>
            <p className="mt-3 text-sm text-muted-foreground">
              {selectedIsHoliday ? "Holiday" : selectedHasAttendance ? "Attendance recorded" : selectedDate <= todayISO() && activeMembersAtDate > 0 ? "Pending attendance" : "Working day"}
              {selectedHasAttendance && selectedIsHoliday ? " · saved attendance is preserved" : ""}
            </p>
            <Button disabled={busy} onClick={() => void toggleHoliday()} className={`${btn} ${selectedIsHoliday ? "btn-blue" : "btn-ink"} mt-5 w-full`}>
              {selectedIsHoliday ? "Unmark as Holiday" : "Mark as Holiday"}
            </Button>
          </div>
        </div>
      )}

      {view === "checklist" && editor && <GroupChecklistEditor key={editor.id ?? `new-${editor.group_id}-${editor.checklist_date}-${editor.category}`} checklist={editor} onSave={saveEditor} onBack={goBack} />}

      {labelNumber !== null && (
        <MemberLabelDialog
          key={labelNumber}
          member={labelNumber}
          initial={roster.find((member) => member.member_number === labelNumber)?.label ?? ""}
          onSave={(value) => labelDraftMember(labelNumber, value)}
          onClose={() => setLabelNumber(null)}
        />
      )}
    </section>
  );
}
