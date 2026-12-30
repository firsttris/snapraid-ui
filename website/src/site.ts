/** What several files of the website need: address, repository, languages, descriptions. */

export const SITE = "https://firsttris.github.io/snapraid-ui";
export const REPO = "https://github.com/firsttris/snapraid-ui";
export const LANGUAGES = { en: "English", de: "Deutsch" };
export const DESCRIPTION =
  "SnapRAID UI, a web interface for SnapRAID: run and schedule sync, scrub and check, watch SMART health, get notified, manage disks and configurations.";
const DESCRIPTION_DE =
  "SnapRAID UI, eine Weboberfläche für SnapRAID: Sync, Scrub und Check starten und planen, SMART im Blick behalten, Platten und Konfigurationen verwalten.";

/** Search engines read the start page as a free application (schema.org) */
const software = (lang: string, home: string, description: string) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "SnapRAID UI",
  url: home,
  description,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Linux, Docker, Podman",
  inLanguage: lang,
  isAccessibleForFree: true,
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  downloadUrl: "https://hub.docker.com/r/tristanteu/snapraid-ui",
  installUrl: `${SITE}/installation.html`,
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
});

export const structuredData = {
  en: software("en", `${SITE}/`, DESCRIPTION),
  de: software("de", `${SITE}/de/`, DESCRIPTION_DE),
};
