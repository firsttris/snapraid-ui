// Which jobs ran and how they ended, for the monthly report; the logs may be deleted before the month is over
import { readFile } from "node:fs/promises";
import type { RunResult, SnapRaidCommand } from "@shared/types.ts";
import { resolveFromBase } from "../config/config.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { isNotFound } from "../system/fs.ts";

const STATE_FILE = "run-history.json";
// The month to report and the one that just began
const MAX_AGE_MS = 70 * 24 * 60 * 60_000;

export interface PastRun {
  timestamp: string; // ISO string, the end
  command: SnapRaidCommand;
  configPath: string;
  result: RunResult | "skipped";
}

export const loadRunHistory = async (): Promise<PastRun[]> => {
  try {
    return JSON.parse(await readFile(resolveFromBase(STATE_FILE), "utf8"));
  } catch (error) {
    if (!isNotFound(error)) console.error("Failed to read the run history:", error);
    return [];
  }
};

let writes: Promise<void> = Promise.resolve();

/**
 * Remember a run, never fails the run itself
 */
export const recordRun = (run: Omit<PastRun, "timestamp">, now = new Date()): Promise<void> => {
  writes = writes
    .then(async () => {
      const oldest = new Date(now.getTime() - MAX_AGE_MS).toISOString();
      const runs = (await loadRunHistory()).filter((past) => past.timestamp >= oldest);
      runs.push({ timestamp: now.toISOString(), ...run });
      await writeTextFileAtomic(resolveFromBase(STATE_FILE), JSON.stringify(runs));
    })
    .catch((error) => console.error("Failed to record the run:", error));
  return writes;
};
