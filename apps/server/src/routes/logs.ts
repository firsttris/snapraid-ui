import { Hono } from "hono";
import type { LogManager } from "../snapraid/log-manager.ts";
import { loadAppConfig, saveAppConfig } from "../config/config-parser.ts";

const logs = new Hono();

// Will be injected from main
const state = {
  logManager: null as LogManager | null,
};

export const setLogManager = (manager: LogManager): void => {
  state.logManager = manager;
}

// GET /api/logs - List all log files
logs.get("/", async (c) => {
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  try {
    const logFiles = await state.logManager.listLogs();
    return c.json(logFiles);
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// GET /api/logs/:filename - Get log file content
logs.get("/:filename", async (c) => {
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  const filename = c.req.param("filename");

  try {
    const content = await state.logManager.readLog(filename);
    return c.text(content);
  } catch (error) {
    return c.json({ error: String(error) }, 404);
  }
});

// DELETE /api/logs/:filename - Delete log file
logs.delete("/:filename", async (c) => {
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  const filename = c.req.param("filename");

  try {
    await state.logManager.deleteLog(filename);
    return c.json({ success: true });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

// POST /api/logs/rotate - Manually trigger log rotation
logs.post("/rotate", async (c) => {
  if (!state.logManager) {
    return c.json({ error: "Log manager not initialized" }, 500);
  }

  try {
    const { logs } = await loadAppConfig();
    const deleted = await state.logManager.rotateLogs(logs.maxFiles, logs.maxAge);
    return c.json({ success: true, deleted });
  } catch (error) {
    return c.json({ error: String(error) }, 500);
  }
});

const isLimit = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100_000;

// PUT /api/logs/retention - How many logs to keep and for how many days, 0 for no limit; applies from
// the next job on
logs.put("/retention", async (c) => {
  const { maxFiles, maxAge } = await c.req.json<{ maxFiles?: unknown; maxAge?: unknown }>();
  if (!isLimit(maxFiles) || !isLimit(maxAge)) {
    return c.json({ error: "maxFiles and maxAge must be whole numbers from 0" }, 400);
  }
  const config = await loadAppConfig();
  await saveAppConfig({ ...config, logs: { ...config.logs, maxFiles, maxAge } });
  return c.json({ success: true });
});

export { logs as logsRoutes };
