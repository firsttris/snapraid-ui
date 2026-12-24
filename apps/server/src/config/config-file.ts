// Writes a snapraid.conf in one step, so SnapRAID or the scheduler never reads half of it and a full
// disk leaves the old one. Unlike the UI's own files it can be a link, belong to someone else or be
// mounted into the container on its own.
import { chown, readFile, realpath, stat, writeFile } from "node:fs/promises";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { errorCode, isNotFound } from "../system/fs.ts";
import { keepVersion } from "./config-versions.ts";

// A file mounted on its own cannot be replaced (EBUSY), and its directory may not be writable
const CANNOT_REPLACE = ["EBUSY", "EXDEV", "EACCES", "EPERM", "EROFS"];

export const writeConfigFile = async (path: string, content: string): Promise<void> => {
  let target: string;
  try {
    // Through a link, not over it
    target = await realpath(path);
  } catch (error) {
    if (!isNotFound(error)) throw error;
    return writeTextFileAtomic(path, content);
  }

  const previous = await readFile(target, "utf8");
  if (previous === content) return;
  try {
    await keepVersion(path, previous);
  } catch (error) {
    console.error("Failed to keep the previous version of the config:", error);
  }

  const { mode, uid, gid } = await stat(target);
  try {
    await writeTextFileAtomic(target, content, { mode: mode & 0o777 });
  } catch (error) {
    if (!CANNOT_REPLACE.includes(errorCode(error) ?? "")) throw error;
    await writeFile(target, content);
    return;
  }
  // Only root may give a file away, for anyone else it is theirs already
  await chown(target, uid, gid).catch(() => {});
};
