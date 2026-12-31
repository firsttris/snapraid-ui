import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DiskReplacement } from "@shared/types.ts";
import { clearReplacement, getReplacement, recordReplacementStep, saveReplacement } from "../../disks/disk-replacement.ts";
import { createFakeEngine, type FakeEngine } from "../../engine/__tests__/fake-engine.ts";
import { setEngine } from "../../engine/engine.ts";
import { snapraidRoutes, startExternalJob } from "../snapraid.ts";

// While a disk is being replaced, a sync drops the files not restored yet from parity.
// Only the wizard's own last step may start one.

const CONFIG = "parity /mnt/parity/snapraid.parity\ncontent /var/snapraid.content\ndata d1 /mnt/disk1/\ndata d2 /mnt/disk2/\n";

let dir: string;
let configPath: string;
let engine: FakeEngine;

const replacement = (changes: Partial<DiskReplacement> = {}): DiskReplacement => ({
  configPath,
  diskName: "d2",
  diskType: "data",
  oldPath: "/mnt/disk2/",
  newPath: "/mnt/new/",
  startedAt: "2026-01-01T00:00:00.000Z",
  steps: {},
  ...changes,
});

const post = (path: string, body: unknown) =>
  snapraidRoutes.request(path, { method: "POST", body: JSON.stringify(body) });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  configPath = join(dir, "snapraid.conf");
  await writeFile(configPath, CONFIG);
  engine = createFakeEngine();
  setEngine(engine);
});

afterEach(async () => {
  await clearReplacement(configPath);
  await rm(dir, { recursive: true });
});

test("execute - no sync while a disk is being replaced", async () => {
  await saveReplacement(replacement());

  const response = await post("/execute", { command: "sync", configPath });

  expect(response.status).toEqual(409);
  expect(await response.text()).toContain("d2");
  expect(engine.jobs).toEqual([]);
});

test("execute - other commands still run while a disk is being replaced", async () => {
  await saveReplacement(replacement());

  expect((await post("/execute", { command: "diff", configPath })).status).toEqual(200);
  expect(engine.jobs).toEqual(["diff"]);
});

test("execute - a sync runs again once the replacement is complete or given up", async () => {
  await saveReplacement(replacement({ completedAt: "2026-01-02T00:00:00.000Z" }));
  expect((await post("/execute", { command: "sync", configPath })).status).toEqual(200);
  await Bun.sleep(0);

  await saveReplacement(replacement());
  await snapraidRoutes.request(`/replace-disk?path=${encodeURIComponent(configPath)}`, { method: "DELETE" });
  expect((await post("/execute", { command: "sync", configPath })).status).toEqual(200);
  expect(engine.jobs).toEqual(["sync", "sync"]);
});

test("execute - a replacement in another array does not stop the sync", async () => {
  const other = join(dir, "other.conf");
  await saveReplacement(replacement({ configPath: other }));

  expect((await post("/execute", { command: "sync", configPath })).status).toEqual(200);
  await clearReplacement(other);
});

test("replace-disk/step - the wizard's own sync runs and completes the replacement", async () => {
  await saveReplacement(replacement({ steps: { fix: { result: "ok", finishedAt: "2026-01-01T01:00:00.000Z", errors: 0 } } }));

  expect((await post("/replace-disk/step", { configPath, step: "sync" })).status).toEqual(200);
  expect(engine.jobs).toEqual(["sync"]);
});

test("remove-data-disk - not while a disk is being replaced, the config stays as it is", async () => {
  await saveReplacement(replacement());

  const response = await post("/remove-data-disk", { configPath, diskName: "d1" });

  expect(response.status).toEqual(409);
  expect(engine.jobs).toEqual([]);
  expect(await readFile(configPath, "utf8")).toEqual(CONFIG);
});

test("startExternalJob - Home Assistant and AI agents can't sync while a disk is being replaced", async () => {
  await saveReplacement(replacement());

  await expect(startExternalJob(configPath, "sync", "Home Assistant sync")).rejects.toThrow("recovery_in_progress");
  expect(engine.jobs).toEqual([]);

  await startExternalJob(configPath, "scrub", "Home Assistant scrub");
  expect(engine.jobs).toEqual(["scrub"]);
});

for (const fix of [
  { result: "error" as const },
  { result: "incomplete" as const },
  { result: "aborted" as const },
  { result: "error" as const, unrecoverable: 3 },
]) {
  test(`replace-disk/step - after a fix with ${JSON.stringify(fix)} the sync needs a confirmation`, async () => {
    await saveReplacement(replacement({ steps: { fix: { ...fix, finishedAt: "2026-01-01T01:00:00.000Z" } } }));

    expect((await post("/replace-disk/step", { configPath, step: "sync" })).status).toEqual(409);
    expect(engine.jobs).toEqual([]);

    expect((await post("/replace-disk/step", { configPath, step: "sync", confirmed: true })).status).toEqual(200);
    expect(engine.jobs).toEqual(["sync"]);
  });
}

const finishedAt = "2026-01-01T01:00:00.000Z";
const step = (result: "ok" | "warning" | "error" | "aborted", errors = 0) => ({ result, finishedAt, errors });
const sync = (confirmed?: boolean) => post("/replace-disk/step", { configPath, step: "sync", confirmed });

// check -a ends with `warning` for a missing file, with `error` for wrong content
for (const check of [step("warning"), step("error", 1)]) {
  test(`replace-disk/step - after a check with ${check.result} the sync needs a confirmation`, async () => {
    await saveReplacement(replacement({ steps: { fix: step("ok"), check } }));

    expect((await sync()).status).toEqual(409);
    expect(engine.jobs).toEqual([]);
    expect((await sync(true)).status).toEqual(200);
  });
}

test("replace-disk/step - a later successful check or fix clears what the check found", async () => {
  for (const later of ["check", "fix"] as const) {
    await saveReplacement(replacement({ steps: { fix: step("ok"), check: step("error", 1) } }));
    await recordReplacementStep(configPath, later, step("ok"));

    expect((await sync()).status).toEqual(200);
    await Bun.sleep(0);
  }
});

test("replace-disk/step - an aborted check does not clear what the one before found", async () => {
  await saveReplacement(replacement({ steps: { fix: step("ok"), check: step("error", 1) } }));
  await recordReplacementStep(configPath, "check", step("aborted"));

  expect((await sync()).status).toEqual(409);
});

test("replace-disk/step - an aborted first check needs no confirmation", async () => {
  await saveReplacement(replacement({ steps: { fix: step("ok"), check: step("aborted") } }));

  expect((await sync()).status).toEqual(200);
});

// snapraid-daemon on another machine: the run's log can't be read, its messages are all there is
test("replace-disk/step - a refused sync is remembered from the output when there is no log", async () => {
  engine = createFakeEngine({
    results: { sync: "error" },
    consoleOutput: "If you want to 'sync' anyway, use 'snapraid --force-empty sync'.\n",
  });
  setEngine(engine);
  await saveReplacement(replacement({ steps: { fix: step("ok") } }));

  await sync();
  while (engine.currentJob()) await Bun.sleep(1);

  expect((await getReplacement(configPath))?.steps.sync?.forceOption).toEqual("empty");
});
