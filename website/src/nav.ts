import type { Nav } from "@speicherstadt/docs";

/**
 * The sidebar: file without .md, then its English and German name, also the title of a page without its own `title:`.
 * A new page in docs/ is added here.
 */
export const nav: Nav = [
  ["index", "Start", "Start"],
  ["overview", "Overview", "Übersicht"],
  {
    label: ["Getting started", "Erste Schritte"],
    items: [
      ["installation", "Installation", "Installation"],
      ["configuration", "Configuration", "Konfiguration"],
      ["security", "Security", "Sicherheit"],
    ],
  },
  {
    label: ["Using SnapRAID UI", "SnapRAID UI benutzen"],
    items: [
      ["usage", "Using SnapRAID UI", "Die Oberfläche"],
      ["scheduling", "Scheduling", "Zeitpläne"],
      ["notifications", "Notifications", "Benachrichtigungen"],
      ["automation", "Automation", "Automatisierung"],
      ["smart", "SMART & disk health", "SMART und Plattenzustand"],
      ["logs", "Logs", "Logs"],
      ["disks", "Managing disks", "Platten verwalten"],
      ["troubleshooting", "Troubleshooting", "Fehlerbehebung"],
    ],
  },
  {
    label: ["Behind the scenes", "Hinter den Kulissen"],
    items: [
      ["architecture", "Architecture", "Architektur"],
      ["development", "Development", "Entwicklung"],
    ],
  },
];
