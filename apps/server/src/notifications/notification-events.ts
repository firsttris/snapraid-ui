import { basename } from "node:path";
import { existsSync } from "../system/fs.ts";
import type {
  NotificationSettings,
  ScheduleOutcome,
  SmartDiskInfo,
  SnapRaidCommand,
} from "@shared/types.ts";
import { assessSmart, type SmartAssessment, type SmartReason, smartHints, smartSignature } from "@shared/smart-health.ts";
import { resolveFromBase } from "../config/config.ts";
import { loadNotificationSettings, type Notification, notify, pingHeartbeat } from "./notifications.ts";
import { isSuccessful, type RunReport } from "../snapraid/run-report.ts";
import { parseLogTags, restOf, unescapeTagValue } from "../parsers/structured-log.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import { readFile } from "node:fs/promises";

type Language = NotificationSettings["language"];

const TEXT = {
  en: {
    result: { ok: "OK", warning: "OK with warnings", error: "failed", aborted: "aborted", incomplete: "incomplete" },
    manualLabel: (command: string) => `Manual ${command}`,
    failedTitle: (label: string) => `Failed: ${label}`,
    dataErrorsTitle: (label: string) => `Data errors found: ${label}`,
    succeededTitle: (label: string) => `Completed: ${label}`,
    skippedTitle: (label: string) => `Skipped: ${label}`,
    smartTitle: (config: string) => `SMART warning: ${config}`,
    config: (name: string) => `Config: ${name}`,
    changes: (c: NonNullable<RunReport["changes"]>) =>
      `${c.added} added, ${c.updated} updated, ${c.removed} removed, ${c.moved} moved`,
    errors: (io: number, data: number) => `${io} I/O errors, ${data} data errors`,
    fixCounts: (recovered: number, unrecoverable: number) =>
      `${recovered} recovered, ${unrecoverable} unrecoverable`,
    notRun: "not run",
    dataErrorsHint: "Blocks marked as bad can be repaired with \"Repair and verify\" on the dashboard.",
    skip: {
      job_running: "Another job was running.",
      too_many_deleted: (count: number, max: number) =>
        `diff reports ${count} deleted files, more than the limit of ${max}. Check that no disk is missing, then start the sync manually.`,
      too_many_updated: (count: number, max: number) =>
        `diff reports ${count} changed files, more than the limit of ${max}. If you did not change that many files, check them before the next sync: ransomware encrypts files in place, a sync would overwrite their parity. If the changes are yours, start the sync manually.`,
      diff_failed: (error: string) => `diff failed: ${error}`,
      recovery_in_progress: "A disk is being replaced; scheduled jobs are paused until its sync is done.",
      disk_missing: (disks: string) =>
        `Disk ${disks} is missing or empty, it is probably not mounted. A sync would remove its files from parity. Mount the disk, then the next run continues as usual.`,
    },
    smartReason: (reason: SmartReason) => {
      switch (reason.kind) {
        case "status":
          return {
            FAIL: "the disk reports itself as failing",
            PREFAIL: "a pre-failure value is below its limit",
            LOGFAIL: "a pre-failure value was below its limit in the past",
            LOGERR: "errors in the disk's error log",
            SELFERR: "a SMART self-test failed",
          }[reason.status as string] + ` (SMART ${reason.status})`;
        case "failure_probability":
          return `failure probability ${reason.percent}% per year`;
        case "temperature":
          return `${reason.celsius} °C`;
        case "sectors":
          return `${reason.count} ${
            { reallocated: "reallocated", pending: "pending", uncorrectable: "uncorrectable" }[reason.attribute]
          } sectors`;
        case "errors":
          return {
            reported_uncorrectable: `${reason.count} uncorrectable read errors`,
            crc: `${reason.count} transfer (CRC) errors`,
            medium: `${reason.count} media errors`,
          }[reason.attribute];
        case "wear":
          return `${reason.percent}% of the SSD's rated lifetime used`;
        case "unreadable":
          return "SMART data could not be read";
      }
    },
    smartHint: {
      replace: "Consider replacing the disk before it fails.",
      cable: "Transfer errors usually come from the cable or the backplane; replace it if the count keeps growing.",
      cooling: "Improve the cooling of the disk.",
      access: "An unreadable disk is not monitored. Check that it is connected; in Docker SMART needs a --privileged container.",
    },
    degraded: (disk: string) => `${disk}: its filesystem runs degraded, a device is missing (btrfs, bcachefs or mdadm)`,
    degradedHint:
      "The data can still be read, but the filesystem has lost its own redundancy. Reconnect or replace the missing device and repair the filesystem.",
  },
  de: {
    result: {
      ok: "OK",
      warning: "OK mit Warnungen",
      error: "fehlgeschlagen",
      aborted: "abgebrochen",
      incomplete: "unvollständig",
    },
    manualLabel: (command: string) => `Manueller ${command}`,
    failedTitle: (label: string) => `Fehlgeschlagen: ${label}`,
    dataErrorsTitle: (label: string) => `Datenfehler gefunden: ${label}`,
    succeededTitle: (label: string) => `Erfolgreich: ${label}`,
    skippedTitle: (label: string) => `Übersprungen: ${label}`,
    smartTitle: (config: string) => `SMART-Warnung: ${config}`,
    config: (name: string) => `Konfiguration: ${name}`,
    changes: (c: NonNullable<RunReport["changes"]>) =>
      `${c.added} neu, ${c.updated} geändert, ${c.removed} gelöscht, ${c.moved} verschoben`,
    errors: (io: number, data: number) => `${io} E/A-Fehler, ${data} Datenfehler`,
    fixCounts: (recovered: number, unrecoverable: number) =>
      `${recovered} wiederhergestellt, ${unrecoverable} nicht wiederherstellbar`,
    notRun: "nicht ausgeführt",
    dataErrorsHint: "Als fehlerhaft markierte Blöcke lassen sich im Dashboard mit „Reparieren und prüfen“ reparieren.",
    skip: {
      job_running: "Es lief gerade ein anderer Job.",
      too_many_deleted: (count: number, max: number) =>
        `diff meldet ${count} gelöschte Dateien, mehr als die Grenze von ${max}. Prüfe, ob eine Platte fehlt, und starte den Sync dann manuell.`,
      too_many_updated: (count: number, max: number) =>
        `diff meldet ${count} geänderte Dateien, mehr als die Grenze von ${max}. Wenn du nicht so viele Dateien geändert hast, prüfe sie vor dem nächsten Sync: Ransomware verschlüsselt Dateien an Ort und Stelle, ein Sync würde ihre Parität überschreiben. Stammen die Änderungen von dir, starte den Sync manuell.`,
      diff_failed: (error: string) => `diff ist fehlgeschlagen: ${error}`,
      recovery_in_progress: "Eine Platte wird gerade ersetzt, geplante Jobs pausieren bis zu ihrem Sync.",
      disk_missing: (disks: string) =>
        `Platte ${disks} fehlt oder ist leer, vermutlich ist sie nicht eingehängt. Ein Sync würde ihre Dateien aus der Parität entfernen. Hänge die Platte ein, dann läuft der nächste Job wie gewohnt.`,
    },
    smartReason: (reason: SmartReason) => {
      switch (reason.kind) {
        case "status":
          return {
            FAIL: "die Platte meldet selbst einen Defekt",
            PREFAIL: "ein Frühwarnwert liegt unter seinem Grenzwert",
            LOGFAIL: "ein Frühwarnwert lag früher unter seinem Grenzwert",
            LOGERR: "Einträge im Fehlerprotokoll der Platte",
            SELFERR: "ein SMART-Selbsttest ist fehlgeschlagen",
          }[reason.status as string] + ` (SMART ${reason.status})`;
        case "failure_probability":
          return `Ausfallwahrscheinlichkeit ${String(reason.percent).replace(".", ",")} % pro Jahr`;
        case "temperature":
          return `${reason.celsius} °C`;
        case "sectors":
          return `${reason.count} ${
            { reallocated: "reallozierte", pending: "ausstehende", uncorrectable: "nicht korrigierbare" }[
              reason.attribute
            ]
          } Sektoren`;
        case "errors":
          return {
            reported_uncorrectable: `${reason.count} nicht korrigierbare Lesefehler`,
            crc: `${reason.count} Übertragungsfehler (CRC)`,
            medium: `${reason.count} Medienfehler`,
          }[reason.attribute];
        case "wear":
          return `${reason.percent} % der vorgesehenen SSD-Lebensdauer verbraucht`;
        case "unreadable":
          return "SMART-Daten konnten nicht gelesen werden";
      }
    },
    smartHint: {
      replace: "Die Platte sollte ersetzt werden, bevor sie ausfällt.",
      cable: "Übertragungsfehler kommen meist vom Kabel oder der Backplane; tausche es, wenn der Zähler weiter steigt.",
      cooling: "Die Kühlung der Platte sollte verbessert werden.",
      access: "Eine nicht lesbare Platte wird nicht überwacht. Prüfe, ob sie angeschlossen ist; in Docker braucht SMART einen Container mit --privileged.",
    },
    degraded: (disk: string) => `${disk}: Das Dateisystem läuft degradiert, ein Gerät fehlt (btrfs, bcachefs oder mdadm)`,
    degradedHint:
      "Die Daten sind noch lesbar, aber das Dateisystem hat seine eigene Redundanz verloren. Schließe das fehlende Gerät wieder an oder ersetze es und repariere das Dateisystem.",
  },
  it: {
    result: {
      ok: "OK",
      warning: "OK con avvisi",
      error: "fallito",
      aborted: "interrotto",
      incomplete: "incompleto",
    },
    manualLabel: (command: string) => `${command} manuale`,
    failedTitle: (label: string) => `Fallito: ${label}`,
    dataErrorsTitle: (label: string) => `Errori nei dati: ${label}`,
    succeededTitle: (label: string) => `Completato: ${label}`,
    skippedTitle: (label: string) => `Saltato: ${label}`,
    smartTitle: (config: string) => `Avviso SMART: ${config}`,
    config: (name: string) => `Configurazione: ${name}`,
    changes: (c: NonNullable<RunReport["changes"]>) =>
      `${c.added} aggiunti, ${c.updated} aggiornati, ${c.removed} rimossi, ${c.moved} spostati`,
    errors: (io: number, data: number) => `${io} errori di I/O, ${data} errori nei dati`,
    fixCounts: (recovered: number, unrecoverable: number) =>
      `${recovered} recuperati, ${unrecoverable} non recuperabili`,
    notRun: "non eseguito",
    dataErrorsHint: "I blocchi segnati come danneggiati si possono riparare con «Ripara e verifica» nella dashboard.",
    skip: {
      job_running: "Era in esecuzione un altro job.",
      too_many_deleted: (count: number, max: number) =>
        `diff segnala ${count} file eliminati, più del limite di ${max}. Verifica che non manchi un disco, poi avvia il sync manualmente.`,
      too_many_updated: (count: number, max: number) =>
        `diff segnala ${count} file modificati, più del limite di ${max}. Se non hai modificato così tanti file, controllali prima del prossimo sync: un ransomware cifra i file sul posto e un sync sovrascriverebbe la loro parità. Se le modifiche sono tue, avvia il sync manualmente.`,
      diff_failed: (error: string) => `diff non riuscito: ${error}`,
      recovery_in_progress: "Un disco è in sostituzione; i job pianificati sono in pausa fino al suo sync.",
      disk_missing: (disks: string) =>
        `Il disco ${disks} manca o è vuoto, probabilmente non è montato. Un sync rimuoverebbe i suoi file dalla parità. Monta il disco, poi il prossimo job riprende normalmente.`,
    },
    smartReason: (reason: SmartReason) => {
      switch (reason.kind) {
        case "status":
          return {
            FAIL: "il disco segnala da solo un guasto",
            PREFAIL: "un valore di pre-guasto è sotto la sua soglia",
            LOGFAIL: "un valore di pre-guasto è stato sotto la sua soglia in passato",
            LOGERR: "voci nel registro errori del disco",
            SELFERR: "un autotest SMART non è riuscito",
          }[reason.status as string] + ` (SMART ${reason.status})`;
        case "failure_probability":
          return `probabilità di guasto del ${String(reason.percent).replace(".", ",")} % all'anno`;
        case "temperature":
          return `${reason.celsius} °C`;
        case "sectors":
          return `${reason.count} settori ${
            { reallocated: "riallocati", pending: "in sospeso", uncorrectable: "non correggibili" }[reason.attribute]
          }`;
        case "errors":
          return {
            reported_uncorrectable: `${reason.count} errori di lettura non correggibili`,
            crc: `${reason.count} errori di trasferimento (CRC)`,
            medium: `${reason.count} errori del supporto`,
          }[reason.attribute];
        case "wear":
          return `${reason.percent} % della durata prevista dell'SSD consumata`;
        case "unreadable":
          return "impossibile leggere i dati SMART";
      }
    },
    smartHint: {
      replace: "Conviene sostituire il disco prima che si guasti.",
      cable: "Gli errori di trasferimento di solito dipendono dal cavo o dal backplane; sostituiscilo se il contatore continua a salire.",
      cooling: "Migliora il raffreddamento del disco.",
      access: "Un disco illeggibile non viene monitorato. Verifica che sia collegato; in Docker SMART richiede un container con --privileged.",
    },
    degraded: (disk: string) => `${disk}: il filesystem è in modalità degradata, manca un dispositivo (btrfs, bcachefs o mdadm)`,
    degradedHint:
      "I dati sono ancora leggibili, ma il filesystem ha perso la propria ridondanza. Ricollega o sostituisci il dispositivo mancante e ripara il filesystem.",
  },
} as const;

const COMMAND_LABEL: Partial<Record<SnapRaidCommand, string>> = {
  sync: "Sync",
  scrub: "Scrub",
  touch: "Touch",
  fix: "Fix",
  check: "Check",
  smart: "SMART",
  status: "Status",
  diff: "Diff",
};

const commandLabel = (command: SnapRaidCommand) => COMMAND_LABEL[command] ?? command;

const formatDuration = (seconds: number): string => {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

// The reason SnapRAID gave up, e.g. a missing disk
const fatalMessage = (log: string): string | undefined => {
  const tag = parseLogTags(log).find((t) => t.name === "msg" && t.values[0] === "fatal");
  return tag ? unescapeTagValue(restOf(tag.values, 1)) : undefined;
};

const hasErrors = (report: RunReport) => report.ioErrors + report.dataErrors > 0;

const stepLine = (lang: Language, report: RunReport): string => {
  const t = TEXT[lang];
  const details = [
    report.changes && t.changes(report.changes),
    hasErrors(report) && t.errors(report.ioErrors, report.dataErrors),
    report.command === "fix" && t.fixCounts(report.recovered ?? 0, report.unrecoverable ?? 0),
    !isSuccessful(report.result) && (report.error ?? fatalMessage(report.log)),
  ].filter(Boolean);
  return `${commandLabel(report.command)}: ${t.result[report.result]} (${formatDuration(report.durationSec)})` +
    (details.length ? `\n  ${details.join("\n  ")}` : "");
};

/**
 * One notification for a run of one or more commands, the most severe outcome wins
 */
export const buildRunNotification = (
  lang: Language,
  label: string,
  configPath: string,
  reports: RunReport[],
  notRun: SnapRaidCommand[] = [],
): Notification | null => {
  const t = TEXT[lang];
  // Stopped on request, nobody needs to be told
  if (reports.some((report) => report.result === "aborted")) return null;

  const lines = [
    ...reports.map((report) => stepLine(lang, report)),
    ...notRun.map((command) => `${commandLabel(command)}: ${t.notRun}`),
    "",
    t.config(basename(configPath)),
  ];

  if (reports.some(hasErrors)) {
    return {
      event: "data_errors",
      severity: "error",
      title: t.dataErrorsTitle(label),
      message: [...lines, "", t.dataErrorsHint].join("\n"),
    };
  }
  if (reports.some((report) => !isSuccessful(report.result))) {
    return { event: "job_failed", severity: "error", title: t.failedTitle(label), message: lines.join("\n") };
  }
  return { event: "job_succeeded", severity: "info", title: t.succeededTitle(label), message: lines.join("\n") };
};

export const buildSkipNotification = (
  lang: Language,
  label: string,
  configPath: string,
  outcome: ScheduleOutcome,
): Notification => {
  const t = TEXT[lang];
  const reason = (() => {
    switch (outcome.skipReason) {
      case "too_many_deleted":
        return t.skip.too_many_deleted(outcome.deletedFiles ?? 0, outcome.limit ?? 0);
      case "too_many_updated":
        return t.skip.too_many_updated(outcome.updatedFiles ?? 0, outcome.limit ?? 0);
      case "diff_failed":
        return t.skip.diff_failed(outcome.error ?? "");
      case "recovery_in_progress":
        return t.skip.recovery_in_progress;
      case "disk_missing":
        return t.skip.disk_missing((outcome.disks ?? []).join(", "));
      default:
        return t.skip.job_running;
    }
  })();
  return {
    event: "schedule_skipped",
    severity: "warning",
    title: t.skippedTitle(label),
    message: [reason, "", t.config(basename(configPath))].join("\n"),
  };
};

// ====================
// SMART
// ====================

const STATE_FILE = "notifications-state.json";

interface NotificationState {
  // Last reported problem per disk, a disk is reported again only when it changes
  smart: Record<string, string>;
}

const smartKey = (configPath: string, disk: SmartDiskInfo) =>
  `${configPath}|${disk.name}|${disk.serial ?? disk.device}`;

/**
 * Disks with a new or changed problem, and the state to remember for the config
 */
export const diffSmartProblems = (
  configPath: string,
  disks: SmartDiskInfo[],
  threshold: number,
  previous: Record<string, string>,
): { report: Array<{ disk: SmartDiskInfo; assessment: SmartAssessment }>; state: Record<string, string> } => {
  const ownKeys = (key: string) => key.startsWith(`${configPath}|`);
  const state = Object.fromEntries(Object.entries(previous).filter(([key]) => !ownKeys(key)));
  const report: Array<{ disk: SmartDiskInfo; assessment: SmartAssessment }> = [];
  const awake = new Set(disks.filter((disk) => !disk.standby).map((disk) => smartKey(configPath, disk)));

  disks.forEach((disk) => {
    const assessment = assessSmart(disk, threshold);
    const problem = smartSignature(assessment);
    const key = smartKey(configPath, disk);

    if (disk.standby) {
      // SnapRAID shows nothing of a sleeping disk, so what is known by its name stays, its serial may be missing;
      // `awake` spares the other devices of a split parity. snapraid-daemon sends the last values, matched by serial
      const known = Object.entries(previous).filter(([other]) =>
        problem && disk.serial
          ? other === key
          : other.startsWith(`${configPath}|${disk.name}|`) && !awake.has(other)
      );
      if (known.length > 0) {
        const stored = known.flatMap(([, signature]) => signature.split("|"));
        // Level first, then the reasons; a sleeping disk has no status
        const reasons = problem?.split("|").slice(1) ?? [];
        const escalated = assessment.level === "critical" && !stored.includes("critical");
        if (!escalated && reasons.every((reason) => stored.includes(reason))) {
          Object.assign(state, Object.fromEntries(known));
          return;
        }
        // The status stays, so waking up is not reported a second time
        const level = stored.includes("critical") ? "critical" : assessment.level;
        const status = stored.filter((part) => part.startsWith("status:"));
        state[key] = [level, ...status, ...reasons].join("|");
        report.push({ disk, assessment });
        return;
      }
    }

    if (!problem) return;
    state[key] = problem;
    if (previous[key] !== problem) report.push({ disk, assessment });
  });
  return { report, state };
};

const degradedKey = (configPath: string, disk: string) => `${configPath}|degraded|${disk}`;

/**
 * Disks whose filesystem newly runs degraded, and the state to remember for the config
 */
export const diffDegradedDisks = (
  configPath: string,
  degraded: string[],
  previous: Record<string, string>,
): { report: string[]; state: Record<string, string> } => ({
  report: degraded.filter((disk) => !previous[degradedKey(configPath, disk)]),
  state: Object.fromEntries(degraded.map((disk) => [degradedKey(configPath, disk), "degraded"])),
});

const loadState = async (): Promise<NotificationState> => {
  const path = resolveFromBase(STATE_FILE);
  if (!existsSync(path)) return { smart: {} };
  try {
    return { smart: {}, ...JSON.parse(await readFile(path, "utf8")) };
  } catch {
    return { smart: {} };
  }
};

const saveState = (state: NotificationState) =>
  writeTextFileAtomic(resolveFromBase(STATE_FILE), JSON.stringify(state, null, 2));

// ====================
// Entry points, never throw: a failed notification must not fail the job
// ====================

const safely = async (what: string, fn: () => Promise<void>) => {
  try {
    await fn();
  } catch (error) {
    console.error(`Failed to send ${what} notification:`, error);
  }
};

/**
 * Ping the heartbeat URL after a scheduled run that succeeded; skipped and failed runs send none
 */
export const heartbeatAfterRun = (
  reports: RunReport[],
  notRun: string[],
  load = loadNotificationSettings,
  ping = pingHeartbeat,
): Promise<void> =>
  safely("heartbeat", async () => {
    const settings = await load();
    if (!settings.heartbeat.enabled || reports.length === 0 || notRun.length > 0) return;
    if (!reports.every((report) => isSuccessful(report.result))) return;
    await ping(settings);
  });

export const notifyRun = (
  label: string,
  configPath: string,
  reports: RunReport[],
  notRun: SnapRaidCommand[] = [],
): Promise<void> =>
  safely("run", async () => {
    const settings = await loadNotificationSettings();
    const notification = buildRunNotification(settings.language, label, configPath, reports, notRun);
    if (notification) await notify(notification);
  });

/**
 * A job started in the UI, only reported when the settings ask for it
 */
export const notifyManualRun = (configPath: string, report: RunReport): Promise<void> =>
  safely("run", async () => {
    const settings = await loadNotificationSettings();
    if (!settings.includeManualJobs) return;
    const label = TEXT[settings.language].manualLabel(commandLabel(report.command));
    const notification = buildRunNotification(settings.language, label, configPath, [report]);
    if (notification) await notify(notification);
  });

export const notifySkipped = (
  label: string,
  configPath: string,
  outcome: ScheduleOutcome,
): Promise<void> =>
  safely("skip", async () => {
    const settings = await loadNotificationSettings();
    await notify(buildSkipNotification(settings.language, label, configPath, outcome));
  });

export const notifySmart = (configPath: string, disks: SmartDiskInfo[], degraded: string[] = []): Promise<void> =>
  safely("SMART", async () => {
    const settings = await loadNotificationSettings();
    const state = await loadState();
    const { report, state: smart } = diffSmartProblems(
      configPath,
      disks,
      settings.smartFailureThreshold,
      state.smart,
    );
    const newlyDegraded = diffDegradedDisks(configPath, degraded, state.smart);
    await saveState({ ...state, smart: { ...smart, ...newlyDegraded.state } });
    if (report.length === 0 && newlyDegraded.report.length === 0) return;

    const t = TEXT[settings.language];
    const lines = [
      ...newlyDegraded.report.map(t.degraded),
      ...report.map(({ disk, assessment }) =>
        `${disk.name} (${[disk.device, disk.model, disk.serial].filter(Boolean).join(", ")}): ` +
        assessment.reasons.map(t.smartReason).join(", ")
      ),
    ];
    const hints = [
      ...(newlyDegraded.report.length > 0 ? [t.degradedHint] : []),
      ...smartHints(report.map(({ assessment }) => assessment)).map((hint) => t.smartHint[hint]),
    ];
    await notify({
      event: "smart_warning",
      severity: newlyDegraded.report.length > 0 || report.some(({ assessment }) => assessment.level === "critical")
        ? "error"
        : "warning",
      title: t.smartTitle(basename(configPath)),
      message: [...lines, "", ...hints].join("\n"),
    });
  });
