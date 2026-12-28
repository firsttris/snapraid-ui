import { expect, test } from "bun:test";
import { assertRejects } from "../../__tests__/assert-error.ts";
import { join } from "node:path";
import type { Schedule, ScheduleConfig } from "@shared/types.ts";
import { createScheduler, executeScheduledCommand, isMissed } from "../scheduler.ts";
import { createFakeEngine, type FakeEngineOptions } from "../../engine/__tests__/fake-engine.ts";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";

const schedule = (changes: Partial<Schedule> = {}): Schedule => ({
  id: "nightly",
  name: "Nightly",
  command: "sync",
  configPath: "/fake/snapraid.conf",
  cronExpression: "0 3 * * *",
  enabled: true,
  maxDeletedFiles: 50,
  touchBefore: true,
  scrubAfter: ["-p", "8"],
  createdAt: "",
  updatedAt: "",
  ...changes,
});

/**
 * Run the schedule once against a fake engine; the jobs it ran and its stored outcome
 */
const runOnce = async (options: FakeEngineOptions, changes: Partial<Schedule> = {}, busy = false) => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  const path = join(dir, "schedules.json");
  try {
    await writeFile(path, JSON.stringify({ schedules: [schedule(changes)] }));
    const engine = createFakeEngine(options);
    engine.setBusy(busy);
    await executeScheduledCommand(path, engine, undefined, "nightly");
    const stored = JSON.parse(await readFile(path, "utf8")) as ScheduleConfig;
    return { jobs: engine.jobs, outcome: stored.schedules[0].lastOutcome };
  } finally {
    await rm(dir, { recursive: true });
  }
};

test("scheduler - the nightly routine runs touch, sync and scrub", async () => {
  const { jobs, outcome } = await runOnce({});
  expect(jobs).toEqual(["touch", "sync", "scrub -p 8"]);
  expect(outcome?.result).toEqual("ok");
  expect(outcome?.steps?.map((step) => step.command)).toEqual(["touch", "sync", "scrub"]);
});

test("scheduler - a failed sync stops the routine before the scrub", async () => {
  const { jobs, outcome } = await runOnce({ results: { sync: "error" } });
  expect(jobs).toEqual(["touch", "sync"]);
  expect(outcome?.result).toEqual("error");
});

test("scheduler - a missing disk skips the run before anything starts", async () => {
  const { jobs, outcome } = await runOnce({
    diskIssues: [{ disk: "d2", type: "data", kind: "empty", path: "/mnt/disk2/", files: 10 }],
  });
  expect(jobs).toEqual([]);
  expect(outcome?.skipReason).toEqual("disk_missing");
  expect(outcome?.disks).toEqual(["d2"]);
});

test("scheduler - a changed filesystem does not stop the run", async () => {
  const { jobs } = await runOnce({
    diskIssues: [{ disk: "d2", type: "data", kind: "uuid_changed", path: "/mnt/disk2/" }],
  });
  expect(jobs).toEqual(["touch", "sync", "scrub -p 8"]);
});

test("scheduler - the sync guard skips a sync with too many deletions", async () => {
  const { jobs, outcome } = await runOnce({ deletedFiles: 51 });
  expect(jobs).toEqual([]);
  expect(outcome?.skipReason).toEqual("too_many_deleted");
  expect(outcome?.deletedFiles).toEqual(51);
  expect(outcome?.limit).toEqual(50);
});

test("scheduler - the sync guard skips a sync with too many updated files", async () => {
  const { jobs, outcome } = await runOnce({ updatedFiles: 101 }, { maxUpdatedFiles: 100 });
  expect(jobs).toEqual([]);
  expect(outcome?.skipReason).toEqual("too_many_updated");
  expect(outcome?.updatedFiles).toEqual(101);
  expect(outcome?.limit).toEqual(100);
});

test("scheduler - updated files are not checked without a limit, as in older schedules", async () => {
  const { jobs } = await runOnce({ updatedFiles: 5000 });
  expect(jobs).toEqual(["touch", "sync", "scrub -p 8"]);
});

test("scheduler - skip next skips one timed run, run now still runs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  const path = join(dir, "schedules.json");
  const stored = async () => (JSON.parse(await readFile(path, "utf8")) as ScheduleConfig).schedules[0];
  try {
    await writeFile(path, JSON.stringify({ schedules: [schedule({ skipNext: true })] }));
    const engine = createFakeEngine();

    await executeScheduledCommand(path, engine, undefined, "nightly", { manual: true });
    expect(engine.jobs).toEqual(["touch", "sync", "scrub -p 8"]);
    expect((await stored()).skipNext).toEqual(true);

    await executeScheduledCommand(path, engine, undefined, "nightly");
    expect(engine.jobs.length).toEqual(3);
    expect((await stored()).skipNext).toEqual(false);
    expect((await stored()).lastOutcome?.skipReason).toEqual("skipped_once");

    await executeScheduledCommand(path, engine, undefined, "nightly");
    expect(engine.jobs.length).toEqual(6);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("scheduler - SnapRAID locked by another process: the disk check steps aside, the run goes on", async () => {
  const { jobs } = await runOnce({}, { maxDeletedFiles: null }, true);
  expect(jobs).toEqual(["touch", "sync", "scrub -p 8"]);
});

test("scheduler - a scrub schedule does not run the sync guard", async () => {
  const { jobs } = await runOnce({ deletedFiles: 999 }, { command: "scrub", args: ["-p", "new"] });
  expect(jobs).toEqual(["scrub -p new"]);
});

test("scheduler - run now runs the routine once, not while a job runs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  const path = join(dir, "schedules.json");
  try {
    // Disabled: run now works without the cron
    await writeFile(path, JSON.stringify({ schedules: [schedule({ enabled: false })] }));
    const engine = createFakeEngine();
    const scheduler = createScheduler(path, engine);

    const { done } = await scheduler.runNow("nightly");
    await done;
    expect(engine.jobs).toEqual(["touch", "sync", "scrub -p 8"]);

    await assertRejects(() => scheduler.runNow("unknown"));
    await engine.runJob({
      command: "sync",
      configPath: "/fake/snapraid.conf",
      afterRun: async () => {
        await assertRejects(() => scheduler.runNow("nightly"));
      },
    });
  } finally {
    await rm(dir, { recursive: true });
  }
});

/** A schedules.json with these schedules and a fake engine */
const withSchedules = async (
  schedules: Schedule[],
  run: (path: string, engine: ReturnType<typeof createFakeEngine>) => Promise<void>,
) => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  try {
    const path = join(dir, "schedules.json");
    await writeFile(path, JSON.stringify({ schedules }));
    await run(path, createFakeEngine());
  } finally {
    await rm(dir, { recursive: true });
  }
};

const read = async (path: string) => (JSON.parse(await readFile(path, "utf8")) as ScheduleConfig).schedules;

test("scheduler - a schedule due while a job runs waits for it", async () => {
  await withSchedules([schedule()], async (path, engine) => {
    let scheduled = Promise.resolve();
    await engine.runJob({
      command: "check",
      configPath: "/fake/snapraid.conf",
      afterRun: async () => {
        scheduled = executeScheduledCommand(path, engine, undefined, "nightly", { pollMs: 1 });
        await Bun.sleep(20);
        expect(engine.jobs).toEqual(["check"]);
      },
    });
    await scheduled;
    expect(engine.jobs).toEqual(["check", "touch", "sync", "scrub -p 8"]);
    expect((await read(path))[0].lastOutcome?.result).toEqual("ok");
  });
});

test("scheduler - a job that takes too long skips the waiting schedule", async () => {
  await withSchedules([schedule()], async (path, engine) => {
    await engine.runJob({
      command: "check",
      configPath: "/fake/snapraid.conf",
      afterRun: () => executeScheduledCommand(path, engine, undefined, "nightly", { pollMs: 1, maxWaitMs: 10 }),
    });
    expect(engine.jobs).toEqual(["check"]);
    expect((await read(path))[0].lastOutcome?.skipReason).toEqual("job_running");
  });
});

test("scheduler - two schedules due at the same time both run, one after the other", async () => {
  // Every second, so both fire together
  const cron = { cronExpression: "* * * * * *", touchBefore: false, scrubAfter: null };
  const both = [schedule({ id: "a", ...cron }), schedule({ id: "b", ...cron, command: "check", args: ["-a"] })];
  await withSchedules(both, async (path, engine) => {
    const scheduler = createScheduler(path, engine);
    await scheduler.loadSchedules();
    await Bun.sleep(1100);
    await scheduler.stopAll();
    expect([...new Set(engine.jobs)].sort()).toEqual(["check -a", "sync"]);
    for (const { lastOutcome } of await read(path)) expect(lastOutcome?.result).toEqual("ok");
  });
});

test("scheduler - changes at the same moment do not drop each other", async () => {
  await withSchedules([schedule({ id: "a" }), schedule({ id: "b" })], async (path, engine) => {
    const scheduler = createScheduler(path, engine);
    await Promise.all([
      scheduler.updateSchedule("a", { name: "A" }),
      scheduler.updateSchedule("b", { name: "B" }),
      scheduler.createSchedule(schedule({ name: "C", enabled: false })),
    ]);
    await scheduler.stopAll();
    expect((await read(path)).map((s) => s.name)).toEqual(["A", "B", "C"]);
  });
});

test("scheduler - a run missed while the server was off is made up for once", async () => {
  const past = { nextRun: "2026-01-02T03:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", catchUp: true };
  // Once a year, so the next regular run is not near
  const yearly = { cronExpression: "0 3 2 1 *", touchBefore: false, scrubAfter: null };
  const now = Date.parse("2026-06-01T12:00:00.000Z");
  expect(isMissed(schedule({ ...yearly, ...past }), now)).toEqual(true);
  expect(isMissed(schedule({ ...yearly, ...past, catchUp: false }), now)).toEqual(false);
  expect(isMissed(schedule({ ...yearly, ...past, enabled: false }), now)).toEqual(false);
  expect(isMissed(schedule({ ...yearly, ...past, updatedAt: "2026-03-01T00:00:00.000Z" }), now)).toEqual(false);
  expect(isMissed(schedule({ ...yearly, ...past, cronExpression: "* * * * *" }))).toEqual(false);

  const both = [schedule({ id: "a", ...yearly, ...past }), schedule({ id: "b", ...yearly, ...past, catchUp: false })];
  await withSchedules(both, async (path, engine) => {
    for (let start = 0; start < 2; start++) {
      const scheduler = createScheduler(path, engine, { catchUpDelayMs: 1 });
      await scheduler.loadSchedules();
      // The first start makes up for the run, however long a busy machine takes; the second has nothing to do
      const until = Date.now() + 4000;
      while (start === 0 && !(await read(path))[0].lastOutcome && Date.now() < until) await Bun.sleep(5);
      if (start === 1) await Bun.sleep(50);
      await scheduler.stopAll();
    }
    expect(engine.jobs).toEqual(["sync"]);
    expect(Date.parse((await read(path))[0].nextRun ?? "")).toBeGreaterThan(Date.now());
  });
});

test("scheduler - what was due before a schedule was switched on again or restored was not missed", async () => {
  const old = { cronExpression: "0 3 2 1 *", nextRun: "2026-01-02T03:00:00.000Z", catchUp: true };
  await withSchedules([schedule({ id: "a", enabled: false, ...old }), schedule({ id: "b", ...old })], async (path, engine) => {
    const scheduler = createScheduler(path, engine);
    const enabled = await scheduler.updateSchedule("a", { enabled: true });
    expect(isMissed(enabled)).toEqual(false);
    await scheduler.reloadSchedules();
    await scheduler.stopAll();
    expect((await read(path)).some((s) => isMissed(s))).toEqual(false);
  });
});
