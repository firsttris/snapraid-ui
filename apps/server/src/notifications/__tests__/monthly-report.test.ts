import { expect, test } from "bun:test";
import type { PastRun } from "../../snapraid/run-history.ts";
import { type ArrayReport, buildReport, monthToReport } from "../monthly-report.ts";

const from = new Date("2026-11-01T00:00:00Z");
const to = new Date("2026-12-01T00:00:00Z");
const run = (day: string, command: PastRun["command"], result: PastRun["result"] = "ok"): PastRun => ({
  timestamp: `${day}T03:00:00Z`,
  command,
  configPath: "/cfg/media.conf",
  result,
});

const media: ArrayReport = {
  name: "Media",
  runs: [
    run("2026-10-31", "sync", "error"), // The month before
    run("2026-11-01", "sync"),
    run("2026-11-02", "sync", "warning"),
    run("2026-11-03", "sync", "skipped"),
    run("2026-11-07", "scrub"),
  ],
  status: { badBlocks: 0, scrubPercentage: 87.4, oldestScrubDays: 12 } as ArrayReport["status"],
  usage: [
    { date: "2026-11-01", usedGB: 8000, freeGB: 2000, disks: {} },
    { date: "2026-11-30", usedGB: 8290, freeGB: 1710, disks: {} },
  ],
  smart: {
    d1: [{ date: "2026-11-02", temperature: 34, reallocated: 0 }, { date: "2026-11-28", temperature: 41, reallocated: 0 }],
  },
};

test("monthly report - runs, scrub, usage with forecast and SMART of a quiet month", () => {
  const report = buildReport("en", "November 2026", [media], from, to);
  expect(report).toMatchObject({ event: "monthly_report", severity: "info", title: "SnapRAID report November 2026" });
  expect(report.message.split("\n")).toEqual([
    "Media",
    "  Sync: 2 OK, 1 skipped",
    "  Scrub: 1 OK",
    "  Scrubbed since the last sync: 87%, oldest block 12 days ago",
    "  Used: 8.29 TB of 10 TB (83%), +290 GB in this period, full in about 6 months at this rate",
    "  SMART: no value got worse",
    "  Hottest disk: d1, 41 °C",
  ]);
});

test("monthly report - failed runs, bad blocks and growing SMART counters make it a warning", () => {
  const failing = { ...media, runs: [run("2026-11-02", "sync", "error")] };
  expect(buildReport("de", "x", [failing], from, to).severity).toEqual("warning");
  const bad = { ...media, status: { badBlocks: 3 } as ArrayReport["status"] };
  expect(buildReport("de", "x", [bad], from, to).severity).toEqual("warning");

  const smart = { d1: [{ date: "2026-11-02", reallocated: 0 }, { date: "2026-11-28", reallocated: 8 }] };
  const report = buildReport("de", "x", [{ ...media, smart }], from, to);
  expect(report.severity).toEqual("warning");
  expect(report.message).toContain("SMART d1: reallozierte Sektoren 0 → 8");

  // Wear alone is normal, it is listed but no reason to worry
  const wear = { d1: [{ date: "2026-11-02", wear: 6 }, { date: "2026-11-28", wear: 7 }] };
  expect(buildReport("de", "x", [{ ...media, smart: wear }], from, to).severity).toEqual("info");
});

test("monthly report - an array nothing is known about still reports that no sync ran", () => {
  const report = buildReport("en", "x", [{ name: "New", runs: [], usage: [], smart: {} }], from, to);
  expect(report.message).toEqual("New\n  No sync ran\n  SMART: no data in this period");
});

test("monthly report - due once from the 1st at 9:00, later when the server was off", () => {
  expect(monthToReport(new Date(2026, 11, 1, 8, 59), "2026-10")).toBeNull();
  expect(monthToReport(new Date(2026, 11, 1, 9, 0), "2026-10")).toEqual({
    from: new Date(2026, 10, 1),
    to: new Date(2026, 11, 1),
    key: "2026-11",
  });
  expect(monthToReport(new Date(2026, 11, 14), "2026-10")?.key).toEqual("2026-11");
  expect(monthToReport(new Date(2026, 11, 14), "2026-11")).toBeNull();
  expect(monthToReport(new Date(2027, 0, 2), "2026-11")?.key).toEqual("2026-12");
});
