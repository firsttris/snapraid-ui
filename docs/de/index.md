---
title: Eine Weboberfläche für SnapRAID
description: >-
  SnapRAID UI startet und plant Sync, Scrub und Check, behält SMART im Blick, stellt Dateien wieder
  her und führt durch den Plattentausch. Selbst gehostet, ein Docker-Image mit SnapRAID 15.
hide:
  - navigation
  - toc
---

<div class="showcase-hero" markdown>

<p class="showcase-kicker">SnapRAID, selbst gehostet, im Browser</p>

# Dein Array auf einen Blick, nicht in einer Logdatei. { #your-array-at-a-glance-not-in-a-log-file }

<p class="showcase-claim">Sync, Scrub und Zeitpläne, deine Platten und ihr SMART-Zustand im Blick, Dateien
wiederherstellen und eine ausgefallene Platte ersetzen, aus jedem Browser. Ein Docker-Image mit SnapRAID 15
inklusive oder ein Installer.</p>

[Loslegen](../installation.md){ .md-button .md-button--primary } [Quellcode auf GitHub](https://github.com/firsttris/snapraid-ui){ .md-button }

<p class="showcase-hinweis" markdown>Deine vorhandene snapraid.conf, das unveränderte snapraid-Programm, Open Source. [Alle Seiten im Überblick](overview.md)</p>

</div>

<div class="showcase-shot showcase-shot--hero" markdown>
![Dashboard von SnapRAID UI: Zustand des Arrays, letzter Sync und Scrub, Scrub-Abdeckung, nächster Job und Belegung je Platte](../screenshot.png#only-light){ width="2560" height="1800" }
![Dashboard von SnapRAID UI: Zustand des Arrays, letzter Sync und Scrub, Scrub-Abdeckung, nächster Job und Belegung je Platte](../screenshot-dark.png#only-dark){ width="2560" height="1800" }
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Integrität</span>

## Ist noch alles intakt? { #is-everything-still-intact }

Was Aufmerksamkeit braucht, wie viel des Arrays ein Scrub geprüft hat und wie alt die geprüften Blöcke sind,
statt der Ausgabe von `snapraid status`. Defekte Blöcke werden mit einem Klick repariert und überprüft.

[Integrität](../usage.md#integrity)
</div>
<div class="showcase-shot" markdown>
![Seite „Integrität“: was Aufmerksamkeit braucht, Scrub-Abdeckung und Alter der geprüften Blöcke](../screenshots/integrity.png){ width="2560" height="2300" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">SMART</span>

## Die nächste ausfallende Platte erkennen, bevor es so weit ist { #the-next-disk-to-fail-before-it-does }

Zustand, Temperatur und Ausfallwahrscheinlichkeit je Platte, Attribute in einfachen Worten erklärt, kurze und
lange Selbsttests im Browser und eine Warnung vor einer nicht eingehängten Platte, bevor ein Sync ihre Dateien
aus der Parität entfernt.

[SMART und Plattenzustand](../smart.md)
</div>
<div class="showcase-shot" markdown>
![SMART-Überwachung mit Zustand, Temperatur und Ausfallwahrscheinlichkeit je Platte](../screenshots/smart.png){ width="2560" height="2420" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Zeitpläne</span>

## Die nächtliche Routine, ohne Crontab { #the-nightly-routine-without-a-crontab }

Touch, Sync, dann Scrub, jede Nacht. Cron-Zeitpläne, ohne eine Crontab zu bearbeiten, ein Sync-Schutz gegen
Massenlöschungen und *Nächsten Lauf überspringen* oder *Jetzt ausführen*, wenn du es brauchst.

[Zeitpläne](../scheduling.md)
</div>
<div class="showcase-shot" markdown>
![Geplante Jobs: nächtlicher Sync mit Touch und Scrub, wöchentlicher Scrub, SMART-Prüfung](../screenshots/schedules.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Dateien</span>

## Versehentlich gelöscht? Zurück aus der Parität { #deleted-by-mistake-back-from-parity }

Was der nächste Sync festhalten würde: neue Dateien mit Ordnergrößen, gelöschte, geänderte und verschobene.
Gelöschte und geänderte Dateien kommen im Stand des letzten Syncs zurück, aus einer Liste gewählt, mit
Besitzer und Rechten ihres Ordners.

[Änderungen und Dateien wiederherstellen](../usage.md#files)
</div>
<div class="showcase-shot" markdown>
![Änderungen seit dem letzten Sync: neue Dateien mit Summen je Ordner](../screenshots/changes.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature" markdown>
<div markdown>
<span class="showcase-kicker">Benachrichtigungen</span>

## Bescheid wissen, bevor eine zweite Platte ausfällt { #hear-about-it-before-a-second-disk-fails }

ntfy, E-Mail oder Webhook, wenn ein Job fehlschlägt, Datenfehler auftauchen oder eine Platte SMART-Warnungen
zeigt, und ein Heartbeat für healthchecks.io oder Uptime Kuma.

[Benachrichtigungen](../notifications.md)
</div>
<div class="showcase-shot" markdown>
![Benachrichtigungskanäle und Ereignisse: ntfy, E-Mail und Webhook](../screenshots/notifications.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-feature showcase-feature--flip" markdown>
<div markdown>
<span class="showcase-kicker">Logs</span>

## Jeder Lauf mit seinem Ergebnis { #every-run-with-its-result }

Jeder Sync, Scrub und Check mit Ergebnis, Zahlen und Rohausgabe, durchsuchbar und filterbar, mit
Aufbewahrungsfrist.

[Logs](../logs.md)
</div>
<div class="showcase-shot" markdown>
![Log-Verlauf: jeder Lauf mit Ergebnis, Zahlen und Rohausgabe](../screenshots/logs.png){ width="2560" height="1800" loading="lazy" }
</div>
</div>

<div class="showcase-center" markdown>

<span class="showcase-kicker">Automatisierung</span>

## Neben dem, was du schon betreibst { #next-to-what-you-already-run }

</div>

<div class="showcase-cards" markdown>
<div markdown>
**Docker-Container**

Während Sync und Scrub pausiert, damit sich unter SnapRAID keine Datei ändert. [Automatisierung](../automation.md#pause-docker-containers)
</div>
<div markdown>
**Spindown**

Untätige Platten fahren herunter; Status, geschützte Dateien und Duplikate kommen aus der Content-Datei.
[Platten herunterfahren](../automation.md#spin-down-idle-disks)
</div>
<div markdown>
**Home Assistant und Prometheus**

Jedes Array als Gerät per MQTT-Discovery, dazu Prometheus-Metriken. [Home Assistant](../automation.md#home-assistant)
</div>
<div markdown>
**KI-Agenten (MCP)**

Frag Claude, wie es deinem Array geht; er liest nur, bis du Aktionen erlaubst.
[KI-Agenten](../automation.md#ai-agents-mcp)
</div>
</div>

<div class="showcase-center" markdown>

## Und warum SnapRAID UI? { #and-why-snapraid-ui }

<p class="showcase-claim">Deine Platten haben mehr verdient als einen Cronjob und eine Logdatei, die niemand liest.</p>

</div>

<div class="showcase-cards showcase-cards--sechs" markdown>
<div markdown>
**Dein Setup bleibt**

Deine `snapraid.conf`, Paritäts- und Content-Dateien bleiben, wie sie sind; jederzeit zurück auf die Kommandozeile.
</div>
<div markdown>
**Durch die schweren Teile geführt**

Assistenten, um ein Array einzurichten, eine ausgefallene Platte zu ersetzen oder eine zu entfernen. [Platten verwalten](../disks.md)
</div>
<div markdown>
**SnapRAID 15 inklusive**

Image und Installer bringen SnapRAID 14 oder neuer mit, für sein strukturiertes Log.
</div>
<div markdown>
**Sicher erreichbar**

Optionale Anmeldung mit Passkeys oder hinter einem Authentifizierungs-Proxy. [Sicherheit](../security.md)
</div>
<div markdown>
**Auch auf dem Handy**

Hell und dunkel, als App installierbar, Englisch, Deutsch und Italienisch.
</div>
<div markdown>
**Open Source**

AGPL-3.0; Issues und Pull Requests willkommen. [Entwicklung](../development.md)
</div>
</div>

<div class="showcase-hero" markdown>

## Deine Platten. <span class="showcase-akzent">An einem Ort.</span> { #your-disks-in-one-place }

<p class="showcase-claim">Ein Container für amd64 und arm64 mit SnapRAID 15 und smartctl oder ein systemd-Dienst
aus dem Installer:</p>

```bash
curl -fsSL https://github.com/firsttris/snapraid-ui/releases/latest/download/install.sh | sudo sh
```

[Installieren](../installation.md){ .md-button .md-button--primary } [Docker Compose](../installation.md#docker-compose){ .md-button }

</div>
