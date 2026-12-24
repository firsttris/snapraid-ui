// What SnapRAID UI knows about its arrays right now, without running SnapRAID or smartctl:
// the last runs from the logs (or the daemon), the last status read, the usage and SMART
// histories. The Prometheus metrics and Home Assistant are built from it.
import type { Schedule } from "@shared/types.ts";
import { loadAppConfig } from "../config/config-parser.ts";
import { resolveFromBase } from "../config/config.ts";
import { getEngine } from "../engine/engine.ts";
import type { LogManager } from "../snapraid/log-manager.ts";
import type { ConfigMetrics } from "./metrics.ts";
import { getSmartHistory } from "../smart/smart-history.ts";
import type { ArrayReport } from "../notifications/monthly-report.ts";
import { loadRunHistory } from "../snapraid/run-history.ts";
import { lastStatus, rememberStatus } from "../snapraid/status-cache.ts";
import { getUsageHistory, recordUsage } from "../snapraid/usage-history.ts";

const sources = {
  logManager: null as LogManager | null,
  schedules: (() => Promise.resolve([])) as () => Promise<Schedule[]>,
};

export const setSnapshotSources = (logManager: LogManager, schedules: () => Promise<Schedule[]>): void => {
  sources.logManager = logManager;
  sources.schedules = schedules;
};

export const snapshotSchedules = () => sources.schedules();

/**
 * What the monthly report needs; the status is read fresh, unless a job holds SnapRAID's lock
 */
export const reportSources = async (): Promise<ArrayReport[]> => {
  const appConfig = await loadAppConfig();
  const runs = await loadRunHistory();
  const arrays: ArrayReport[] = [];
  for (const config of appConfig.snapraidConfigs.filter((config) => config.enabled)) {
    const path = resolveFromBase(config.path);
    const fresh = getEngine().currentJob() ? null : await getEngine().readStatus(path).catch(() => null);
    if (fresh?.exitCode === 0) {
      rememberStatus(path, fresh.status);
      await recordUsage(path, fresh.status);
    }
    arrays.push({
      name: config.name,
      runs: runs.filter((run) => run.configPath === path),
      status: lastStatus(path)?.status,
      usage: await getUsageHistory(path),
      smart: await getSmartHistory(path),
    });
  }
  return arrays;
};

const lastRunsOf = async (configPath: string) => {
  const fromEngine = await getEngine().readLastRuns(configPath).catch(() => null);
  if (fromEngine || !sources.logManager) return fromEngine;
  const [sync, scrub] = await Promise.all([
    sources.logManager.findLastRun("sync", configPath),
    sources.logManager.findLastRun("scrub", configPath),
  ]);
  return { sync, scrub };
};

/**
 * The enabled configs with what is known about them
 */
export const snapshotConfigs = async (): Promise<ConfigMetrics[]> => {
  const appConfig = await loadAppConfig();
  return Promise.all(
    appConfig.snapraidConfigs.filter((config) => config.enabled).map(async (config) => {
      const path = resolveFromBase(config.path);
      const [lastRuns, usage, smart] = await Promise.all([
        lastRunsOf(path),
        getUsageHistory(path),
        getSmartHistory(path),
      ]);
      return {
        name: config.name,
        path,
        lastRuns,
        status: lastStatus(path),
        usage: usage.at(-1),
        smart: Object.fromEntries(Object.entries(smart).map(([disk, points]) => [disk, points.at(-1)])),
      };
    }),
  );
};
