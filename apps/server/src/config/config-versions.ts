// Earlier versions of each snapraid.conf, kept whenever SnapRAID UI changes one, to go back to after a
// disk was removed by mistake or the text editor broke something
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ConfigVersion } from "@shared/types.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { isNotFound, remove } from "../system/fs.ts";
import { resolveFromBase } from "./config.ts";

const DIRECTORY = "config-versions";
const MAX_VERSIONS = 20;
// The time it was replaced, as milliseconds
const VERSION_FILE = /^(\d+)\.conf$/;

// One directory per file; the path can hold anything, its hash cannot
const directoryOf = (path: string) =>
  join(resolveFromBase(DIRECTORY), createHash("sha256").update(path).digest("hex").slice(0, 16));

const listIds = async (path: string): Promise<number[]> => {
  try {
    return (await readdir(directoryOf(path)))
      .flatMap((name) => name.match(VERSION_FILE)?.[1] ?? [])
      .map(Number)
      .sort((a, b) => b - a);
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
};

/**
 * Keep the content a file had until now
 */
export const keepVersion = async (path: string, content: string): Promise<void> => {
  const directory = directoryOf(path);
  await mkdir(directory, { recursive: true });
  const ids = await listIds(path);
  // Two changes within a millisecond still get a file each
  const id = Math.max(Date.now(), (ids[0] ?? 0) + 1);
  await writeTextFileAtomic(join(directory, `${id}.conf`), content);
  for (const old of ids.slice(MAX_VERSIONS - 1)) await remove(join(directory, `${old}.conf`)).catch(() => {});
};

export const listVersions = async (path: string): Promise<ConfigVersion[]> =>
  Promise.all(
    (await listIds(path)).map(async (id) => ({
      id: String(id),
      replacedAt: new Date(id).toISOString(),
      content: await readFile(join(directoryOf(path), `${id}.conf`), "utf8"),
    })),
  );
