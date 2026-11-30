import { describe, expect, test } from "bun:test";
import type { DiffReport } from "@shared/types.ts";
import { applyDiff, nothingToSync } from "../diff-check.ts";

const diff = (changes: Partial<DiffReport> = {}): DiffReport => ({
  files: [],
  totalFiles: 10,
  equalFiles: 10,
  newFiles: 0,
  modifiedFiles: 0,
  deletedFiles: 0,
  movedFiles: 0,
  copiedFiles: 0,
  restoredFiles: 0,
  timestamp: "2026-11-30T10:00:00.000Z",
  rawOutput: "",
  ...changes,
});

describe("diff checks", () => {
  test("a diff without changes means nothing to sync", () => {
    expect(nothingToSync(diff())).toBe(true);
    expect(nothingToSync(diff({ newFiles: 1 }))).toBe(false);
    expect(nothingToSync(diff({ movedFiles: 2 }))).toBe(false);
    // Counts of a failed diff are not reliable
    expect(nothingToSync(diff({ failed: true }))).toBe(false);
  });

  test("remembers the clean diff, and forgets it on changes or a failed one", () => {
    const clean = applyDiff({}, "/a.conf", diff());
    expect(clean).toEqual({ "/a.conf": "2026-11-30T10:00:00.000Z" });
    expect(applyDiff(clean, "/a.conf", diff({ deletedFiles: 3 }))).toEqual({});
    expect(applyDiff(clean, "/a.conf", diff({ failed: true }))).toEqual({});
    // Other configs keep theirs; an unchanged state stays the same object (nothing to write)
    const two = applyDiff(clean, "/b.conf", diff({ timestamp: "2026-11-30T11:00:00.000Z" }));
    expect(two["/a.conf"]).toBe("2026-11-30T10:00:00.000Z");
    const none = {};
    expect(applyDiff(none, "/a.conf", diff({ newFiles: 1 }))).toBe(none);
  });
});
