import { describe, expect, it } from "vitest";
import {
  computeGroupAttendance,
  computeGroupCompletion,
  makeGroupRoster,
  membersActiveOnDate,
  nextAvailableMemberNumber,
  resolveAttendanceRange,
  type GroupAttendanceRecord,
  type GroupCalendarOverride,
  type GroupMemberRecord,
} from "@/lib/groups";

const members: GroupMemberRecord[] = [
  { id: "rahul", member_number: 1, label: "Rahul", active_from: "2026-06-01", active_to: null },
  { id: "priya", member_number: 2, label: "Priya", active_from: "2026-06-01", active_to: null },
];

function record(date: string, first: "d" | "n" | "a" | "u", second: "d" | "n" | "a" | "u"): GroupAttendanceRecord {
  return {
    checklist_date: date,
    members: [
      { group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: first },
      { group_member_id: "priya", member_number: 2, member_label: "Priya", status: second },
    ],
  };
}

describe("group roster rules", () => {
  it("creates exactly the requested number of numbered members", () => {
    expect(makeGroupRoster(5)).toHaveLength(5);
    expect(makeGroupRoster(5).map((member) => member.member_number)).toEqual([1, 2, 3, 4, 5]);
  });

  it("adds a new member to the lowest free number without exceeding 100", () => {
    expect(nextAvailableMemberNumber([{ member_number: 1 }, { member_number: 3 }])).toBe(2);
    expect(nextAvailableMemberNumber(Array.from({ length: 100 }, (_, i) => ({ member_number: i + 1 })))).toBeNull();
  });

  it("includes a member only from their join date until the day before their removal date", () => {
    expect(membersActiveOnDate([
      { id: "late", member_number: 4, label: "New member", active_from: "2026-06-03", active_to: "2026-06-05" },
    ], "2026-06-02")).toEqual([]);
    expect(membersActiveOnDate([
      { id: "late", member_number: 4, label: "New member", active_from: "2026-06-03", active_to: "2026-06-05" },
    ], "2026-06-04")).toEqual([{ member_id: "late", member_number: 4, label: "New member" }]);
    expect(membersActiveOnDate([
      { id: "late", member_number: 4, label: "New member", active_from: "2026-06-03", active_to: "2026-06-05" },
    ], "2026-06-05")).toEqual([]);
  });
});

describe("group attendance rules", () => {
  it("returns 75 percent for 15 present, 3 absent, 2 not done, and 4 pending days", () => {
    const workingDates = Array.from({ length: 30 }, (_, index) => `2026-06-${String(index + 1).padStart(2, "0")}`)
      .filter((date) => new Date(`${date}T00:00:00.000Z`).getUTCDay() !== 0 && date !== "2026-06-29" && date !== "2026-06-30");
    const statuses = [...Array.from({ length: 15 }, () => "d" as const), ...Array.from({ length: 3 }, () => "a" as const), ...Array.from({ length: 2 }, () => "n" as const)];
    const records = workingDates.slice(0, 20).map((date, index) => ({
      checklist_date: date,
      members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: statuses[index] ?? "u" as const }],
    }));
    const attendance = computeGroupAttendance(
      [{ id: "rahul", member_number: 1, label: "Rahul", active_from: "2026-06-01", active_to: "2026-06-30" }],
      records,
      [
        { calendar_date: "2026-06-29", is_holiday: true, sunday_override: false },
        { calendar_date: "2026-06-30", is_holiday: true, sunday_override: false },
      ],
      "custom",
      "2026-06-30",
      "2026-06-01",
      "2026-06-30",
    );
    expect(attendance.students[0]?.attendance).toBe(75);
    expect(attendance.students[0]?.present).toBe(15);
    expect(attendance.students[0]?.absent).toBe(3);
    expect(attendance.students[0]?.notDone).toBe(2);
    expect(attendance.students[0]?.pending).toBe(4);
    expect(attendance.students[0]?.recordedWorkingDays).toBe(20);
  });

  it("excludes default Sundays, honors a manually unmarked Sunday, and excludes marked holidays", () => {
    const calendar: GroupCalendarOverride[] = [
      { calendar_date: "2026-06-07", is_holiday: false, sunday_override: true },
      { calendar_date: "2026-06-08", is_holiday: true, sunday_override: false },
    ];
    const attendance = computeGroupAttendance(
      [{ id: "rahul", member_number: 1, label: "Rahul", active_from: "2026-06-07", active_to: null }],
      [],
      calendar,
      "custom",
      "2026-06-09",
      "2026-06-07",
      "2026-06-09",
    );
    expect(attendance.students[0]?.days.map((day) => [day.date, day.state])).toEqual([
      ["2026-06-07", "pending"],
      ["2026-06-08", "holiday"],
      ["2026-06-09", "pending"],
    ]);
    expect(attendance.workingDays).toBe(2);
  });

  it("does not count a member before joining or on/after their removal date", () => {
    const attendance = computeGroupAttendance(
      [{ id: "late", member_number: 4, label: "New member", active_from: "2026-06-03", active_to: "2026-06-05" }],
      [],
      [],
      "custom",
      "2026-06-06",
      "2026-06-01",
      "2026-06-06",
    );
    expect(attendance.students[0]?.days.map((day) => day.date)).toEqual(["2026-06-03", "2026-06-04"]);
  });

  it("uses clamped one- and three-month date ranges ending today", () => {
    expect(resolveAttendanceRange("lastMonth", "2026-03-31")).toEqual({ start: "2026-02-28", end: "2026-03-31" });
    expect(resolveAttendanceRange("lastThreeMonths", "2026-03-31")).toEqual({ start: "2025-12-31", end: "2026-03-31" });
  });

  it("averages eligible students equally and marks students without recorded days as N/A", () => {
    const attendance = computeGroupAttendance(
      members,
      [
        { checklist_date: "2026-06-01", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }, { group_member_id: "priya", member_number: 2, member_label: "Priya", status: "d" }] },
        { checklist_date: "2026-06-02", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }, { group_member_id: "priya", member_number: 2, member_label: "Priya", status: "a" }] },
        { checklist_date: "2026-06-03", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }, { group_member_id: "priya", member_number: 2, member_label: "Priya", status: "n" }] },
      ],
      [],
      "custom",
      "2026-06-03",
      "2026-06-01",
      "2026-06-03",
    );
    expect(attendance.students[0]?.attendance).toBe(100);
    expect(attendance.students[1]?.attendance).toBe(33.33333333333333);
    expect(attendance.averageAttendance).toBe(66.66666666666666);
    expect(attendance.studentsIncluded).toBe(2);
  });

  it("excludes students with no recorded work from group averages", () => {
    const attendance = computeGroupAttendance(
      [{ ...members[0], active_to: "2026-06-03" }, { ...members[1], active_to: "2026-06-03" }],
      [{ checklist_date: "2026-06-01", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }] }],
      [],
      "custom",
      "2026-06-03",
      "2026-06-01",
      "2026-06-03",
    );
    expect(attendance.averageAttendance).toBe(100);
    expect(attendance.studentsIncluded).toBe(1);
    expect(attendance.studentsWithoutRecords).toBe(1);
    expect(attendance.students[1]?.attendance).toBeNull();
  });
});

describe("group activity analytics", () => {
  it("counts completion out of every group member and keeps absent separate", () => {
    expect(computeGroupCompletion(["d", "d", "n", "a", "u"])).toEqual({
      total: 5,
      done: 2,
      notDone: 1,
      absent: 1,
      unmarked: 1,
      completionPercent: 40,
    });
  });
});