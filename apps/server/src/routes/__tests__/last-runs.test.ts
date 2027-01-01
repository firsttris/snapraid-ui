import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LastRuns } from "@shared/types.ts";
import { createFakeEngine } from "../../engine/__tests__/fake-engine.ts";
import { setEngine } from "../../engine/engine.ts";
import { createLogManager } from "../../snapraid/log-manager.ts";
import { setSnapraidLogManager, snapraidRoutes } from "../snapraid.ts";

let dir: string;
let configPath: string;

const log = (command: string, hour: number, exit: "ok" | "refused") =>
  writeFile(
    join(dir, `${command}-20261009-0${hour}0000.log`),
    [
      `command:${command}`,
      `conf:file:${configPath}`,
      ...(exit === "ok" ? ["summary:exit:ok"] : [`msg:fatal: you can still use 'snapraid --force-uuid ${command}'.`]),
    ].join("\n"),
  );

const scrubOption = async () => {
  const response = await snapraidRoutes.request(`/last-runs?path=${encodeURIComponent(configPath)}`);
  return ((await response.json()) as LastRuns).scrub?.forceOption;
};

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  configPath = join(dir, "snapraid.conf");
  setEngine(createFakeEngine());
  setSnapraidLogManager(createLogManager(dir));
});

afterEach(async () => {
  await rm(dir, { recursive: true });
});

test("last-runs - a refused scrub keeps its switch until a later sync succeeds", async () => {
  await log("sync", 1, "ok");
  await log("scrub", 2, "refused");
  expect(await scrubOption()).toEqual("uuid");

  await log("sync", 3, "ok");
  expect(await scrubOption()).toBeUndefined();
});
