import { describe, expect, it } from "vitest";
import {
  computeGroupAttendance,
  computeGroupCompletion,
  makeGroupRoster,
  nextAvailableMemberNumber,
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
});

describe("group attendance rules", () => {
  it("uses the requested present divided by recorded working days formula and excludes pending days", () => {
    const attendance = computeGroupAttendance(
      [{ id: "rahul", member_number: 1, label: "Rahul", active_from: "2026-06-01", active_to: "2026-06-30" }],
      [
        { checklist_date: "2026-06-01", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }] },
        { checklist_date: "2026-06-02", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "a" }] },
        { checklist_date: "2026-06-03", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "n" }] },
        { checklist_date: "2026-06-04", members: [{ group_member_id: "rahul", member_number: 1, member_label: "Rahul", status: "d" }] },
      ],
      [],
      "custom",
      "2026-06-05",
      "2026-06-01",
      "2026-06-05",
    );
    expect(attendance.students[0]?.attendance).toBe(66.66666666666666);
    expect(attendance.students[0]?.pending).toBe(1);
    expect(attendance.students[0]?.recordedWorkingDays).toBe(3);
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