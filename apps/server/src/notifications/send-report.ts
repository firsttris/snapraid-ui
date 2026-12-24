import type { NotificationTestResult } from "@shared/types.ts";
import { reportSources } from "../integrations/array-snapshot.ts";
import { buildReport, periodLabel } from "./monthly-report.ts";
import { deliver, loadNotificationSettings } from "./notifications.ts";

/**
 * The report of [from, to) to every enabled channel; named after the month when it covers one
 */
export const sendReport = async (from: Date, to: Date): Promise<NotificationTestResult[]> => {
  const settings = await loadNotificationSettings();
  const { language } = settings;
  const isMonth = from.getDate() === 1 && to.getDate() === 1 && to.getHours() === 0;
  const day = (date: Date) => date.toLocaleDateString(language, { day: "numeric", month: "numeric", year: "numeric" });
  const period = isMonth ? periodLabel(language, from) : `${day(from)} – ${day(to)}`;
  const results = await deliver(settings, buildReport(language, period, await reportSources(), from, to));
  results
    .filter((result) => !result.ok)
    .forEach((result) => console.error(`Report via ${result.channel} failed: ${result.error}`));
  return results;
};
