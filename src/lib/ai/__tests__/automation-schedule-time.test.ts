import { getNextAutomationRunAt } from "@/lib/ai/automation-schedule-time";

describe("getNextAutomationRunAt", () => {
  it("schedules the next Lagos morning run on the next local day when today's time has passed", () => {
    const next = getNextAutomationRunAt(
      { scheduleTime: "07:00", timezone: "Africa/Lagos", intervalMinutes: 1440 },
      new Date("2026-11-29T21:26:12.000Z"),
    );
    expect(next.toISOString()).toBe("2026-11-30T06:00:00.000Z");
  });

  it("keeps the same-day Lagos run when the scheduled time is still ahead", () => {
    const next = getNextAutomationRunAt(
      { scheduleTime: "07:00", timezone: "Africa/Lagos", intervalMinutes: 1440 },
      new Date("2026-11-29T04:30:00.000Z"),
    );
    expect(next.toISOString()).toBe("2026-11-29T06:00:00.000Z");
  });

  it("uses the interval for recurring schedules without a fixed clock time", () => {
    const next = getNextAutomationRunAt(
      { intervalMinutes: 360, timezone: "Africa/Lagos" },
      new Date("2026-11-29T21:26:12.000Z"),
    );
    expect(next.toISOString()).toBe("2026-11-30T03:26:12.000Z");
  });
});
