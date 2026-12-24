import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveFromBase } from "../config.ts";
import { writeConfigFile } from "../config-file.ts";
import { listVersions } from "../config-versions.ts";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
});
afterAll(() => rm(dir, { recursive: true }));

test("config versions - every change keeps the one before, going back keeps the one left", async () => {
  const path = join(dir, "a.conf");
  await writeFile(path, "one");
  await writeConfigFile(path, "two");
  await writeConfigFile(path, "two"); // No change, no version
  expect((await listVersions(path)).map((version) => version.content)).toEqual(["one"]);

  await writeConfigFile(path, "one");
  expect((await listVersions(path)).map((version) => version.content)).toEqual(["two", "one"]);
  expect(await readFile(path, "utf8")).toEqual("one");
  expect(await listVersions(join(dir, "other.conf"))).toEqual([]);
});

test("config versions - only the last 20 stay", async () => {
  const path = join(dir, "b.conf");
  await writeFile(path, "0");
  for (let i = 1; i <= 25; i++) await writeConfigFile(path, String(i));
  const versions = await listVersions(path);
  expect(versions.length).toEqual(20);
  expect([versions[0].content, versions[19].content]).toEqual(["24", "5"]);
  expect(resolveFromBase("config-versions")).toBeTruthy();
});
