// The files the last sync protected, for "Is my file protected?" and browsing the folders. A big
// array lists hundreds of thousands of files: the list stays here, in memory while someone looks at
// it, and the browser gets one folder or the first matches of a search.
import { stat } from "node:fs/promises";
import type {
  FolderEntry,
  ProtectedDiskTotal,
  ProtectedFolder,
  ProtectedSearch,
  SnapRaidFileInfo,
} from "@shared/types.ts";
import { resolveFromBase, snapraidCommand } from "../config/config.ts";
import { parseSnapRaidConfig } from "../config/config-parser.ts";
import { EngineBusyError } from "../engine/engine.ts";
import { formatMtime, LIST_ARGS } from "../parsers/list-parser.ts";
import { isLockedOutput, isTagLine, STRUCTURED_LOG_ARGS, toInt, unescapeTagValue } from "../parsers/structured-log.ts";

export interface ProtectedFile {
  disk: string;
  path: string; // Without a leading slash
  size: number;
  mtime: number; // Unix seconds
}

// Rows sent to the browser at most
const MAX_ROWS = 200;
// The list is dropped when nobody asked for it this long
const KEEP_MS = 10 * 60_000;

/**
 * A `file:<disk>:<path>:<size>:<mtime>:…` line of `list --gui-verbose`, or null for any other
 */
export const parseFileLine = (line: string): ProtectedFile | null => {
  if (!line.startsWith("file:")) return null;
  const [, disk, path, size, mtime] = line.split(":");
  if (mtime === undefined) return null;
  return { disk, path: unescapeTagValue(path).replace(/^\/+/, ""), size: toInt(size), mtime: toInt(mtime) };
};

const toInfo = ({ disk, path, size, mtime }: ProtectedFile): SnapRaidFileInfo => ({
  disk,
  name: path,
  size,
  ...formatMtime(mtime),
});

const collator = new Intl.Collator(undefined, { numeric: true });

/**
 * One folder of the array, the same folder of every disk merged like a pool shows it. '' is the top.
 */
export const folderView = (files: ProtectedFile[], folder: string, limit = MAX_ROWS): ProtectedFolder => {
  const prefix = folder ? `${folder}/` : "";
  const folders = new Map<string, { files: number; bytes: number; disks: Set<string> }>();
  const direct: ProtectedFile[] = [];
  let totalSize = 0;
  for (const file of files) {
    totalSize += file.size;
    if (!file.path.startsWith(prefix)) continue;
    const slash = file.path.indexOf("/", prefix.length);
    if (slash === -1) {
      direct.push(file);
      continue;
    }
    const name = file.path.slice(prefix.length, slash);
    let entry = folders.get(name);
    if (!entry) folders.set(name, entry = { files: 0, bytes: 0, disks: new Set() });
    entry.files++;
    entry.bytes += file.size;
    entry.disks.add(file.disk);
  }
  return {
    totalFiles: files.length,
    totalSize,
    folders: [...folders]
      .map(([name, entry]): FolderEntry => ({ ...entry, name, path: prefix + name, disks: [...entry.disks].sort(collator.compare) }))
      .sort((a, b) => b.bytes - a.bytes || collator.compare(a.name, b.name)),
    files: direct.sort((a, b) => collator.compare(a.path, b.path)).slice(0, limit).map(toInfo),
    fileCount: direct.length,
  };
};

/**
 * Files whose path contains the search, case-insensitive: the first of them, how many match, and
 * on which disks they all are
 */
export const searchFiles = (files: ProtectedFile[], search: string, limit = MAX_ROWS): ProtectedSearch => {
  const needle = search.trim().toLowerCase().replace(/^\/+/, "");
  if (!needle) return { matches: [], total: 0, disks: [] };
  const matches: SnapRaidFileInfo[] = [];
  const totals = new Map<string, ProtectedDiskTotal>();
  let total = 0;
  for (const file of files) {
    if (!file.path.toLowerCase().includes(needle)) continue;
    total++;
    if (matches.length < limit) matches.push(toInfo(file));
    let disk = totals.get(file.disk);
    if (!disk) totals.set(file.disk, disk = { disk: file.disk, files: 0, bytes: 0 });
    disk.files++;
    disk.bytes += file.size;
  }
  return { matches, total, disks: [...totals.values()].sort((a, b) => collator.compare(a.disk, b.disk)) };
};

/**
 * Runs `list` and reads its output line by line, a million files don't fit into one string twice
 */
const readList = async (configPath: string): Promise<ProtectedFile[]> => {
  const child = Bun.spawn(snapraidCommand(["list", "-c", configPath, ...LIST_ARGS, ...STRUCTURED_LOG_ARGS]), {
    stdin: "ignore",
    stdout: "ignore",
    stderr: "pipe",
  });
  const decoder = new TextDecoder();
  const files: ProtectedFile[] = [];
  const messages: string[] = [];
  const take = (line: string) => {
    const file = parseFileLine(line);
    if (file) files.push(file);
    else if (isTagLine(line) && line.startsWith("msg:")) messages.push(line);
  };
  let rest = "";
  for await (const chunk of child.stderr) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) take(line);
  }
  take(rest);
  await child.exited;
  if (isLockedOutput(messages.join("\n"))) throw new EngineBusyError("locked");
  return files;
};

/**
 * Changes with every sync: the first content file that is there, as each holds the whole list
 */
const contentVersion = async (configPath: string): Promise<string | null> => {
  const { content } = await parseSnapRaidConfig(configPath);
  for (const path of content) {
    try {
      const { mtimeMs, size } = await stat(resolveFromBase(path));
      return `${path}:${mtimeMs}:${size}`;
    } catch {
      // On a disk that is missing, another one may be there
    }
  }
  return null;
};

export const createProtectedFiles = (
  read: (configPath: string) => Promise<ProtectedFile[]> = readList,
  version: (configPath: string) => Promise<string | null> = contentVersion,
) => {
  // One array at a time, the one looked at
  let cached: { configPath: string; version: string | null; files: Promise<ProtectedFile[]> } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const load = async (configPath: string): Promise<ProtectedFile[]> => {
    const current = await version(configPath);
    clearTimeout(timer);
    timer = setTimeout(() => {
      cached = null;
    }, KEEP_MS);
    timer.unref();
    // Requests at the same time share one `list`
    if (cached?.configPath !== configPath || cached.version !== current || current === null) {
      const files = read(configPath);
      const entry = { configPath, version: current, files };
      cached = entry;
      files.catch(() => {
        if (cached === entry) cached = null;
      });
    }
    return cached.files;
  };

  return {
    folder: async (configPath: string, folder: string) => folderView(await load(configPath), folder),
    search: async (configPath: string, search: string) => searchFiles(await load(configPath), search),
  };
};
