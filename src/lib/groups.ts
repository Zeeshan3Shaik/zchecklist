import type { StatusCode } from "./zchecklist";

export type GroupCategory = "attendance" | "classworks" | "homeworks" | "miscellaneous";
export type AttendanceFilter = "lastMonth" | "lastThreeMonths" | "allTime" | "custom";

export interface GroupMemberRecord {
  id: string;
  member_number: number;
  label: string;
  active_from: string;
  active_to: string | null;
}

export interface GroupMemberDraft {
  member_id: string | null;
  member_number: number;
  label: string;
}

export interface GroupCalendarOverride {
  calendar_date: string;
  is_holiday: boolean;
  sunday_override: boolean;
}

export interface GroupChecklistMemberSnapshot {
  group_member_id: string;
  member_number: number;
  member_label: string;
  status: StatusCode;
}

export interface GroupAttendanceRecord {
  checklist_date: string;
  members: GroupChecklistMemberSnapshot[];
}

export interface AttendanceDay {
  date: string;
  state: "present" | "absent" | "notDone" | "pending" | "holiday";
  memberNumber: number;
  memberLabel: string;
}

export interface MonthlyAttendance {
  month: string;
  present: number;
  absent: number;
  notDone: number;
  pending: number;
  attendance: number | null;
}

export interface StudentAttendance {
  id: string;
  memberNumber: number;
  label: string;
  present: number;
  absent: number;
  notDone: number;
  pending: number;
  holidays: number;
  recordedWorkingDays: number;
  attendance: number | null;
  days: AttendanceDay[];
  monthly: MonthlyAttendance[];
}

export interface GroupAttendanceSummary {
  students: StudentAttendance[];
  averageAttendance: number | null;
  studentsIncluded: number;
  studentsWithoutRecords: number;
  workingDays: number;
  present: number;
  absent: number;
  notDone: number;
  pending: number;
  recordedWorkingDays: number;
}

export interface GroupCompletionSummary {
  total: number;
  done: number;
  notDone: number;
  absent: number;
  unmarked: number;
  completionPercent: number;
}

const pad = (value: number) => String(value).padStart(2, "0");

export function makeGroupRoster(count: number, labels: Record<string, string> = {}): GroupMemberDraft[] {
  if (!Number.isInteger(count) || count < 1 || count > 100) return [];
  return Array.from({ length: count }, (_, index) => {
    const memberNumber = index + 1;
    return { member_id: null, member_number: memberNumber, label: labels[String(memberNumber)] ?? "" };
  });
}

export function membersActiveOnDate(members: GroupMemberRecord[], date: string): GroupMemberDraft[] {
  return members
    .filter((member) => member.active_from <= date && (member.active_to === null || date < member.active_to))
    .sort((a, b) => a.member_number - b.member_number)
    .map((member) => ({ member_id: member.id, member_number: member.member_number, label: member.label }));
}

export function isValidGroupDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function shiftMonthClamped(value: string, delta: number): string {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const monthIndex = year * 12 + month - 1 + delta;
  const nextYear = Math.floor(monthIndex / 12);
  const nextMonthIndex = ((monthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(nextYear, nextMonthIndex + 1, 0)).getUTCDate();
  return `${nextYear}-${pad(nextMonthIndex + 1)}-${pad(Math.min(day, lastDay))}`;
}

function previousDate(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function resolveAttendanceRange(
  filter: AttendanceFilter,
  today: string,
  customStart?: string,
  customEnd?: string,
): { start: string | null; end: string } | null {
  if (!isValidGroupDate(today)) return null;
  if (filter === "lastMonth") return { start: shiftMonthClamped(today, -1), end: today };
  if (filter === "lastThreeMonths") return { start: shiftMonthClamped(today, -3), end: today };
  if (filter === "allTime") return { start: null, end: today };
  if (!customStart || !customEnd || !isValidGroupDate(customStart) || !isValidGroupDate(customEnd) || customStart > customEnd) return null;
  return { start: customStart, end: customEnd < today ? customEnd : today };
}

function sunday(value: string): boolean {
  return new Date(`${value}T00:00:00.000Z`).getUTCDay() === 0;
}

function holidayFor(value: string, overrides: Map<string, GroupCalendarOverride>): boolean {
  const exception = overrides.get(value);
  if (exception) return exception.is_holiday;
  return sunday(value);
}

function eachDate(start: string, end: string, visit: (date: string) => void): void {
  const cursor = new Date(`${start}T00:00:00.000Z`);
  const last = new Date(`${end}T00:00:00.000Z`);
  while (cursor <= last) {
    visit(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
}

function addState(month: MonthlyAttendance, state: AttendanceDay["state"]): void {
  if (state === "present") month.present += 1;
  else if (state === "absent") month.absent += 1;
  else if (state === "notDone") month.notDone += 1;
  else if (state === "pending") month.pending += 1;
}

export function computeGroupAttendance(
  members: GroupMemberRecord[],
  records: GroupAttendanceRecord[],
  calendarRows: GroupCalendarOverride[],
  filter: AttendanceFilter,
  today: string,
  customStart?: string,
  customEnd?: string,
): GroupAttendanceSummary {
  const range = resolveAttendanceRange(filter, today, customStart, customEnd);
  if (!range) {
    return { students: [], averageAttendance: null, studentsIncluded: 0, studentsWithoutRecords: 0, workingDays: 0, present: 0, absent: 0, notDone: 0, pending: 0, recordedWorkingDays: 0 };
  }

  const overrides = new Map(calendarRows.map((row) => [row.calendar_date, row]));
  const statusByMemberDay = new Map<string, GroupChecklistMemberSnapshot>();
  for (const record of records) {
    for (const member of record.members) statusByMemberDay.set(`${record.checklist_date}:${member.group_member_id}`, member);
  }

  const students: StudentAttendance[] = [];
  const workingDates = new Set<string>();
  let totalPresent = 0;
  let totalAbsent = 0;
  let totalNotDone = 0;
  let totalPending = 0;
  let totalRecorded = 0;

  for (const member of [...members].sort((a, b) => a.member_number - b.member_number || a.id.localeCompare(b.id))) {
    const start = range.start && range.start > member.active_from ? range.start : member.active_from;
    const membershipEnd = member.active_to ? previousDate(member.active_to) : range.end;
    const end = membershipEnd < range.end ? membershipEnd : range.end;
    if (start > end) continue;

    const days: AttendanceDay[] = [];
    let present = 0;
    let absent = 0;
    let notDone = 0;
    let pending = 0;
    let holidays = 0;
    eachDate(start, end, (date) => {
      if (holidayFor(date, overrides)) {
        holidays += 1;
        days.push({ date, state: "holiday", memberNumber: member.member_number, memberLabel: member.label });
        return;
      }
      workingDates.add(date);
      const saved = statusByMemberDay.get(`${date}:${member.id}`);
      const state = saved?.status === "d" ? "present" : saved?.status === "a" ? "absent" : saved?.status === "n" ? "notDone" : "pending";
      if (state === "present") present += 1;
      else if (state === "absent") absent += 1;
      else if (state === "notDone") notDone += 1;
      else pending += 1;
      days.push({ date, state, memberNumber: saved?.member_number ?? member.member_number, memberLabel: saved?.member_label || member.label });
    });

    const recordedWorkingDays = present + absent + notDone;
    const monthlyMap = new Map<string, MonthlyAttendance>();
    for (const day of days) {
      const month = day.date.slice(0, 7);
      const monthly = monthlyMap.get(month) ?? { month, present: 0, absent: 0, notDone: 0, pending: 0, attendance: null };
      addState(monthly, day.state);
      const recorded = monthly.present + monthly.absent + monthly.notDone;
      monthly.attendance = recorded > 0 ? (monthly.present / recorded) * 100 : null;
      monthlyMap.set(month, monthly);
    }
    const attendance = recordedWorkingDays > 0 ? (present / recordedWorkingDays) * 100 : null;
    students.push({
      id: member.id,
      memberNumber: member.member_number,
      label: member.label || days.find((day) => day.memberLabel)?.memberLabel || "Unlabelled",
      present,
      absent,
      notDone,
      pending,
      holidays,
      recordedWorkingDays,
      attendance,
      days,
      monthly: [...monthlyMap.values()].sort((a, b) => b.month.localeCompare(a.month)),
    });
    totalPresent += present;
    totalAbsent += absent;
    totalNotDone += notDone;
    totalPending += pending;
    totalRecorded += recordedWorkingDays;
  }

  const eligible = students.filter((student) => student.attendance !== null);
  const averageAttendance = eligible.length
    ? eligible.reduce((sum, student) => sum + (student.attendance ?? 0), 0) / eligible.length
    : null;
  return {
    students,
    averageAttendance,
    studentsIncluded: eligible.length,
    studentsWithoutRecords: students.length - eligible.length,
    workingDays: workingDates.size,
    present: totalPresent,
    absent: totalAbsent,
    notDone: totalNotDone,
    pending: totalPending,
    recordedWorkingDays: totalRecorded,
  };
}

export function computeGroupCompletion(statuses: StatusCode[]): GroupCompletionSummary {
  const done = statuses.filter((status) => status === "d").length;
  const notDone = statuses.filter((status) => status === "n").length;
  const absent = statuses.filter((status) => status === "a").length;
  const unmarked = statuses.filter((status) => status === "u").length;
  const total = statuses.length;
  return { total, done, notDone, absent, unmarked, completionPercent: total ? (done / total) * 100 : 0 };
}

export function nextAvailableMemberNumber(members: Pick<GroupMemberDraft, "member_number">[]): number | null {
  const used = new Set(members.map((member) => member.member_number));
  for (let number = 1; number <= 100; number += 1) if (!used.has(number)) return number;
  return null;
}