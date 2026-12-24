import type { SnapRaidCommand, CommandOutput, RunningJob, FinishedJob, JobProgress } from "@shared/types.ts";
import { detectForceOption } from "@shared/force-option.ts";
import type { LogManager } from "../snapraid/log-manager.ts";
import { basename } from "node:path";
import type { Subprocess } from "bun";
import { snapraidCommand } from "../config/config.ts";
import { runCommand } from "../system/command.ts";
import { parseRunPos } from "../parsers/progress-parser.ts";
import { createLogTail } from "./log-tail.ts";
import { holdContainers } from "../system/container-pause.ts";
import { EngineBusyError } from "../engine/engine.ts";

// A running SnapRAID with its output piped
type SnapraidProcess = Subprocess<"inherit", "pipe", "pipe">;

/**
 * Global state for command executor
 */
const state = {
  processes: new Map<string, SnapraidProcess>(),
  abortRequested: new Set<string>(),
  currentJob: null as RunningJob | null,
  // Tail of the running job's output, replayed to clients that connect while it runs
  currentOutput: "",
  lastJob: null as FinishedJob | null,
  logManager: null as LogManager | null,
  stopping: false, // The backend is about to exit, no new jobs
  onProgress: null as ((job: RunningJob, progress: JobProgress) => void) | null,
};

// Commands that report their progress in the log; `--gui` makes SnapRAID write it there
// (`run:pos` tags) instead of drawing a progress bar on the console
const PROGRESS_COMMANDS: SnapRaidCommand[] = ["sync", "scrub", "check", "fix"];
const PROGRESS_POLL_MS = 1000;

/**
 * Called with each new progress of the running job, e.g. to broadcast it
 */
export const setProgressListener = (listener: (job: RunningJob, progress: JobProgress) => void): void => {
  state.onProgress = listener;
};

/**
 * Follow the log of a running job and publish its progress until stopped
 */
const watchProgress = (processId: string, logPath: string): (() => Promise<void>) => {
  const readNew = createLogTail(logPath);
  const poll = async () => {
    const progress = parseRunPos(await readNew());
    const job = state.currentJob;
    if (!progress || job?.processId !== processId) return;
    state.currentJob = { ...job, progress };
    state.onProgress?.(state.currentJob, progress);
  };
  let running = poll();
  const timer = setInterval(() => {
    running = running.then(poll).catch(() => {});
  }, PROGRESS_POLL_MS);
  return async () => {
    clearInterval(timer);
    await running.catch(() => {});
  };
};

// Enough for the console and the progress bar, SnapRAID rewrites its progress line over and over
const MAX_BUFFERED_OUTPUT = 64 * 1024;

const bufferOutput = (chunk: string): void => {
  state.currentOutput = (state.currentOutput + chunk).slice(-MAX_BUFFERED_OUTPUT);
};

/**
 * Prepare log path and ensure directory exists
 */
const prepareLogPath = async (command: SnapRaidCommand): Promise<string> => {
  if (!state.logManager) throw new Error("Log manager not configured");
  await state.logManager.ensureLogDirectory();
  return state.logManager.getLogPath(command);
};

/**
 * Build command arguments functionally
 */
const buildCommandArgs = (
  command: SnapRaidCommand,
  configPath: string,
  additionalArgs: string[],
  logPath?: string
): string[] => {
  const baseArgs = [command, "-c", configPath];
  const logArgs = logPath ? ["-l", logPath, ...(PROGRESS_COMMANDS.includes(command) ? ["--gui"] : [])] : [];
  return [...baseArgs, ...logArgs, ...additionalArgs];
};

/**
 * Create stream reader
 */
const createStreamReader = (
  stream: AsyncIterable<Uint8Array>,
  onOutput: (chunk: string) => void
) => async (): Promise<string> => {
  // One decoder per stream, in streaming mode, so characters split across chunks stay intact
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  for await (const value of stream) {
    const chunk = decoder.decode(value, { stream: true });
    chunks.push(chunk);
    onOutput(chunk);
  }
  const rest = decoder.decode();
  if (rest) {
    chunks.push(rest);
    onOutput(rest);
  }
  return chunks.join("");
};

/**
 * Read both stdout and stderr streams
 */
const readProcessStreams = async (
  process: SnapraidProcess,
  onOutput: (chunk: string) => void
): Promise<string> => {
  const [stdoutContent, stderrContent] = await Promise.all([
    createStreamReader(process.stdout, onOutput)(),
    createStreamReader(process.stderr, onOutput)(),
  ]);
  return stdoutContent + stderrContent;
};

/**
 * Cleanup after process completion
 */
const cleanupProcess = (processId: string, outcome: Omit<FinishedJob, "finishedAt">): void => {
  state.processes.delete(processId);
  state.abortRequested.delete(processId);
  state.lastJob = { ...outcome, finishedAt: new Date().toISOString() };
  if (state.currentJob?.processId === processId) {
    state.currentJob = null;
    state.currentOutput = "";
  }
};

/**
 * Execute a SnapRAID command and stream output
 */
export const executeCommand = async (
  command: SnapRaidCommand,
  configPath: string,
  onOutput: (chunk: string) => void,
  additionalArgs: string[] = [],
  afterRun?: (result: CommandOutput) => Promise<void>
): Promise<CommandOutput> => {
  const processId = `${command}-${Date.now()}`;
  const timestamp = new Date().toISOString();

  // Taken before the first await, so of two requests at the same moment only one gets it
  if (state.currentJob || state.stopping) throw new EngineBusyError("job");
  state.currentJob = { command, configPath, startTime: timestamp, processId };
  state.currentOutput = "";

  // Also a failure before the process runs ends up as the last job, so clients learn about it
  try {
    const logPath = state.logManager ? await prepareLogPath(command) : undefined;
    const args = buildCommandArgs(command, configPath, additionalArgs, logPath);

    if (logPath) state.currentJob = { ...state.currentJob, logFile: basename(logPath) };

    const emit = (chunk: string) => {
      bufferOutput(chunk);
      onOutput(chunk);
    };
    // Containers that write to the array are paused while SnapRAID reads it, if set up
    const releaseContainers = await holdContainers([command], (line) => emit(`${line}\n`));

    const { fullOutput, status } = await (async () => {
      try {
        // Asked to stop before SnapRAID started, e.g. while the containers were being paused
        if (state.abortRequested.has(processId)) return { fullOutput: "", status: { code: null } };
        const process = Bun.spawn(snapraidCommand(args), { stdin: "inherit", stdout: "pipe", stderr: "pipe" });
        state.processes.set(processId, process);
        const stopWatching = logPath && PROGRESS_COMMANDS.includes(command)
          ? watchProgress(processId, logPath)
          : async () => {};

        const fullOutput = await readProcessStreams(process, emit).finally(stopWatching);
        return { fullOutput, status: { code: await process.exited } };
      } finally {
        await releaseContainers();
      }
    })();
    const aborted = state.abortRequested.has(processId);
    const result = {
      command: `snapraid ${args.join(" ")}`,
      output: fullOutput,
      timestamp,
      exitCode: status.code,
      logPath,
      aborted,
    };
    // Still counts as the current job, so nothing else starts before the follow-up is done
    await afterRun?.(result);
    cleanupProcess(processId, {
      command,
      processId,
      exitCode: status.code,
      aborted,
      forceOption: status.code !== 0 && !aborted ? detectForceOption(fullOutput) : undefined,
    });

    return result;
  } catch (error) {
    cleanupProcess(processId, { command, processId, exitCode: null, aborted: false, error: String(error) });
    throw error;
  }
};

/**
 * Abort a running command.
 * SnapRAID handles SIGINT like Ctrl+C: it stops at the next block and saves its state,
 * so the job stays current until the process has actually exited.
 */
export const abortCommand = (processId: string): boolean => {
  if (state.currentJob?.processId !== processId) return false;

  state.processes.get(processId)?.kill("SIGINT");
  state.abortRequested.add(processId);
  state.currentJob = { ...state.currentJob, aborting: true };
  return true;
};

/**
 * Before the backend exits: start no more jobs and stop the running one, resolved once SnapRAID has
 * saved its state and the follow-up (e.g. resuming containers) is done
 */
export const stopJobs = async (): Promise<void> => {
  state.stopping = true;
  if (state.currentJob) abortCommand(state.currentJob.processId);
  while (state.currentJob) await new Promise((resolve) => setTimeout(resolve, 100));
};

/**
 * Get current running job
 */
export const getCurrentJob = (): RunningJob | null => {
  return state.currentJob;
};

/**
 * Output of the running job so far (its tail)
 */
export const getCurrentOutput = (): string => {
  return state.currentOutput;
};

/**
 * Outcome of the last finished job
 */
export const getLastJob = (): FinishedJob | null => {
  return state.lastJob;
};

/**
 * Exit code of the device commands (probe, smart, devices, up, down) since SnapRAID 15 when they
 * ran through, but a filesystem of the array runs degraded with a missing device (btrfs,
 * bcachefs, mdadm). The output is complete.
 */
export const EXIT_DEGRADED = 3;

/**
 * A device command ran through, degraded filesystem or not
 */
export const deviceCommandSucceeded = (code: number): boolean => code === 0 || code === EXIT_DEGRADED;

/**
 * Execute snapraid command with given args (non-streaming)
 */
export const executeSnapraidCommand = async (
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number }> => {
  const { stdout, stderr, code } = await runCommand(snapraidCommand(args));
  const decoder = new TextDecoder();

  return {
    stdout: decoder.decode(stdout),
    stderr: decoder.decode(stderr),
    code,
  };
};

/**
 * Set log manager
 */
export const setLogManager = (logManager_: LogManager): void => {
  state.logManager = logManager_;
};



