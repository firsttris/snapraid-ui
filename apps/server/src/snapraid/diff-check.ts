// When a diff last found nothing to sync, per config: the dashboard counts the array as
// protected from then on, so a sync that has nothing to do is not "overdue" (#92). Any diff
// with changes, or one that failed, drops the mark until the next one finds none.
import type { DiffReport } from "@shared/types.ts";
import type { SnapRaidEngine } from "../engine/engine.ts";
import { wrapJobs } from "../engine/engine.ts";
import { resolveFromBase } from "../config/config.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { existsSync } from "../system/fs.ts";
import { readFile } from "node:fs/promises";

const STATE_FILE = "diff-checks.json";

/** Config path → time of the latest diff that found nothing to sync */
export type DiffCheckState = Record<string, string>;

/** Nothing for a sync to record: every file as at the last sync */
export const nothingToSync = (diff: DiffReport): boolean =>
  !diff.failed &&
  diff.newFiles + diff.modifiedFiles + diff.deletedFiles + diff.movedFiles + diff.copiedFiles + diff.restoredFiles === 0;

export const applyDiff = (state: DiffCheckState, configPath: string, diff: DiffReport): DiffCheckState => {
  if (nothingToSync(diff)) return { ...state, [configPath]: diff.timestamp };
  if (!(configPath in state)) return state;
  const { [configPath]: _dropped, ...rest } = state;
  return rest;
};

const loadState = async (): Promise<DiffCheckState> => {
  const path = resolveFromBase(STATE_FILE);
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return {};
  }
};

/** Remember the outcome of a diff; never fails the diff itself */
export const rememberDiff = async (configPath: string, diff: DiffReport): Promise<void> => {
  try {
    const previous = await loadState();
    const state = applyDiff(previous, configPath, diff);
    if (state !== previous) await writeTextFileAtomic(resolveFromBase(STATE_FILE), JSON.stringify(state));
  } catch (error) {
    console.error("Failed to remember the diff:", error);
  }
};

/** The latest diff that found nothing to sync, if it came after `since` (the last sync) */
export const nothingToSyncSince = async (configPath: string, since: string | undefined): Promise<string | null> => {
  const checked = (await loadState())[configPath];
  if (!checked) return null;
  return !since || Date.parse(checked) > Date.parse(since) ? checked : null;
};

/** The engine with every diff remembered, whoever ran it (Changes page, scheduler, MCP) */
export const withRememberedDiffs = (engine: SnapRaidEngine): SnapRaidEngine => ({
  ...wrapJobs(engine, (request, run) => run(request)),
  readDiff: async (configPath) => {
    const diff = await engine.readDiff(configPath);
    await rememberDiff(configPath, diff);
    return diff;
  },
});
