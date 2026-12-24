import { expect, test } from "bun:test";
import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeConfigFile } from "../config-file.ts";

test("config file - written through a link, with its permissions and nothing left behind", async () => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  try {
    await mkdir(join(dir, "host"));
    const real = join(dir, "host", "snapraid.conf");
    const link = join(dir, "snapraid.conf");
    await writeFile(real, "old");
    await chmod(real, 0o640);
    await symlink(real, link);

    await writeConfigFile(link, "new");

    expect(await readFile(real, "utf8")).toEqual("new");
    expect((await lstat(link)).isSymbolicLink()).toEqual(true);
    expect((await stat(real)).mode & 0o777).toEqual(0o640);
    expect(await readdir(join(dir, "host"))).toEqual(["snapraid.conf"]);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test("config file - a new one is created", async () => {
  const dir = await mkdtemp(join(tmpdir(), "snapraid-test-"));
  try {
    await writeConfigFile(join(dir, "new.conf"), "data d1 /mnt/d1");
    expect(await readFile(join(dir, "new.conf"), "utf8")).toEqual("data d1 /mnt/d1");
  } finally {
    await rm(dir, { recursive: true });
  }
});
