// A summary of each month by notification: what ran, how current the scrub is, how full the array is and
// what changed in the SMART values. It also says that everything is fine, which no other message does.
import { readFile } from "node:fs/promises";
import type {
  NotificationSettings,
  SmartHistoryPoint,
  SnapRaidCommand,
  SnapRaidStatus,
  UsagePoint,
} from "@shared/types.ts";
import { resolveFromBase } from "../config/config.ts";
import type { PastRun } from "../snapraid/run-history.ts";
import { writeTextFileAtomic } from "../system/atomic-write.ts";
import type { Notification } from "./notifications.ts";

type Language = NotificationSettings["language"];

export interface ArrayReport {
  name: string;
  runs: PastRun[];
  status?: SnapRaidStatus;
  usage: UsagePoint[];
  smart: Record<string, SmartHistoryPoint[]>;
}

const COMMANDS: Array<[SnapRaidCommand, string]> = [["sync", "Sync"], ["scrub", "Scrub"], ["check", "Check"], ["fix", "Fix"]];

const TEXT = {
  en: {
    title: (period: string) => `SnapRAID report ${period}`,
    ok: (n: number) => `${n} OK`,
    failed: (n: number) => `${n} failed`,
    aborted: (n: number) => `${n} aborted`,
    skipped: (n: number) => `${n} skipped`,
    noRuns: "No sync ran",
    badBlocks: (n: number) => `Bad blocks: ${n}, repair them on the dashboard`,
    scrubbed: (percent: number) => `Scrubbed since the last sync: ${percent}%`,
    oldest: (days: number) => `oldest block ${days} ${days === 1 ? "day" : "days"} ago`,
    usage: (used: string, total: string, percent: number) => `Used: ${used} of ${total} (${percent}%)`,
    grown: (size: string) => `${size} in this period`,
    fullIn: (months: number) => `full in about ${months} ${months === 1 ? "month" : "months"} at this rate`,
    smartUnchanged: "SMART: no value got worse",
    smartNone: "SMART: no data in this period",
    metric: {
      reallocated: "reallocated sectors",
      pending: "pending sectors",
      crc: "transfer errors (CRC)",
      mediaErrors: "media errors",
      wear: "SSD wear %",
    },
    hottest: (disk: string, celsius: number) => `Hottest disk: ${disk}, ${celsius} °C`,
  },
  de: {
    title: (period: string) => `SnapRAID-Bericht ${period}`,
    ok: (n: number) => `${n} OK`,
    failed: (n: number) => `${n} fehlgeschlagen`,
    aborted: (n: number) => `${n} abgebrochen`,
    skipped: (n: number) => `${n} übersprungen`,
    noRuns: "Kein Sync gelaufen",
    badBlocks: (n: number) => `Fehlerhafte Blöcke: ${n}, im Dashboard reparieren`,
    scrubbed: (percent: number) => `Seit dem letzten Sync geprüft: ${percent} %`,
    oldest: (days: number) => `ältester Block vor ${days} ${days === 1 ? "Tag" : "Tagen"}`,
    usage: (used: string, total: string, percent: number) => `Belegt: ${used} von ${total} (${percent} %)`,
    grown: (size: string) => `${size} in diesem Zeitraum`,
    fullIn: (months: number) => `in diesem Tempo in etwa ${months} ${months === 1 ? "Monat" : "Monaten"} voll`,
    smartUnchanged: "SMART: kein Wert hat sich verschlechtert",
    smartNone: "SMART: keine Daten in diesem Zeitraum",
    metric: {
      reallocated: "reallozierte Sektoren",
      pending: "ausstehende Sektoren",
      crc: "Übertragungsfehler (CRC)",
      mediaErrors: "Medienfehler",
      wear: "SSD-Verschleiß %",
    },
    hottest: (disk: string, celsius: number) => `Wärmste Platte: ${disk}, ${celsius} °C`,
  },
  it: {
    title: (period: string) => `Rapporto SnapRAID ${period}`,
    ok: (n: number) => `${n} OK`,
    failed: (n: number) => `${n} falliti`,
    aborted: (n: number) => `${n} interrotti`,
    skipped: (n: number) => `${n} saltati`,
    noRuns: "Nessun sync eseguito",
    badBlocks: (n: number) => `Blocchi danneggiati: ${n}, riparali dalla dashboard`,
    scrubbed: (percent: number) => `Verificato dall'ultimo sync: ${percent} %`,
    oldest: (days: number) => `blocco più vecchio ${days} ${days === 1 ? "giorno" : "giorni"} fa`,
    usage: (used: string, total: string, percent: number) => `Usato: ${used} di ${total} (${percent} %)`,
    grown: (size: string) => `${size} in questo periodo`,
    fullIn: (months: number) => `pieno tra circa ${months} ${months === 1 ? "mese" : "mesi"} a questo ritmo`,
    smartUnchanged: "SMART: nessun valore è peggiorato",
    smartNone: "SMART: nessun dato in questo periodo",
    metric: {
      reallocated: "settori riallocati",
      pending: "settori in sospeso",
      crc: "errori di trasferimento (CRC)",
      mediaErrors: "errori del supporto",
      wear: "usura SSD %",
    },
    hottest: (disk: string, celsius: number) => `Disco più caldo: ${disk}, ${celsius} °C`,
  },
};

const METRICS = ["reallocated", "pending", "crc", "mediaErrors", "wear"] as const;
const DAY_MS = 24 * 60 * 60_000;
// Further away the forecast says nothing
const MAX_FORECAST_MONTHS = 24;

const formatSize = (lang: Language, gb: number): string => {
  const [value, unit] = Math.abs(gb) >= 1000 ? [gb / 1000, "TB"] : [gb, "GB"];
  return `${value.toLocaleString(lang, { maximumFractionDigits: unit === "TB" ? 2 : 0 })} ${unit}`;
};

const runLines = (lang: Language, runs: PastRun[]): string[] => {
  const t = TEXT[lang];
  const lines = COMMANDS.flatMap(([command, label]) => {
    const own = runs.filter((run) => run.command === command);
    if (own.length === 0) return [];
    const count = (...results: Array<PastRun["result"]>) => own.filter((run) => results.includes(run.result)).length;
    const parts = [
      [count("ok", "warning"), t.ok],
      [count("error", "incomplete"), t.failed],
      [count("aborted"), t.aborted],
      [count("skipped"), t.skipped],
    ] as const;
    return [`${label}: ${parts.filter(([n]) => n > 0).map(([n, text]) => text(n)).join(", ")}`];
  });
  const synced = runs.some((run) => run.command === "sync" && run.result !== "skipped");
  return synced ? lines : [t.noRuns, ...lines];
};

const usageLines = (lang: Language, points: UsagePoint[]): string[] => {
  const t = TEXT[lang];
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return [];
  const total = last.usedGB + last.freeGB;
  const parts = [t.usage(formatSize(lang, last.usedGB), formatSize(lang, total), Math.round((last.usedGB / total) * 100))];
  const grown = last.usedGB - first.usedGB;
  const days = (Date.parse(last.date) - Date.parse(first.date)) / DAY_MS;
  if (days > 0) parts.push(t.grown(`${grown >= 0 ? "+" : ""}${formatSize(lang, grown)}`));
  if (days >= 14 && grown > 0) {
    const months = Math.max(1, Math.round(last.freeGB / (grown / days) / 30));
    if (months <= MAX_FORECAST_MONTHS) parts.push(t.fullIn(months));
  }
  return [parts.join(", ")];
};

const smartLines = (lang: Language, disks: Record<string, SmartHistoryPoint[]>): { lines: string[]; worse: boolean } => {
  const t = TEXT[lang];
  const seen = Object.entries(disks).filter(([, points]) => points.length > 0);
  if (seen.length === 0) return { lines: [t.smartNone], worse: false };

  const worse = seen.flatMap(([disk, points]) =>
    METRICS.flatMap((metric) => {
      const values = points.flatMap((point) => point[metric] ?? []);
      const [from, to] = [values.at(0), values.at(-1)];
      return from !== undefined && to !== undefined && to > from
        ? [{ metric, text: `SMART ${disk}: ${t.metric[metric]} ${from} → ${to}` }]
        : [];
    })
  );
  const hottest = seen
    .flatMap(([disk, points]) => points.map((point) => ({ disk, celsius: point.temperature ?? 0 })))
    .reduce((max, reading) => (reading.celsius > max.celsius ? reading : max));
  return {
    lines: [
      ...(worse.length > 0 ? worse.map(({ text }) => text) : [t.smartUnchanged]),
      ...(hottest.celsius > 0 ? [t.hottest(hottest.disk, hottest.celsius)] : []),
    ],
    // An SSD wears a little all the time
    worse: worse.some(({ metric }) => metric !== "wear"),
  };
};

/**
 * The report over [from, to)
 */
export const buildReport = (
  lang: Language,
  period: string,
  arrays: ArrayReport[],
  from: Date,
  to: Date,
): Notification => {
  const t = TEXT[lang];
  const inPeriod = (time: string) => Date.parse(time) >= from.getTime() && Date.parse(time) < to.getTime();
  let attention = false;

  const sections = arrays.map(({ name, runs, status, usage, smart }) => {
    const ownRuns = runs.filter((run) => inPeriod(run.timestamp));
    const smartReport = smartLines(
      lang,
      Object.fromEntries(Object.entries(smart).map(([disk, points]) => [disk, points.filter((p) => inPeriod(p.date))])),
    );
    const badBlocks = status?.badBlocks ?? 0;
    attention ||= badBlocks > 0 || smartReport.worse ||
      ownRuns.some((run) => run.result === "error" || run.result === "incomplete");
    const scrub = [
      status?.scrubPercentage !== undefined && t.scrubbed(Math.round(status.scrubPercentage)),
      status?.oldestScrubDays !== undefined && t.oldest(status.oldestScrubDays),
    ].filter(Boolean);
    return [
      name,
      ...[
        ...runLines(lang, ownRuns),
        ...(badBlocks > 0 ? [t.badBlocks(badBlocks)] : []),
        ...(scrub.length > 0 ? [scrub.join(", ")] : []),
        ...usageLines(lang, usage.filter((point) => inPeriod(point.date))),
        ...smartReport.lines,
      ].map((line) => `  ${line}`),
    ].join("\n");
  });

  return {
    event: "monthly_report",
    severity: attention ? "warning" : "info",
    title: t.title(period),
    message: sections.join("\n\n"),
  };
};

const STATE_FILE = "monthly-report.json";
const SEND_HOUR = 9;
const CHECK_INTERVAL_MS = 30 * 60_000;

const monthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

/**
 * The month to report now, null when there is none: from the 1st at 9:00 the month before, once. A server
 * that was off then reports when it is back.
 */
export const monthToReport = (now: Date, reported: string | undefined): { from: Date; to: Date; key: string } | null => {
  const to = new Date(now.getFullYear(), now.getMonth(), 1);
  if (now.getTime() < to.getTime() + SEND_HOUR * 60 * 60_000) return null;
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const key = monthKey(from);
  return reported === key ? null : { from, to, key };
};

const loadReported = async (): Promise<string | undefined> => {
  try {
    return JSON.parse(await readFile(resolveFromBase(STATE_FILE), "utf8")).reported;
  } catch {
    return undefined;
  }
};

/**
 * Looks every half hour whether a month is over. The first start only remembers the current state, a month
 * SnapRAID UI has not seen would make an empty report.
 */
export const startMonthlyReport = (send: (from: Date, to: Date) => Promise<void>): void => {
  let checking = false;
  const check = async () => {
    if (checking) return;
    checking = true;
    try {
      const reported = await loadReported();
      const month = monthToReport(new Date(), reported);
      if (!month) return;
      // Remembered first: better none than the same one every half hour
      await writeTextFileAtomic(resolveFromBase(STATE_FILE), JSON.stringify({ reported: month.key }));
      if (reported !== undefined) await send(month.from, month.to);
    } catch (error) {
      console.error("Failed to send the monthly report:", error);
    } finally {
      checking = false;
    }
  };
  check();
  setInterval(check, CHECK_INTERVAL_MS).unref();
};

export const periodLabel = (lang: Language, from: Date): string =>
  from.toLocaleDateString(lang, { month: "long", year: "numeric" });
