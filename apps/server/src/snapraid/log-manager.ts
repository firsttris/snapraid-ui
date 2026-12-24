import type { Stats } from "node:fs";
import { mkdir, readdir, readFile, stat as statFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { SnapRaidCommand, LogFile, LastRun, RunResult } from "@shared/types.ts";
import { detectForceOption } from "@shared/force-option.ts";
import { parseRunResult } from "@shared/run-result.ts";
import { isAlreadyExists, isNotFound, remove } from "../system/fs.ts";

export interface LogManager {
  ensureLogDirectory(): Promise<void>;
  getLogPath(command: SnapRaidCommand): string;
  listLogs(): Promise<LogFile[]>;
  findLastRun(command: SnapRaidCommand, configPath: string, skipLogFile?: string): Promise<LastRun | null>;
  readLog(filename: string): Promise<string>;
  rotateLogs(maxFiles: number, maxAge: number): Promise<number>;
  deleteLog(filename: string): Promise<void>;
}

/**
 * Parse timestamp from log filename parts
 */
const parseLogTimestamp = (dateStr: string, timeStr: string): string => {
  const year = parseInt(dateStr.slice(0, 4));
  const month = parseInt(dateStr.slice(4, 6)) - 1;
  const day = parseInt(dateStr.slice(6, 8));
  const hour = parseInt(timeStr.slice(0, 2));
  const minute = parseInt(timeStr.slice(2, 4));
  const second = parseInt(timeStr.slice(4, 6));
  // getLogPath writes the filename in UTC
  return new Date(Date.UTC(year, month, day, hour, minute, second)).toISOString();
};

export { parseRunResult };

const KEEP_NEWEST: SnapRaidCommand[] = ["sync", "scrub", "check", "fix"];

const LOG_NAME = /^([\w-]+)-(\d{8})-(\d{6})\.log$/;

export const createLogManager = (logDirectory: string): LogManager => {
  // Outcome and config of each log, read once per file version; the list is reloaded often
  const summaryCache = new Map<string, { key: string; result: RunResult; configPath?: string }>();

  const readLogSummary = async (path: string, stat: Stats) => {
    const key = `${stat.mtime.getTime()}:${stat.size}`;
    const cached = summaryCache.get(path);
    if (cached?.key === key) return cached;
    try {
      const content = await readFile(path, "utf8");
      const summary = {
        key,
        result: parseRunResult(content),
        configPath: content.match(/^conf:file:(.*)$/m)?.[1],
      };
      summaryCache.set(path, summary);
      return summary;
    } catch {
      return undefined;
    }
  };

  /**
   * Ensure log directory exists
   */
  const ensureLogDirectory = async (): Promise<void> => {
    try {
      await mkdir(logDirectory, { recursive: true });
    } catch (error) {
      if (!isAlreadyExists(error)) {
        throw error;
      }
    }
  };

  /**
   * Generate log file path for a command
   * Format: <command>-YYYYMMDD-HHMMSS.log
   */
  const getLogPath = (command: SnapRaidCommand): string => {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const timeStr = now.toISOString().slice(11, 19).replace(/:/g, "");
    const filename = `${command}-${dateStr}-${timeStr}.log`;
    return join(logDirectory, filename);
  };

  /**
   * List all log files
   */
  const listLogs = async (): Promise<LogFile[]> => {
    try {
      const entries: Array<{ name: string; path: string }> = [];
      for (const entry of await readdir(logDirectory, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith(".log")) {
          entries.push({ name: entry.name, path: resolve(logDirectory, entry.name) });
        }
      }

      const logs = await Promise.all(
        entries.map(async ({ name: filename, path }): Promise<LogFile | null> => {
          const stat = await statFile(path);
          const match = filename.match(LOG_NAME);
          
          if (!match) return null;
          
          const [, command, dateStr, timeStr] = match;
          const timestamp = parseLogTimestamp(dateStr, timeStr);
          const summary = await readLogSummary(path, stat);

          return {
            filename,
            path,
            command: command as SnapRaidCommand,
            timestamp,
            size: stat.size,
            modified: stat.mtime.toISOString(),
            result: summary?.result,
            configPath: summary?.configPath,
          };
        })
      );

      const listed = new Set(entries.map((entry) => entry.path));
      for (const path of summaryCache.keys()) {
        if (!listed.has(path)) summaryCache.delete(path);
      }

      return logs
        .filter((log): log is LogFile => log !== null)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } catch (error) {
      if (isNotFound(error)) {
        return [];
      }
      throw error;
    }
  };

  /**
   * Find the newest run of a command for a config, using the `conf:file` tag of each log.
   * `skipLogFile` is the log of a job still running, it would read as incomplete.
   */
  const findLastRun = async (
    command: SnapRaidCommand,
    configPath: string,
    skipLogFile?: string,
  ): Promise<LastRun | null> => {
    const logs = (await listLogs()).filter((log) => log.command === command && log.filename !== skipLogFile);

    for (const log of logs) {
      let content: string;
      try {
        content = await readFile(log.path, "utf8");
      } catch {
        continue;
      }
      if (content.match(/^conf:file:(.*)$/m)?.[1] !== configPath) continue;

      const unixtime = content.match(/^unixtime:(\d+)$/m)?.[1];
      const result = parseRunResult(content);
      return {
        timestamp: unixtime ? new Date(Number(unixtime) * 1000).toISOString() : log.timestamp,
        result,
        logFile: log.filename,
        forceOption: result === "ok" || result === "warning" ? undefined : detectForceOption(content),
      };
    }
    return null;
  };

  // Names come from the URL: only a log of this directory, no path out of it
  const logPathOf = (filename: string): string => {
    if (!LOG_NAME.test(filename)) throw new Error(`Log file not found: ${filename}`);
    return join(logDirectory, filename);
  };

  /**
   * Read log file content
   */
  const readLog = async (filename: string): Promise<string> => {
    const logPath = logPathOf(filename);
    try {
      return await readFile(logPath, "utf8");
    } catch (error) {
      if (isNotFound(error)) {
        throw new Error(`Log file not found: ${filename}`);
      }
      throw error;
    }
  };

  /**
   * Delete old log files based on maxFiles and maxAge. The last sync, scrub, check and fix of each
   * array stay: the dashboard and the check report read them, and a scrub can be longer ago than maxAge.
   */
  const rotateLogs = async (maxFiles: number, maxAge: number): Promise<number> => {
    const logs = await listLogs();
    const now = Date.now();
    const maxAgeMs = maxAge * 24 * 60 * 60 * 1000; // days to milliseconds

    const newest = new Map<string, LogFile>();
    for (const log of logs) {
      const key = `${log.command}\0${log.configPath}`;
      if (KEEP_NEWEST.includes(log.command) && !newest.has(key)) newest.set(key, log);
    }
    const kept = new Set(newest.values());

    const logsToDelete = logs.filter((log, index) =>
      !kept.has(log) && (
        (maxFiles > 0 && index >= maxFiles) ||
        (maxAge > 0 && now - new Date(log.timestamp).getTime() > maxAgeMs)
      )
    );

    const deleteResults = await Promise.all(
      logsToDelete.map(async (log) => {
        try {
          await remove(log.path);
          return true;
        } catch (error) {
          console.error(`Failed to delete log file ${log.filename}:`, error);
          return false;
        }
      })
    );

    return deleteResults.filter(result => result).length;
  };

  /**
   * Delete a specific log file
   */
  const deleteLog = async (filename: string): Promise<void> => {
    const logPath = logPathOf(filename);
    try {
      await remove(logPath);
    } catch (error) {
      if (isNotFound(error)) {
        throw new Error(`Log file not found: ${filename}`);
      }
      throw error;
    }
  };

  return {
    ensureLogDirectory,
    getLogPath,
    listLogs,
    findLastRun,
    readLog,
    rotateLogs,
    deleteLog,
  };
}
