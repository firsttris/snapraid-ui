import { Hono } from "hono";
import { join } from "node:path";
import { BASE_PATH, resolveFromBase } from "../config/config.ts";
import { loadAppConfig } from "../config/config-parser.ts";
import { listVersions } from "../config/config-versions.ts";
import { readdir, readFile } from "node:fs/promises";
import { writeConfigFile } from "../config/config-file.ts";

const filesystem = new Hono();

// The text editor opens the SnapRAID configs added to the UI, no other file of the server
const isKnownConfig = async (path: string): Promise<boolean> =>
  (await loadAppConfig()).snapraidConfigs.some((config) => resolveFromBase(config.path) === path);

const NOT_A_CONFIG = { error: "Not a SnapRAID config of this UI" };

// GET /api/filesystem/browse - Browse directories for .conf files
filesystem.get("/browse", async (c) => {
  const relativePath = c.req.query("path");
  const dirPath = relativePath ? resolveFromBase(relativePath) : BASE_PATH;
  const filterType = c.req.query("filter") || "conf"; // "conf" or "directories"

  try {
    const entries = [];
    for (const entry of await readdir(dirPath, { withFileTypes: true })) {
      const shouldInclude = filterType === "directories"
        ? entry.isDirectory()
        : entry.isDirectory() || entry.name.endsWith(".conf");
      
      if (shouldInclude) {
        entries.push({
          name: entry.name,
          isDirectory: entry.isDirectory(),
          path: join(dirPath, entry.name),
        });
      }
    }

    return c.json({ path: dirPath, entries });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/filesystem/read - Read a SnapRAID config
filesystem.get("/read", async (c) => {
  const relativePath = c.req.query("path");

  if (!relativePath) {
    return c.json({ error: "Missing path parameter" }, 400);
  }

  const filePath = resolveFromBase(relativePath);
  if (!(await isKnownConfig(filePath))) return c.json(NOT_A_CONFIG, 403);

  try {
    const content = await readFile(filePath, "utf8");
    return c.json({ content });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// POST /api/filesystem/write - Write a SnapRAID config
filesystem.post("/write", async (c) => {
  const { path, content } = await c.req.json<{ path?: string; content?: string }>();

  if (!path || content === undefined) {
    return c.json({ error: "Missing path or content" }, 400);
  }

  const filePath = resolveFromBase(path);
  if (!(await isKnownConfig(filePath))) return c.json(NOT_A_CONFIG, 403);

  try {
    await writeConfigFile(filePath, content);
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/filesystem/versions - Earlier versions of a SnapRAID config, newest first
filesystem.get("/versions", async (c) => {
  const relativePath = c.req.query("path");
  if (!relativePath) return c.json({ error: "Missing path parameter" }, 400);
  const filePath = resolveFromBase(relativePath);
  if (!(await isKnownConfig(filePath))) return c.json(NOT_A_CONFIG, 403);

  try {
    return c.json(await listVersions(filePath));
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

export { filesystem as filesystemRoutes };
