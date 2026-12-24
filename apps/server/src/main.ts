import { startMonthlyReport } from "./notifications/monthly-report.ts";
import { sendReport } from "./notifications/send-report.ts";
import { loadNotificationSettings } from "./notifications/notifications.ts";
import { recordRun } from "./snapraid/run-history.ts";
import type { Server } from "bun";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadAppConfig } from "./config/config-parser.ts";
import { broadcast, closeAllClients, handleWebSocketUpgrade, websocket } from "./http/websocket.ts";
import { setBroadcast, setSnapraidLogManager } from "./routes/snapraid.ts";
import { activeEngine, type SnapRaidEngine, setEngine, wrapJobs, EngineBusyError } from "./engine/engine.ts";
import { createCliEngine } from "./engine/cli-engine.ts";
import { stopJobs } from "./executors/command-executor.ts";
import { buildEngine, loadEngineSettings } from "./engine/engine-settings.ts";
import { engineRoutes, setEngineApplier } from "./routes/engine.ts";
import { createLogManager } from "./snapraid/log-manager.ts";
import { setLogManager } from "./routes/logs.ts";
import { createScheduler } from "./schedule/scheduler.ts";
import { setScheduler } from "./routes/schedules.ts";
import { configRoutes } from "./routes/config.ts";
import { filesystemRoutes } from "./routes/filesystem.ts";
import { snapraidRoutes } from "./routes/snapraid.ts";
import { logsRoutes } from "./routes/logs.ts";
import { schedulesRoutes } from "./routes/schedules.ts";
import { notificationsRoutes } from "./routes/notifications.ts";
import { maintenanceRoutes, setSpindownMonitor } from "./routes/maintenance.ts";
import { setupRoutes } from "./routes/setup.ts";
import { metricsRoutes } from "./routes/metrics.ts";
import { mcpRoutes, setMcpSources } from "./routes/mcp.ts";
import { setSnapshotSources, snapshotConfigs } from "./integrations/array-snapshot.ts";
import { homeAssistantRoutes, setHomeAssistant } from "./routes/home-assistant.ts";
import { createHomeAssistant } from "./integrations/home-assistant-service.ts";
import { startExternalJob } from "./routes/snapraid.ts";
import { createSpindownMonitor } from "./disks/spindown.ts";
import { resumeLeftoverContainers } from "./system/container-pause.ts";
import { resolveFromBase } from "./config/config.ts";
import { withRestoredOwnership } from "./snapraid/restore-ownership.ts";
import { withRememberedDiffs } from "./snapraid/diff-check.ts";
import { createAuth, disabledAuthRoutes, loadSessionSecret, readAuthEnv } from "./auth/auth.ts";
import { loadCredentials } from "./auth/credentials.ts";
import { APP_VERSION } from "./system/version.ts";
import { isOwnOrigin, requestGuard } from "./http/request-guard.ts";
import { type FetchHandler, isBackendPath, loadFrontend } from "./http/frontend.ts";

// The env of each request is the Bun server that received it (Bun.serve passes it to fetch)
const app = new Hono<{ Bindings: Server<undefined> }>();

// Middleware
// Credentials (the session cookie) are only accepted from the same host, e.g. the dev frontend on :3000
app.use("*", cors({
  origin: (origin, c) => {
    try {
      return new URL(origin).hostname === new URL(c.req.url).hostname ? origin : null;
    } catch {
      return null;
    }
  },
  credentials: true,
}));

// Other websites may not act on the backend, whether the login is on or not
app.use("/api/*", requestGuard);

// Login, enabled by SNAPRAID_UI_USERNAME and SNAPRAID_UI_PASSWORD
const authEnv = readAuthEnv();
if (authEnv) {
  const auth = await createAuth({
    ...authEnv,
    secret: await loadSessionSecret(),
    store: await loadCredentials(resolveFromBase("auth.json"), authEnv.username, authEnv.password),
    onPasswordChange: closeAllClients,
  });
  // Registered before all other routes, so it guards them including the WebSocket
  app.use("/api/*", auth.middleware);
  app.use("/ws", auth.middleware);
  app.route("/api/auth", auth.routes);
  console.log(`🔒 Login enabled for user "${authEnv.username}"`);
} else {
  app.route("/api/auth", disabledAuthRoutes);
  console.warn("⚠️  Login disabled: set SNAPRAID_UI_USERNAME and SNAPRAID_UI_PASSWORD to protect the UI");
}

// WebSocket endpoint (must be handled before Hono routes)
app.get("/ws", (c) => {
  // CORS does not cover WebSockets, any page could read the output of the jobs
  if (!isOwnOrigin(c)) return c.json({ error: "Cross-origin request refused" }, 403);
  return handleWebSocketUpgrade(c.req.raw, c.env);
});

// API Routes
app.route("/api/config", configRoutes);
app.route("/api/filesystem", filesystemRoutes);
app.route("/api/snapraid", snapraidRoutes);
app.route("/api/logs", logsRoutes);
app.route("/api/schedules", schedulesRoutes);
app.route("/api/notifications", notificationsRoutes);
app.route("/api/maintenance", maintenanceRoutes);
app.route("/api/metrics", metricsRoutes);
app.route("/api/mcp", mcpRoutes);
app.route("/api/setup", setupRoutes);
app.route("/api/home-assistant", homeAssistantRoutes);
app.route("/api/engine", engineRoutes);

// Health check, also for the container's HEALTHCHECK
app.get("/api/health", (c) => {
  return c.json({ status: "ok", service: "SnapRAID Backend" });
});

// Everything else is the UI, when the frontend is built
let frontend: FetchHandler | null = null;
app.notFound((c) => {
  if (frontend && !isBackendPath(c.req.path)) return frontend(c.req.raw);
  return c.json({ error: "Not Found" }, 404);
});

const main = async (): Promise<void> => {
  const config = await loadAppConfig();

  // Use environment variables with config fallback
  // All interfaces; 127.0.0.1 when only a reverse proxy on the same host may reach it
  const host = process.env.SNAPRAID_UI_HOST || "0.0.0.0";
  const port = Number(process.env.PORT ?? 8080);

  // Initialize log manager
  const logManager = createLogManager(resolveFromBase(config.logs.directory));
  await logManager.ensureLogDirectory();

  // Inject broadcast function into snapraid routes
  setBroadcast(broadcast);

  // Inject log manager into routes
  setLogManager(logManager);

  // The SnapRAID CLI runs the jobs and reads the array, or snapraid-daemon for the config it serves
  const cli = createCliEngine(logManager);
  setSnapraidLogManager(logManager);
  const rotateLogs = async () => {
    const { logs } = await loadAppConfig();
    await logManager.rotateLogs(logs.maxFiles, logs.maxAge);
  };
  const withRunHistory = (next: SnapRaidEngine): SnapRaidEngine =>
    wrapJobs(next, async (request, run) => {
      const { command, configPath } = request;
      const outcome = await run(request).catch(async (error) => {
        // A job that never started because another one runs is no failed run
        if (!(error instanceof EngineBusyError)) await recordRun({ command, configPath, result: "error" });
        throw error;
      });
      await recordRun({ command, configPath, result: outcome.report.result });
      await rotateLogs().catch((error) => console.error("Failed to delete old logs:", error));
      return outcome;
    });
  const applyEngine = (next: SnapRaidEngine) => {
    // Progress comes from the job's log or the daemon's task, not its output, so it is sent on its own
    next.onProgress((job, progress) =>
      broadcast({ type: "progress", command: job.command, processId: job.processId, progress })
    );
    setEngine(withRunHistory(withRememberedDiffs(withRestoredOwnership(next))));
  };
  const engineSettings = await loadEngineSettings();
  applyEngine(buildEngine(engineSettings, cli));
  setEngineApplier((settings) => applyEngine(buildEngine(settings, cli)));
  if (engineSettings.mode === "daemon") {
    engineSettings.daemons.forEach((target) => console.log(`🧩 snapraid-daemon at ${target.url} runs ${target.configPath}`));
  }
  // Scheduler and spindown keep this one, it always passes on to the engine in place
  const engine = activeEngine;

  // Initialize scheduler
  const schedulesConfigPath = resolveFromBase("schedules.json");
  // Report the end of scheduled jobs like manual ones, so clients stop showing them as running
  const scheduler = createScheduler(
    schedulesConfigPath,
    wrapJobs(engine, async (request, runJob) => {
      const { command } = request;
      try {
        const outcome = await runJob(request);
        broadcast({
          type: "complete",
          command,
          processId: engine.lastJob()?.processId,
          forceOption: engine.lastJob()?.forceOption,
          exitCode: outcome.output.exitCode,
          aborted: outcome.output.aborted,
          timestamp: outcome.output.timestamp,
        });
        return outcome;
      } catch (error) {
        broadcast({ type: "error", command, processId: engine.lastJob()?.processId, error: String(error), timestamp: new Date().toISOString() });
        throw error;
      }
    }),
    {
      onSkipped: ({ command, configPath }) =>
        void recordRun({ command, configPath: resolveFromBase(configPath), result: "skipped" }),
    },
  );
  
  // Set output callback for scheduled jobs
  setSnapshotSources(logManager, () => scheduler.getSchedules());

  // Home Assistant over MQTT, when enabled under Automation
  const homeAssistant = createHomeAssistant({
    snapshot: snapshotConfigs,
    currentJob: () => engine.currentJob(),
    lastJobFinishedAt: () => engine.lastJob()?.finishedAt,
    runCommand: (configPath, command) => startExternalJob(configPath, command, `Home Assistant ${command}`),
    version: APP_VERSION,
  });
  setHomeAssistant(homeAssistant);
  await homeAssistant.start().catch((error) => console.error("Home Assistant failed to start:", error));
  scheduler.setOutputCallback((scheduleId, chunk) => {
    broadcast({
      type: "output",
      command: "scheduled",
      chunk: `[Schedule: ${scheduleId}] ${chunk}`,
      timestamp: new Date().toISOString(),
    });
  });

  // Load schedules
  try {
    await scheduler.loadSchedules();
  } catch (error) {
    console.error("Failed to initialize scheduler:", error);
  }

  // Inject scheduler into routes
  setScheduler(scheduler);
  setMcpSources(logManager, scheduler);

  // Containers paused for a job that was cut off by a restart
  await resumeLeftoverContainers();

  // Spins idle disks down when enabled in the settings. `snapraid down` takes SnapRAID's lock,
  // so it waits while a job runs and shortly before a scheduled one would start
  const SPINDOWN_SCHEDULE_MARGIN_MS = 2 * 60_000;
  const spindown = createSpindownMonitor(() =>
    !!engine.currentJob() ||
    [...scheduler.getNextRuns().values()].some((next) =>
      next !== null && next.getTime() - Date.now() < SPINDOWN_SCHEDULE_MARGIN_MS
    )
  );
  setSpindownMonitor(spindown);
  spindown.start();

  // Perform initial log rotation
  await rotateLogs();

  startMonthlyReport(async (from, to) => {
    if ((await loadNotificationSettings()).events.monthly_report) await sendReport(from, to);
  });

  // docker stop, systemctl stop or Ctrl+C: SnapRAID stops at the next block and saves its state, like
  // the abort button. A task of snapraid-daemon goes on, it does not belong to this process.
  let exiting = false;
  const exit = async () => {
    if (exiting) process.exit(1); // Asked twice, don't wait
    exiting = true;
    const scheduled = scheduler.stopAll();
    if (cli.currentJob()) console.log("Stopping the running job before exiting...");
    await stopJobs();
    // Its outcome and notification; not forever, a daemon's task may keep a schedule running
    await Promise.race([scheduled, new Promise((resolve) => setTimeout(resolve, 5000))]);
    process.exit(0);
  };
  process.on("SIGTERM", exit);
  process.on("SIGINT", exit);

  frontend = await loadFrontend();
  if (!frontend) console.log("🖥️  Frontend not built, serving the API only (development: the Vite dev server)");

  console.log(`🚀 Starting SnapRAID UI ${APP_VERSION} on http://${host}:${port}`);
  console.log(`📝 Logs directory: ${config.logs.directory}`);

  Bun.serve({
    hostname: host,
    port,
    fetch: app.fetch,
    websocket,
    // No limit on idle connections (Bun closes them after 10 s): a request can wait for SnapRAID
    idleTimeout: 0,
  });
};

main();
