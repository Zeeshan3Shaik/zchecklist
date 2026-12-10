import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Activity, ArrowLeft, BarChart3, BookOpen, CalendarDays, Check, ChevronDown, GraduationCap, Layers, UserX, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getGroupChecklist, listGroupChecklists, listGroups, loadGroupAttendanceData,
  toChecklistSnapshot, type Group, type GroupChecklist, type GroupChecklistWithMembers,
} from "@/lib/groups-api";
import {
  computeGroupAttendance, computeGroupCompletion, resolveAttendanceRange,
  type AttendanceFilter, type StudentAttendance,
} from "@/lib/groups";
import { categoryLabel, formatDDMMYY, monthLabel, type Category } from "@/lib/zchecklist";

const btn = "min-h-11 rounded-2xl px-5 py-3 font-semibold";
const input = "w-full rounded-2xl border border-glass-border bg-card px-4 py-3 text-foreground outline-none focus:ring-4 focus:ring-ring/30";

const categoryOptions: { id: Category; label: string; icon: typeof CalendarDays }[] = [
  { id: "attendance", label: "Attendance", icon: CalendarDays },
  { id: "classworks", label: "Classworks", icon: BookOpen },
  { id: "homeworks", label: "Homeworks", icon: GraduationCap },
  { id: "miscellaneous", label: "Miscellaneous", icon: Layers },
];

function dateISO(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function percent(value: number | null): string {
  return value === null ? "N/A" : `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function AttendanceStudentCard({ student }: { student: StudentAttendance }) {
  const [open, setOpen] = useState(false);
  return (
    <article className="glass overflow-hidden rounded-[22px]">
      <Button
        variant="ghost"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-auto w-full items-center gap-4 p-4 text-left sm:p-5"
      >
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-lg font-extrabold text-primary">{student.memberNumber}</span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-bold text-foreground">{student.label}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{student.recordedWorkingDays} recorded working days</span>
        </span>
        <span className="shrink-0 text-lg font-extrabold text-foreground">{percent(student.attendance)}</span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </Button>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`${student.label} attendance`} aria-valuenow={student.attendance === null ? 0 : Math.round(student.attendance)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full btn-blue transition-all" style={{ width: `${student.attendance ?? 0}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-semibold sm:grid-cols-4">
          <span className="rounded-xl bg-done-soft px-3 py-2 text-done-ink">Present · {student.present}</span>
          <span className="rounded-xl bg-ink px-3 py-2 text-ink-foreground">Absent · {student.absent}</span>
          <span className="rounded-xl bg-notdone-soft px-3 py-2 text-notdone-ink">Not Done · {student.notDone}</span>
          <span className="rounded-xl bg-amber-soft px-3 py-2 text-amber-ink">Pending · {student.pending}</span>
        </div>
      </div>
      {open && (
        <div className="border-t border-border/70 bg-background/30 p-4 sm:p-5">
          <h3 className="font-bold text-foreground">Monthly breakdown</h3>
          {student.monthly.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No attendance history in this period.</p> : (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {student.monthly.map((month) => (
                <li key={month.month} className="rounded-xl bg-secondary/60 p-3">
                  <div className="flex items-center justify-between gap-2"><span className="font-bold text-foreground">{monthLabel(month.month)}</span><span className="font-bold text-primary">{percent(month.attendance)}</span></div>
                  <p className="mt-1 text-xs text-muted-foreground">Present {month.present} · Absent {month.absent} · Not Done {month.notDone} · Pending {month.pending}</p>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-5 font-bold text-foreground">Individual attendance history</h3>
          <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
            {[...student.days].reverse().map((day) => {
              const label = day.state === "notDone" ? "Not Done" : day.state === "present" ? "Present" : day.state === "absent" ? "Absent" : day.state === "holiday" ? "Holiday" : "Pending";
              const tone = day.state === "present" ? "bg-done-soft text-done-ink" : day.state === "absent" ? "bg-ink text-ink-foreground" : day.state === "notDone" ? "bg-notdone-soft text-notdone-ink" : day.state === "holiday" ? "bg-primary/10 text-primary" : "bg-amber-soft text-amber-ink";
              return <li key={day.date} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card/70 px-3 py-2 text-sm"><span className="text-foreground">{formatDDMMYY(day.date)} · {day.memberNumber}{day.memberLabel ? ` · ${day.memberLabel}` : ""}</span><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${tone}`}>{label}</span></li>;
            })}
          </ul>
        </div>
      )}
    </article>
  );
}

function AttendanceAnalytics({ group, onBack }: { group: Group; onBack: () => void }) {
  const today = dateISO(new Date());
  const defaultStart = resolveAttendanceRange("lastMonth", today)?.start ?? today;
  const [filter, setFilter] = useState<AttendanceFilter>("lastMonth");
  const [customStart, setCustomStart] = useState(defaultStart);
  const [customEnd, setCustomEnd] = useState(today);
  const [data, setData] = useState<Awaited<ReturnType<typeof loadGroupAttendanceData>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    loadGroupAttendanceData(group.id).then((value) => { if (active) setData(value); }).catch(() => {
      if (active) { setError(true); toast.error("Couldn't load saved attendance for this group."); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [group.id]);

  const range = resolveAttendanceRange(filter, today, customStart, customEnd);
  const summary = useMemo(() => data
    ? computeGroupAttendance(data.members, data.records, data.calendar, filter, today, customStart, customEnd)
    : null, [customEnd, customStart, data, filter, today]);
  const filters: { id: AttendanceFilter; label: string }[] = [
    { id: "lastMonth", label: "Last 1 Month" },
    { id: "lastThreeMonths", label: "Last 3 Months" },
    { id: "allTime", label: "All Time" },
    { id: "custom", label: "Custom Date Range" },
  ];

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-sm font-bold text-primary">{group.name}</p><h1 className="mt-1 text-3xl font-extrabold text-foreground">Attendance Analytics</h1></div>
        <Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Categories</Button>
      </div>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Attendance time range">
        {filters.map((item) => <Button key={item.id} variant={filter === item.id ? "default" : "outline"} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)} className={filter === item.id ? "btn-blue" : ""}>{item.label}</Button>)}
      </div>
      {filter === "custom" && (
        <div className="mt-4 grid max-w-2xl gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold text-foreground">Start date<input aria-label="Start date" type="date" value={customStart} max={today} onChange={(event) => setCustomStart(event.target.value)} className={`${input} mt-2`} /></label>
          <label className="text-sm font-semibold text-foreground">End date<input aria-label="End date" type="date" value={customEnd} min={customStart} max={today} onChange={(event) => setCustomEnd(event.target.value)} className={`${input} mt-2`} /></label>
        </div>
      )}
      {filter === "custom" && !range && <p role="alert" className="mt-3 text-sm text-notdone-ink">Choose a valid date range.</p>}
      {range && <p className="mt-3 text-sm text-muted-foreground">{range.start ? `${formatDDMMYY(range.start)} – ` : "From group start – "}{formatDDMMYY(range.end)}</p>}
      {loading ? <p className="mt-8 text-muted-foreground">Loading attendance…</p> : error || !summary ? (
        <p className="glass mt-8 rounded-[22px] p-6 text-muted-foreground">Attendance is unavailable right now.</p>
      ) : (
        <>
          <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
            <div className="glass rounded-[24px] p-5 sm:p-7">
              <p className="text-sm font-bold uppercase text-primary">Average Group Attendance</p>
              <p className="mt-2 text-5xl font-extrabold text-foreground">{percent(summary.averageAttendance)}</p>
              <p className="mt-2 text-sm text-muted-foreground">{summary.studentsIncluded} students included · {summary.studentsWithoutRecords} without recorded days</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { label: "Working days", value: summary.workingDays, icon: <CalendarDays className="h-4 w-4" /> },
                { label: "Present", value: summary.present, icon: <Check className="h-4 w-4" /> },
                { label: "Absent", value: summary.absent, icon: <UserX className="h-4 w-4" /> },
                { label: "Not Done", value: summary.notDone, icon: <X className="h-4 w-4" /> },
                { label: "Pending", value: summary.pending, icon: <Activity className="h-4 w-4" /> },
                { label: "Recorded days", value: summary.recordedWorkingDays, icon: <BarChart3 className="h-4 w-4" /> },
              ].map((item) => <div key={item.label} className="glass rounded-[20px] p-4"><div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">{item.label}{item.icon}</div><p className="mt-2 text-3xl font-extrabold text-foreground">{item.value}</p></div>)}
            </div>
          </div>
          <div className="mt-8 flex items-center justify-between gap-3"><h2 className="text-2xl font-extrabold text-foreground">Individual Students</h2><span className="text-sm text-muted-foreground">Member number order</span></div>
          {summary.students.length === 0 ? <p className="glass mt-4 rounded-[22px] p-6 text-muted-foreground">No members were active in this date range.</p> : <div className="mt-4 space-y-3">{summary.students.map((student) => <AttendanceStudentCard key={student.id} student={student} />)}</div>}
        </>
      )}
    </section>
  );
}

function ActivityAnalytics({ group, category, onBack }: { group: Group; category: Category; onBack: () => void }) {
  const [checklists, setChecklists] = useState<GroupChecklist[]>([]);
  const [selected, setSelected] = useState<GroupChecklistWithMembers | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    listGroupChecklists(group.id, { category }).then((rows) => { if (active) setChecklists(rows); }).catch(() => {
      if (active) { setError(true); toast.error("Couldn't load saved activity records."); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [category, group.id]);

  const openChecklist = async (item: GroupChecklist) => {
    try {
      const row = await getGroupChecklist(item.id);
      if (!row) throw new Error("Record missing");
      setSelected(row);
    } catch {
      toast.error("Couldn't open that saved checklist.");
    }
  };

  if (selected) {
    const members = selected.members.map(toChecklistSnapshot);
    const summary = computeGroupCompletion(members.map((member) => member.status));
    return (
      <section className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-bold text-primary">{group.name} · {categoryLabel(category)}</p><h1 className="mt-1 break-words text-3xl font-extrabold text-foreground">{selected.name}</h1><p className="mt-2 text-sm text-muted-foreground">{formatDDMMYY(selected.checklist_date)}</p></div><Button variant="outline" onClick={() => setSelected(null)}><ArrowLeft className="mr-2 h-4 w-4" />Checklists</Button></div>
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {[
            { label: "Total members", value: summary.total },
            { label: "Completed", value: summary.done },
            { label: "Not completed", value: summary.notDone },
            { label: "Absent", value: summary.absent },
            { label: "Unmarked", value: summary.unmarked },
          ].map((item) => <div key={item.label} className="glass rounded-[20px] p-4"><p className="text-xs font-semibold text-muted-foreground">{item.label}</p><p className="mt-2 text-3xl font-extrabold text-foreground">{item.value}</p></div>)}
        </div>
        <div className="glass mt-4 rounded-[22px] p-5">
          <div className="flex items-end justify-between gap-3"><div><p className="text-sm text-muted-foreground">Completion</p><p className="mt-1 text-4xl font-extrabold text-primary">{summary.completionPercent.toFixed(1).replace(/\.0$/, "")}%</p></div><p className="text-sm font-semibold text-muted-foreground">{summary.done} of {summary.total} members</p></div>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Checklist completion" aria-valuenow={Math.round(summary.completionPercent)} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full btn-blue" style={{ width: `${summary.completionPercent}%` }} /></div>
        </div>
        <h2 className="mt-7 text-xl font-extrabold text-foreground">Members</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {members.map((member) => <li key={member.group_member_id} className="glass flex items-center justify-between gap-3 rounded-2xl p-4"><span className="min-w-0 truncate font-semibold text-foreground">{member.member_number} · {member.member_label || "Unlabelled"}</span><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${member.status === "d" ? "bg-done-soft text-done-ink" : member.status === "n" ? "bg-notdone-soft text-notdone-ink" : member.status === "a" ? "bg-ink text-ink-foreground" : "bg-amber-soft text-amber-ink"}`}>{member.status === "d" ? "Done" : member.status === "n" ? "Not Done" : member.status === "a" ? "Absent" : "Unmarked"}</span></li>)}
        </ul>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm font-bold text-primary">{group.name}</p><h1 className="mt-1 text-3xl font-extrabold text-foreground">{categoryLabel(category)}</h1></div><Button variant="outline" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Categories</Button></div>
      {loading ? <p className="mt-8 text-muted-foreground">Loading saved checklists…</p> : error ? <p className="glass mt-5 rounded-[22px] p-6 text-muted-foreground">Saved checklists are unavailable right now.</p> : checklists.length === 0 ? <p className="glass mt-5 rounded-[22px] p-6 text-muted-foreground">No saved checklists in this category yet.</p> : (
        <ul className="mt-5 space-y-3">
          {checklists.map((item) => <li key={item.id}><Button variant="ghost" onClick={() => void openChecklist(item)} className="glass flex h-auto w-full items-center justify-between gap-3 rounded-[22px] p-5 text-left"><span className="min-w-0"><span className="block break-words text-lg font-bold text-foreground">{item.name}</span><span className="mt-1 block text-sm text-muted-foreground">{formatDDMMYY(item.checklist_date)}</span></span><ChevronDown className="h-5 w-5 shrink-0 -rotate-90 text-muted-foreground" /></Button></li>)}
        </ul>
      )}
    </section>
  );
}

type AnalyticsPage = "groups" | "categories" | "attendance" | "activity";

export function GroupAnalyticsScreens({ onBack }: { onBack: () => void }) {
  const [page, setPage] = useState<AnalyticsPage>("groups");
  const [groups, setGroups] = useState<Group[]>([]);
  const [group, setGroup] = useState<Group | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => {
    let active = true;
    listGroups().then((rows) => { if (active) setGroups(rows); }).catch(() => {
      if (active) { setLoadError(true); toast.error("Couldn't load your groups."); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const title = page === "groups" ? "Select a Group" : page === "categories" ? group?.name ?? "Group Analytics" : page === "attendance" ? "Attendance Analytics" : category ? categoryLabel(category) : "Group Analytics";
  return (
    <div>
      {(page === "groups" || page === "categories") && <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-extrabold text-foreground sm:text-4xl">{title}</h1><Button variant="outline" onClick={() => page === "groups" ? onBack() : setPage("groups")}><ArrowLeft className="mr-2 h-4 w-4" />{page === "groups" ? "Analytics" : "Groups"}</Button></div>
        {page === "groups" && (loading ? <p className="text-muted-foreground">Loading groups…</p> : loadError ? <p className="glass rounded-[22px] p-6 text-muted-foreground">Groups are unavailable right now.</p> : groups.length === 0 ? <p className="glass rounded-[22px] p-6 text-muted-foreground">Create a group to view its analytics.</p> : <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{groups.map((item) => <li key={item.id}><Button variant="ghost" onClick={() => { setGroup(item); setPage("categories"); }} className="glass flex h-auto w-full items-center gap-3 rounded-[22px] p-5 text-left"><span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><GraduationCap className="h-6 w-6" /></span><span className="min-w-0 flex-1"><span className="block break-words text-lg font-bold text-foreground">{item.name}</span><span className="mt-1 block text-sm text-muted-foreground">{item.member_count} members</span></span><ChevronDown className="h-5 w-5 shrink-0 -rotate-90 text-muted-foreground" /></Button></li>)}</ul>)}
        {page === "categories" && <div className="grid gap-3 sm:grid-cols-2">{categoryOptions.map((item) => { const Icon = item.icon; return <Button key={item.id} onClick={() => { setCategory(item.id); setPage(item.id === "attendance" ? "attendance" : "activity"); }} className="glass flex min-h-32 items-center justify-start gap-4 rounded-[22px] p-5 text-left text-lg font-bold"><span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-6 w-6" /></span>{item.label}</Button>; })}</div>}
      </section>}
      {page === "attendance" && group && <AttendanceAnalytics key={group.id} group={group} onBack={() => setPage("categories")} />}
      {page === "activity" && group && category && <ActivityAnalytics key={`${group.id}-${category}`} group={group} category={category} onBack={() => setPage("categories")} />}
    </div>
  );
}
