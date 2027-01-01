import { Hono } from "hono";
import { parseSnapRaidConfig } from "../config/config-parser.ts";
import { createSnapRaidRunner } from "../snapraid/snapraid-runner.ts";
import type { LogManager } from "../snapraid/log-manager.ts";
import { type LastRun, type RestoreFile, type ScheduleOutcome, SNAPRAID_COMMANDS, type SnapRaidCommand } from "@shared/types.ts";
import { snapraidCommand, resolveFromBase } from "../config/config.ts";
import {diskManagementRoutes} from "./disk-management.ts";
import { DiskRemovalError, ensureEmptyDir, finalizeDataDiskRemoval, prepareDataDiskRemoval } from "../disks/disk-removal.ts";
import {configOperationsRoutes} from "./config-operations.ts";
import {hardwareRoutes} from "./hardware.ts";
import { setReportsRunner, reportsRoutes } from "./reports.ts";
import { getUsageHistory, recordUsage } from "../snapraid/usage-history.ts";
import { rememberStatus } from "../snapraid/status-cache.ts";
import { parseStatusOutput } from "../parsers/status-parser.ts";
import { parseCheckOutput } from "../parsers/check-parser.ts";
import { createDiskReplacementRoutes } from "./disk-replacement.ts";
import { getActiveReplacement } from "../disks/disk-replacement.ts";
import { notifyManualRun, notifySkipped } from "../notifications/notification-events.ts";
import { checkSyncGuard } from "../schedule/scheduler.ts";
import { isSuccessful } from "../snapraid/run-report.ts";
import { MAX_RESTORE_FILES, restoreFiles } from "../snapraid/recovery.ts";
import { findDiskIssues } from "../disks/disk-check.ts";
import { msg } from "@shared/i18n.ts";
import { EngineBusyError, getEngine, type JobOutcome } from "../engine/engine.ts";
import { readFile } from "node:fs/promises";
import { writeConfigFile } from "../config/config-file.ts";
import { remove } from "../system/fs.ts";
import { runCommand } from "../system/command.ts";
import { nothingToSyncSince } from "../snapraid/diff-check.ts";

const snapraid = new Hono();

const runner = createSnapRaidRunner();
const commandHistory: JobOutcome[] = [];
const MAX_HISTORY = 50;

// Broadcast function will be injected
const state = {
  broadcastFn: (() => {}) as (message: unknown) => void,
  logManager: null as LogManager | null,
};

export const setBroadcast = (fn: (message: unknown) => void): void => {
  state.broadcastFn = fn;
};

export const setSnapraidLogManager = (logManager: LogManager): void => {
  state.logManager = logManager;
};

// Initialize runner for reports module
setReportsRunner(runner);

// Mount sub-routes
snapraid.route("/", diskManagementRoutes);
snapraid.route("/", configOperationsRoutes);
snapraid.route("/", hardwareRoutes);
snapraid.route("/", reportsRoutes);
snapraid.route("/", createDiskReplacementRoutes({
  startJob: (...args) => startJob(...args),
  isBusy: () => !!getEngine().currentJob(),
}));

// Manually started commands worth a notification, when enabled in the settings
const NOTIFIED_MANUAL_COMMANDS: SnapRaidCommand[] = ["sync", "scrub", "fix", "check"];

// GET /api/snapraid/parse - Parse SnapRAID config
snapraid.get("/parse", async (c) => {
  const relativePath = c.req.query("path");
  
  if (!relativePath) {
    return c.json({ error: "Missing path parameter" }, 400);
  }

  const configPath = resolveFromBase(relativePath);

  try {
    const parsed = await parseSnapRaidConfig(configPath);
    return c.json(parsed);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/snapraid/current-job - Get current running job
snapraid.get("/current-job", (c) => {
  return c.json(getEngine().currentJob());
});

// GET /api/snapraid/last-job - Outcome of the last finished job, for clients that missed its completion
snapraid.get("/last-job", (c) => {
  return c.json(getEngine().lastJob());
});

// POST /api/snapraid/abort - Abort the running job
snapraid.post("/abort", (c) => {
  const currentJob = getEngine().currentJob();
  if (!currentJob) {
    return c.json({ error: msg("server_error_no_job") }, 404);
  }

  const aborted = getEngine().abortJob(currentJob.processId);
  return c.json({ success: aborted });
});

// A sync that succeeded later shows that what stopped the scrub is solved
const settledBySync = (scrub: LastRun | null, sync: LastRun | null): LastRun | null =>
  scrub && sync && isSuccessful(sync.result) && sync.timestamp > scrub.timestamp
    ? { ...scrub, forceOption: undefined }
    : scrub;

// GET /api/snapraid/last-runs - Last sync, scrub and fix of a config
snapraid.get("/last-runs", async (c) => {
  const relativePath = c.req.query("path");

  if (!relativePath) {
    return c.json({ error: "Missing path parameter" }, 400);
  }
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  const configPath = resolveFromBase(relativePath);
  const job = getEngine().currentJob();
  const runningLog = job?.configPath === configPath ? job.logFile : undefined;

  try {
    // snapraid-daemon keeps its own task history, its runs are not in the UI's logs
    const fromEngine = await getEngine().readLastRuns(configPath);
    const runs = fromEngine ?? {
      sync: await state.logManager.findLastRun("sync", configPath, runningLog),
      scrub: await state.logManager.findLastRun("scrub", configPath, runningLog),
      check: undefined,
    };
    const { sync, check } = runs;
    // The daemon settles this from its whole history
    const scrub = fromEngine ? runs.scrub : settledBySync(runs.scrub, sync);
    // Restored something once, for the dashboard's checklist
    const fix = await state.logManager.findLastRun("fix", configPath, runningLog);
    const nothingToSync = await nothingToSyncSince(configPath, sync?.timestamp);
    return c.json({ sync, scrub, check, fix, nothingToSync });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/snapraid/check-report - Files the last check of a config found, read from its log.
// check reads the whole array and runs as a job, so the report comes afterwards
snapraid.get("/check-report", async (c) => {
  const relativePath = c.req.query("path");

  if (!relativePath) {
    return c.json({ error: "Missing path parameter" }, 400);
  }
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  try {
    const lastRun = await state.logManager.findLastRun("check", resolveFromBase(relativePath));
    if (!lastRun) {
      return c.json({ error: msg("server_error_no_check_yet") }, 404);
    }
    const log = await state.logManager.readLog(lastRun.logFile);
    return c.json({
      ...parseCheckOutput(log),
      timestamp: lastRun.timestamp,
      rawOutput: "",
    });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

/**
 * Run a command in the background, streaming output and result via WebSocket.
 * Resolves with the outcome once it finished, null when it could not run.
 */
const startJob = (
  command: SnapRaidCommand,
  configPath: string,
  args: string[],
  afterRun?: (outcome: JobOutcome) => Promise<void>,
): Promise<JobOutcome | null> =>
  (async () => {
    const engine = getEngine();
    try {
      const outcome = await engine.runJob({
        command,
        configPath,
        args,
        onOutput: (chunk) => {
          state.broadcastFn({
            type: "output",
            command,
            chunk,
            timestamp: new Date().toISOString(),
          });
        },
        afterRun,
      });
      const result = outcome.output;

      // Add to history
      commandHistory.unshift(outcome);
      if (commandHistory.length > MAX_HISTORY) {
        commandHistory.pop();
      }

      // Send completion message
      state.broadcastFn({
        type: "complete",
        command,
        processId: engine.lastJob()?.processId,
        forceOption: engine.lastJob()?.forceOption,
        exitCode: result.exitCode,
        aborted: result.aborted,
        timestamp: result.timestamp,
      });

      if (NOTIFIED_MANUAL_COMMANDS.includes(command)) {
        await notifyManualRun(configPath, outcome.report);
      }

      // Parse status if it was a status or diff command
      if (command === "status" || command === "diff") {
        const log = outcome.report.log;
        const status = { ...parseStatusOutput(log, result.output), diskIssues: await findDiskIssues(log) };
        state.broadcastFn({
          type: "status",
          status,
        });
      }
      return outcome;
    } catch (error) {
      // Another job got in first: nothing of this one ran, an error would end the other one in the UI
      if (error instanceof EngineBusyError) {
        console.warn(`${command} not started: ${error.message}`);
        return null;
      }
      state.broadcastFn({
        type: "error",
        command,
        processId: engine.lastJob()?.processId,
        error: String(error),
        timestamp: new Date().toISOString(),
      });
      return null;
    }
  })();

/**
 * Repair the blocks scrub marked as bad from parity (`fix -e`), then check them again
 * (`scrub -p bad`), which clears them once they are good. The scrub only runs after a
 * successful fix and when no other job started in between.
 */
export const heal = async (
  configPath: string,
  run: (command: SnapRaidCommand, args: string[]) => Promise<JobOutcome | null>,
  isBusy: () => boolean,
): Promise<SnapRaidCommand[]> => {
  const fix = await run("fix", ["-e"]);
  if (!fix || !isSuccessful(fix.report.result) || isBusy()) return ["fix"];
  await run("scrub", ["-p", "bad"]);
  return ["fix", "scrub"];
};

// POST /api/snapraid/restore - Bring files back as they were at the last sync: { configPath, files }
// with files as [{disk, path}] from the diff; one fix per disk, one after the other
snapraid.post("/restore", async (c) => {
  const { configPath: relativePath, files } = await c.req.json<{ configPath?: string; files?: RestoreFile[] }>();
  if (!relativePath || !Array.isArray(files) || files.length === 0) {
    return c.json({ error: "Missing configPath or files" }, 400);
  }
  if (files.some((file) => typeof file?.disk !== "string" || typeof file?.path !== "string" || !file.disk || !file.path)) {
    return c.json({ error: "Each file needs a disk and a path" }, 400);
  }
  if (files.length > MAX_RESTORE_FILES) {
    return c.json({ error: msg("server_error_restore_too_many", { max: MAX_RESTORE_FILES }) }, 400);
  }
  if (getEngine().currentJob()) {
    return c.json({ error: msg("server_error_job_running") }, 409);
  }

  const configPath = resolveFromBase(relativePath);
  restoreFiles(files, (command, args) => startJob(command, configPath, args), () => !!getEngine().currentJob())
    .catch((error) => console.error("Restore failed:", error));
  return c.json({ success: true }, 202);
});

// POST /api/snapraid/heal - fix -e, then scrub -p bad, one after the other
snapraid.post("/heal", async (c) => {
  const { configPath: relativePath } = await c.req.json<{ configPath?: string }>();
  if (!relativePath) {
    return c.json({ error: "Missing configPath" }, 400);
  }
  if (getEngine().currentJob()) {
    return c.json({ error: msg("server_error_job_running") }, 409);
  }

  const configPath = resolveFromBase(relativePath);
  heal(configPath, (command, args) => startJob(command, configPath, args), () => !!getEngine().currentJob())
    .catch((error) => console.error("Heal failed:", error));
  return c.json({ success: true }, 202);
});

// Limits of the sync guard for syncs started from outside the UI, e.g. Home Assistant's button;
// the defaults of a new schedule. Nobody looks at a preview there.
const EXTERNAL_SYNC_GUARD = { command: "sync" as const, maxDeletedFiles: 50, maxUpdatedFiles: 100 };

const checkExternalSync = async (configPath: string): Promise<ScheduleOutcome | null> => {
  const skip = await getActiveReplacement(configPath) ? null : await checkSyncGuard(getEngine(), EXTERNAL_SYNC_GUARD, configPath);
  // Asked after the guard's diff, a replacement may have started meanwhile
  return await getActiveReplacement(configPath)
    ? { timestamp: new Date().toISOString(), result: "skipped", skipReason: "recovery_in_progress" }
    : skip;
};

/**
 * Start sync or scrub for an outside caller. A sync waits for a disk replacement and goes through
 * the sync guard first; when one stops it, a "skipped" notification says why. Throws when the job
 * can't start.
 */
export const startExternalJob = async (configPath: string, command: "sync" | "scrub", label: string): Promise<void> => {
  const engine = getEngine();
  if (engine.currentJob()) throw new Error("Another job is running");
  if (command === "sync") {
    const skip = await checkExternalSync(configPath);
    if (skip) {
      await notifySkipped(label, configPath, skip);
      throw new Error(`Sync skipped: ${skip.skipReason}`);
    }
    if (engine.currentJob()) throw new Error("Another job is running");
  }
  void startJob(command, configPath, []);
};

// POST /api/snapraid/execute - Execute SnapRAID command
snapraid.post("/execute", async (c) => {
  const { command, configPath: relativePath, args = [] } = await c.req.json<{ command?: SnapRaidCommand; configPath?: string; args?: string[] }>();

  if (!command || !relativePath) {
    return c.json({ error: "Missing command or configPath" }, 400);
  }
  if (!SNAPRAID_COMMANDS.includes(command)) {
    return c.json({ error: `Unknown command: ${command}` }, 400);
  }
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== "string")) {
    return c.json({ error: "args must be a list of strings" }, 400);
  }

  if (getEngine().currentJob()) {
    return c.json({ error: msg("server_error_job_running") }, 409);
  }

  const configPath = resolveFromBase(relativePath);
  const replacement = command === "sync" ? await getActiveReplacement(configPath) : null;
  if (replacement) {
    return c.json({ error: msg("server_error_sync_during_replacement", { disk: replacement.diskName }) }, 409);
  }

  startJob(command, configPath, args);
  return c.json({ success: true, message: "Command started" });
});

// POST /api/snapraid/remove-data-disk - Remove a data disk the way the SnapRAID FAQ describes:
// point it to an empty directory, `sync -E`, then drop it from the config once the sync succeeded
snapraid.post("/remove-data-disk", async (c) => {
  const { configPath: relativePath, diskName } = await c.req.json<{ configPath?: string; diskName?: string }>();

  if (!relativePath || !diskName) {
    return c.json({ error: "Missing configPath or diskName" }, 400);
  }

  if (getEngine().currentJob()) {
    return c.json({ error: msg("server_error_job_running") }, 409);
  }

  const configPath = resolveFromBase(relativePath);
  // Its sync -E would drop the files not restored yet, too
  const replacement = await getActiveReplacement(configPath);
  if (replacement) {
    return c.json({ error: msg("server_error_sync_during_replacement", { disk: replacement.diskName }) }, 409);
  }

  try {
    const { config, emptyDir } = prepareDataDiskRemoval(await readFile(configPath, "utf8"), diskName);
    await ensureEmptyDir(emptyDir);
    await writeConfigFile(configPath, config);

    // A failed or aborted sync leaves the disk pending, the wizard can retry it
    startJob("sync", configPath, ["-E"], async ({ output }) => {
      if (output.exitCode !== 0 || output.aborted) return;
      const current = await readFile(configPath, "utf8");
      await writeConfigFile(configPath, finalizeDataDiskRemoval(current, diskName));
      await remove(emptyDir).catch(() => {});
    });

    return c.json({ success: true, config: await parseSnapRaidConfig(configPath) });
  } catch (error) {
    if (error instanceof DiskRemovalError) {
      return c.json({ error: error.message }, 400);
    }
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/history - Get command history
snapraid.get("/history", (c) => {
  return c.json(commandHistory.map((outcome) => outcome.output));
});

// GET /api/snapraid/status - Get parsed status from last status command or execute new one
snapraid.get("/status", async (c) => {
  const relativePath = c.req.query("path");
  
  // If no config path provided, try to get from last status in history
  if (!relativePath) {
    const lastStatus = commandHistory.find((outcome) => outcome.report.command === "status");
    
    if (!lastStatus) {
      return c.json({ error: "No status command found in history. Please provide 'path' query parameter to execute status." }, 400);
    }

    const parsedStatus = parseStatusOutput(lastStatus.report.log, lastStatus.output.output);
    return c.json({
      status: parsedStatus,
      timestamp: lastStatus.output.timestamp,
      exitCode: lastStatus.output.exitCode,
    });
  }

  try {
    const configPath = resolveFromBase(relativePath);
    const { status, exitCode } = await getEngine().readStatus(configPath);
    if (exitCode === 0) {
      await recordUsage(configPath, status);
      rememberStatus(configPath, status);
    }

    return c.json({
      status,
      timestamp: new Date().toISOString(),
      exitCode,
    });
  } catch (error) {
    // A running job or another SnapRAID process holds the lock
    if (error instanceof EngineBusyError) {
      const key = error.reason === "job" ? "server_error_snapraid_busy" : "server_error_snapraid_in_use";
      return c.json({ error: msg(key), busy: true }, 409);
    }
    return c.json({ error: String(error) }, 500);
  }
});


// GET /api/snapraid/usage-history - Daily usage of the array, recorded on each status read
snapraid.get("/usage-history", async (c) => {
  const relativePath = c.req.query("path");

  if (!relativePath) {
    return c.json({ error: "Missing path parameter" }, 400);
  }

  try {
    return c.json(await getUsageHistory(resolveFromBase(relativePath)));
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// POST /api/snapraid/validate - Validate SnapRAID config
snapraid.post("/validate", async (c) => {
  const { configPath: relativePath } = await c.req.json<{ configPath?: string }>();

  if (!relativePath) {
    return c.json({ error: "Missing configPath" }, 400);
  }

  try {
    const configPath = resolveFromBase(relativePath);
    // Run snapraid status to validate the config
    // We only care about whether it succeeds or fails, not the actual status output
    const { code, stderr } = await runCommand(snapraidCommand(["-c", configPath, "status"]));
    const errorOutput = new TextDecoder().decode(stderr);

    return c.json({
      valid: code === 0,
      exitCode: code,
      output: code === 0 ? "Configuration is valid!" : errorOutput,
    });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

export { snapraid as snapraidRoutes };
