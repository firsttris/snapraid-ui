import { Cron } from "croner";
import type {
  RunResult,
  Schedule,
  ScheduleConfig,
  ScheduleOutcome,
  ScheduleStepOutcome,
  SnapRaidCommand,
} from "@shared/types.ts";
import type { SnapRaidEngine } from "../engine/engine.ts";
import { existsSync } from "../system/fs.ts";
import { resolveFromBase } from "../config/config.ts";
import { failedReport, isSuccessful, type RunReport } from "../snapraid/run-report.ts";
import { isReplacementInProgress } from "../disks/disk-replacement.ts";
import { withCrcBaseline } from "../smart/smart-baseline.ts";
import { recordSmartHistory } from "../smart/smart-history.ts";
import { heartbeatAfterRun, notifyRun, notifySkipped, notifySmart } from "../notifications/notification-events.ts";
import { msg } from "@shared/i18n.ts";
import { blockingIssues } from "../disks/disk-check.ts";
import { holdContainers } from "../system/container-pause.ts";
import { rememberStatus } from "../snapraid/status-cache.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { readFile } from "node:fs/promises";

// Module-level storage for active jobs
const activeJobs = new Map<string, Cron>();

// Validate cron expression and get next run
const validateCronExpression = (expression: string): Date | undefined => {
  try {
    const cron = new Cron(expression);
    return cron.nextRun() ?? undefined;
  } catch (error) {
    throw new Error(msg("server_error_invalid_cron", { error: error instanceof Error ? error.message : String(error) }));
  }
};

// Create new schedule with defaults
const createNewSchedule = (
  input: Omit<Schedule, "id" | "createdAt" | "updatedAt" | "lastRun" | "nextRun">
): Schedule => {
  const now = new Date().toISOString();
  const nextRun = validateCronExpression(input.cronExpression);

  return {
    ...input,
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    nextRun: nextRun?.toISOString(),
  };
};

// Merge schedule updates
const mergeScheduleUpdates = (
  existing: Schedule,
  updates: Partial<Omit<Schedule, "id" | "createdAt">>
): Schedule => {
  const merged = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  // Switched on again it starts from now, the runs while it was off were not missed
  if (updates.cronExpression || (updates.enabled && !existing.enabled)) {
    const nextRun = validateCronExpression(merged.cronExpression);
    merged.nextRun = nextRun?.toISOString();
  }

  return merged;
};

// Load schedules from file
const loadSchedulesFromFile = async (path: string): Promise<Schedule[]> => {
  if (!existsSync(path)) {
    return [];
  }

  const content = await readFile(path, "utf8");
  const config = JSON.parse(content) as ScheduleConfig;
  return config.schedules;
};

// Save schedules to file
const saveSchedulesToFile = async (path: string, schedules: Schedule[]): Promise<void> => {
  const config: ScheduleConfig = { schedules };
  await writeTextFileAtomic(path, JSON.stringify(config, null, 2));
};

// Changes go one after the other: two at the same moment would both start from the same file, and
// the later one would drop what the first one wrote
let changes: Promise<unknown> = Promise.resolve();

const changeSchedules = <T>(
  path: string,
  change: (schedules: Schedule[]) => { schedules: Schedule[]; result: T },
): Promise<T> => {
  const run = changes.then(async () => {
    const { schedules, result } = change(await loadSchedulesFromFile(path));
    await saveSchedulesToFile(path, schedules);
    return result;
  });
  changes = run.catch(() => {});
  return run;
};

// Apply changes to one schedule; it may have been edited while a job ran
const updateStoredSchedule = async (
  configPath: string,
  scheduleId: string,
  updates: Partial<Schedule>
): Promise<void> => {
  await changeSchedules(configPath, (schedules) => ({
    schedules: schedules.map((s) => (s.id === scheduleId ? { ...s, ...updates } : s)),
    result: undefined,
  }));
};

// A schedule that is due while a job runs waits for it, but not into the next day
const MAX_WAIT_MS = 6 * 60 * 60_000;
const WAIT_POLL_MS = 2000;

export interface RunOptions {
  manual?: boolean;           // "Run now", which runs even when the next timed run is to be skipped
  maxWaitMs?: number;
  pollMs?: number;
  isStopped?: () => boolean;  // The backend is about to exit
  onSkipped?: (schedule: Schedule) => void; // A guard stopped the run
}

/**
 * Waits until no job runs; false when that took too long or the backend stops
 */
const waitUntilIdle = async (engine: SnapRaidEngine, until: number, options: RunOptions): Promise<boolean> => {
  while (engine.currentJob()) {
    if (options.isStopped?.() || Date.now() >= until) return false;
    await new Promise((resolve) => setTimeout(resolve, options.pollMs ?? WAIT_POLL_MS));
  }
  return true;
};

const skipped = (skip: Omit<ScheduleOutcome, "timestamp" | "result">): ScheduleOutcome => ({
  timestamp: new Date().toISOString(),
  result: "skipped",
  ...skip,
});

// An unattended sync after a disk went missing or empty would drop its files from parity,
// and after ransomware encrypted files in place it would overwrite theirs: check the pending
// deletions and updates first
export const checkSyncGuard = async (
  engine: SnapRaidEngine,
  schedule: Pick<Schedule, "command" | "maxDeletedFiles" | "maxUpdatedFiles">,
  snapraidConfigPath: string
): Promise<ScheduleOutcome | null> => {
  const { maxDeletedFiles, maxUpdatedFiles } = schedule;
  if (schedule.command !== "sync" || (maxDeletedFiles == null && maxUpdatedFiles == null)) return null;

  try {
    const diff = await engine.readDiff(snapraidConfigPath);
    if (diff.failed) {
      return skipped({ skipReason: "diff_failed", error: diff.rawOutput.trim().split("\n").pop() });
    }
    if (maxDeletedFiles != null && diff.deletedFiles > maxDeletedFiles) {
      return skipped({ skipReason: "too_many_deleted", deletedFiles: diff.deletedFiles, limit: maxDeletedFiles });
    }
    if (maxUpdatedFiles != null && diff.modifiedFiles > maxUpdatedFiles) {
      return skipped({ skipReason: "too_many_updated", updatedFiles: diff.modifiedFiles, limit: maxUpdatedFiles });
    }
    return null;
  } catch (error) {
    return skipped({ skipReason: "diff_failed", error: String(error) });
  }
};

// Commands that work on the files of the disks; on an empty mount point sync drops them from parity,
// the others report every file as an error
const DISK_COMMANDS: SnapRaidCommand[] = ["sync", "scrub", "touch", "check", "fix"];

// A missing or unmounted disk stops the run, someone has to look at it first
const checkDisksGuard = async (
  engine: SnapRaidEngine,
  schedule: Schedule,
  snapraidConfigPath: string
): Promise<ScheduleOutcome | null> => {
  if (!scheduleSteps(schedule).some((step) => DISK_COMMANDS.includes(step.command))) return null;

  try {
    const { status, exitCode } = await engine.readStatus(snapraidConfigPath);
    if (exitCode === 0) rememberStatus(snapraidConfigPath, status);
    const missing = blockingIssues(status.diskIssues ?? []);
    return missing.length > 0
      ? skipped({ skipReason: "disk_missing", disks: missing.map((issue) => issue.disk) })
      : null;
  } catch (error) {
    // The run itself reports what is wrong, the check is only a safety net
    console.error(`Disk check before ${schedule.name} failed:`, error);
    return null;
  }
};

interface ScheduleStep {
  command: SnapRaidCommand;
  args: string[];
}

// A sync schedule can run touch before and scrub after the sync, the usual nightly routine
export const scheduleSteps = (schedule: Schedule): ScheduleStep[] => {
  const isSync = schedule.command === "sync";
  return [
    ...(isSync && schedule.touchBefore ? [{ command: "touch" as const, args: [] }] : []),
    { command: schedule.command, args: schedule.args || [] },
    ...(isSync && schedule.scrubAfter ? [{ command: "scrub" as const, args: schedule.scrubAfter }] : []),
  ];
};

/**
 * Overall result of the steps: the first failure, otherwise warning if any step warned
 */
export const combineResults = (results: RunResult[]): RunResult =>
  results.find((result) => !isSuccessful(result)) ??
    (results.includes("warning") ? "warning" : "ok");

// Execute scheduled command; exported for tests, the scheduler calls it one after the other
export const executeScheduledCommand = async (
  configPath: string,
  engine: SnapRaidEngine,
  onOutput: ((scheduleId: string, chunk: string) => void) | undefined,
  scheduleId: string,
  options: RunOptions = {},
): Promise<void> => {
  const { manual = false, isStopped = () => false } = options;
  const waitUntil = Date.now() + (options.maxWaitMs ?? MAX_WAIT_MS);
  let idle = await waitUntilIdle(engine, waitUntil, options);
  if (isStopped()) return;

  // Read after the wait, it may have been edited, disabled or deleted meanwhile
  const schedules = await loadSchedulesFromFile(configPath);
  const schedule = schedules.find((s) => s.id === scheduleId);
  if (!schedule || (!schedule.enabled && !manual)) return;

  const nextRun = activeJobs.get(scheduleId)?.nextRun()?.toISOString();
  const snapraidConfigPath = resolveFromBase(schedule.configPath);

  // Asked for in the UI, so no notification
  if (schedule.skipNext && !manual) {
    console.log(`Scheduled job skipped once as asked: ${schedule.name}`);
    await updateStoredSchedule(configPath, scheduleId, {
      nextRun,
      skipNext: false,
      lastOutcome: skipped({ skipReason: "skipped_once" }),
    });
    return;
  }

  const check = async (): Promise<ScheduleOutcome | null> =>
    await isReplacementInProgress(schedule.configPath)
      ? skipped({ skipReason: "recovery_in_progress" })
      : await checkDisksGuard(engine, schedule, snapraidConfigPath) ??
        await checkSyncGuard(engine, schedule, snapraidConfigPath);

  let skip = idle ? await check() : null;
  // A job started by hand during the checks: wait for it and check again, the array has changed
  while (idle && engine.currentJob()) {
    idle = await waitUntilIdle(engine, waitUntil, options);
    if (idle) skip = await check();
  }
  if (isStopped()) return;
  if (!idle) skip = skipped({ skipReason: "job_running" });
  if (skip) {
    console.warn(`Scheduled job skipped: ${schedule.name} (${skip.skipReason})`);
    await updateStoredSchedule(configPath, scheduleId, { nextRun, lastOutcome: skip });
    options.onSkipped?.(schedule);
    await notifySkipped(schedule.name, snapraidConfigPath, skip);
    return;
  }

  await updateStoredSchedule(configPath, scheduleId, {
    lastRun: new Date().toISOString(),
    nextRun,
  });

  const steps = scheduleSteps(schedule);
  const reports: RunReport[] = [];

  // Paused once for all steps, not resumed between touch, sync and scrub
  const releaseContainers = await holdContainers(
    steps.map((step) => step.command),
    (line) => onOutput?.(scheduleId, `${line}\n`),
  );
  try {
    for (const step of steps) {
      if (isStopped()) break;
      // A manual job may have started between two steps, SnapRAID would refuse to run next to it
      if (reports.length > 0 && engine.currentJob()) {
        reports.push(failedReport(step.command, "Another job started before this step"));
        break;
      }
      try {
        const { report, smart, degraded } = await engine.runJob({
          command: step.command,
          configPath: snapraidConfigPath,
          args: step.args,
          onOutput: (chunk) => onOutput?.(scheduleId, chunk),
        });
        reports.push(report);
        if (smart) {
          const disks = await withCrcBaseline(snapraidConfigPath, smart);
          await recordSmartHistory(snapraidConfigPath, disks);
          await notifySmart(snapraidConfigPath, disks, degraded);
        }
        if (!isSuccessful(report.result)) break;
      } catch (error) {
        console.error(`Scheduled job failed: ${schedule.name}:`, error);
        reports.push(failedReport(step.command, String(error)));
        break;
      }
    }
  } finally {
    await releaseContainers();
  }

  if (reports.length === 0) return; // Stopped before the first step

  const error = reports.find((report) => report.error)?.error;
  const outcome: ScheduleOutcome = {
    timestamp: new Date().toISOString(),
    result: combineResults(reports.map((report) => report.result)),
    ...(error ? { error } : {}),
    ...(steps.length > 1
      ? { steps: reports.map((report): ScheduleStepOutcome => ({ command: report.command, result: report.result })) }
      : {}),
  };
  await updateStoredSchedule(configPath, scheduleId, { lastOutcome: outcome });

  const notRun = steps.slice(reports.length).map((step) => step.command);
  await notifyRun(schedule.name, snapraidConfigPath, reports, notRun);
  await heartbeatAfterRun(reports, notRun);
};

// Time for the disks to be mounted and the other containers to start
const CATCH_UP_DELAY_MS = 5 * 60_000;
// Due again this soon, the regular run is enough
const CATCH_UP_MARGIN_MS = 60 * 60_000;

const nextRunOf = (schedule: Schedule): string | undefined => {
  try {
    return new Cron(schedule.cronExpression).nextRun()?.toISOString();
  } catch {
    return undefined;
  }
};

/**
 * Whether a run was due while the backend was off and should be made up for. The stored next run is
 * moved on by each run, so it only lies in the past when that run never came.
 */
export const isMissed = (schedule: Schedule, now = Date.now()): boolean => {
  if (!schedule.enabled || !schedule.catchUp || !schedule.nextRun) return false;
  const due = Date.parse(schedule.nextRun);
  // Edited after it was due, by a version that did not move it on
  if (due >= now || due < Date.parse(schedule.updatedAt)) return false;
  const next = nextRunOf(schedule);
  return !next || Date.parse(next) - now > CATCH_UP_MARGIN_MS;
};

// Start cron job for schedule
const startCronJob = (schedule: Schedule, run: () => void): void => {
  // Stop existing job if any
  stopCronJob(schedule.id);

  try {
    const job = new Cron(schedule.cronExpression, run);

    activeJobs.set(schedule.id, job);
  } catch (error) {
    console.error(`Failed to start schedule ${schedule.id}:`, error);
  }
};

// Stop cron job
const stopCronJob = (scheduleId: string): void => {
  const job = activeJobs.get(scheduleId);
  if (job) {
    job.stop();
    activeJobs.delete(scheduleId);
  }
};

// Stop all jobs
const stopAllJobs = (): void => {
  activeJobs.forEach((job) => job.stop());
  activeJobs.clear();
};

// Public API factory
export const createScheduler = (
  configPath: string,
  engine: SnapRaidEngine,
  { catchUpDelayMs = CATCH_UP_DELAY_MS, onSkipped }: { catchUpDelayMs?: number } & Pick<RunOptions, "onSkipped"> = {},
) => {
  let catchUpTimer: ReturnType<typeof setTimeout> | undefined;
  let outputCallback: ((scheduleId: string, chunk: string) => void) | undefined;
  let stopped = false;
  // Schedules waiting or running, and the end of the last of them
  const queued = new Set<string>();
  let queue: Promise<void> = Promise.resolve();

  /**
   * Run a schedule after the ones before it, so two at the same time both run. Null when it is in
   * the queue already, e.g. an hourly one behind a long scrub.
   */
  const enqueue = (id: string, options: RunOptions = {}): Promise<void> | null => {
    if (stopped || queued.has(id)) return null;
    queued.add(id);
    const run = queue
      .then(() =>
        stopped
          ? undefined
          : executeScheduledCommand(configPath, engine, outputCallback, id, { ...options, onSkipped, isStopped: () => stopped })
      )
      .catch((error) => console.error(`Schedule ${id} run failed:`, error))
      .finally(() => {
        queued.delete(id);
      });
    queue = run;
    return run;
  };

  const start = (schedule: Schedule) =>
    startCronJob(schedule, () => {
      if (!enqueue(schedule.id)) console.warn(`Schedule ${schedule.name} is still waiting or running, not started again`);
    });

  return {
    setOutputCallback: (callback: (scheduleId: string, chunk: string) => void) => {
      outputCallback = callback;
    },

    loadSchedules: async (): Promise<void> => {
      const schedules = await loadSchedulesFromFile(configPath);
      
      schedules
        .filter((schedule) => schedule.enabled)
        .forEach((schedule) => start(schedule));

      const missed = schedules.filter((schedule) => isMissed(schedule));
      if (missed.length === 0) return;
      console.log(`Missed while SnapRAID UI was off, runs soon: ${missed.map((schedule) => schedule.name).join(", ")}`);
      catchUpTimer = setTimeout(() => missed.forEach((schedule) => enqueue(schedule.id)), catchUpDelayMs);
    },

    // Schedules replaced on disk, e.g. by restoring a backup
    reloadSchedules: async (): Promise<void> => {
      stopAllJobs();
      clearTimeout(catchUpTimer);
      // The backup may be old, what was due since then is nothing to catch up on
      const schedules = await changeSchedules(configPath, (stored) => {
        const schedules = stored.map((schedule) => ({ ...schedule, nextRun: nextRunOf(schedule) }));
        return { schedules, result: schedules };
      });
      schedules
        .filter((schedule) => schedule.enabled)
        .forEach((schedule) => start(schedule));
    },

    getSchedules: (): Promise<Schedule[]> => 
      loadSchedulesFromFile(configPath),

    /**
     * Run a schedule once, now, with the same checks as a timed run; also a disabled one.
     * Resolves once it started, `done` when it finished.
     */
    runNow: async (id: string): Promise<{ done: Promise<void> }> => {
      const schedules = await loadSchedulesFromFile(configPath);
      if (!schedules.some((s) => s.id === id)) throw new Error(msg("server_error_schedule_not_found"));
      if (engine.currentJob()) throw new Error(msg("server_error_job_running"));
      // Another schedule may still be at its checks, with no job yet
      const done = queued.size === 0 ? enqueue(id, { manual: true }) : null;
      if (!done) throw new Error(msg("server_error_job_running"));
      return { done };
    },

    getSchedule: async (id: string): Promise<Schedule | undefined> => {
      const schedules = await loadSchedulesFromFile(configPath);
      return schedules.find((s) => s.id === id);
    },

    createSchedule: async (
      input: Omit<Schedule, "id" | "createdAt" | "updatedAt" | "lastRun" | "nextRun">
    ): Promise<Schedule> => {
      const newSchedule = createNewSchedule(input);
      await changeSchedules(configPath, (schedules) => ({
        schedules: [...schedules, newSchedule],
        result: undefined,
      }));

      if (newSchedule.enabled) {
        start(newSchedule);
      }

      return newSchedule;
    },

    updateSchedule: async (
      id: string,
      updates: Partial<Omit<Schedule, "id" | "createdAt">>
    ): Promise<Schedule> => {
      const { updated, wasEnabled } = await changeSchedules(configPath, (schedules) => {
        const existing = schedules.find((s) => s.id === id);
        if (!existing) throw new Error(msg("server_error_schedule_not_found"));
        const updated = mergeScheduleUpdates(existing, updates);
        return {
          schedules: schedules.map((s) => (s.id === id ? updated : s)),
          result: { updated, wasEnabled: existing.enabled },
        };
      });

      const shouldRestart =
        updated.enabled &&
        (updates.cronExpression || updates.command || updates.configPath);

      if (wasEnabled && !updated.enabled) {
        stopCronJob(id);
      } else if (!wasEnabled && updated.enabled) {
        start(updated);
      } else if (shouldRestart) {
        stopCronJob(id);
        start(updated);
      }

      return updated;
    },

    deleteSchedule: async (id: string): Promise<void> => {
      await changeSchedules(configPath, (schedules) => {
        if (!schedules.some((s) => s.id === id)) throw new Error(msg("server_error_schedule_not_found"));
        return { schedules: schedules.filter((s) => s.id !== id), result: undefined };
      });
      stopCronJob(id);
    },

    /**
     * Start nothing more, before the backend exits; resolved once the run in progress is recorded
     */
    stopAll: (): Promise<void> => {
      stopped = true;
      clearTimeout(catchUpTimer);
      stopAllJobs();
      return queue;
    },

    getNextRuns: (): Map<string, Date | null> => {
      const nextRuns = new Map<string, Date | null>();
      activeJobs.forEach((job, id) => {
        nextRuns.set(id, job.nextRun());
      });
      return nextRuns;
    },
  };
};

export type Scheduler = ReturnType<typeof createScheduler>;
