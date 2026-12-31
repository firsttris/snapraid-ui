/**
 * Checks the built website; what is checked is in @speicherstadt/docs/check: links and anchors, the data for search
 * engines, Markdown left as text, the date under every page, no fonts from elsewhere.
 */
import { join } from "node:path";
import { runCheck } from "@speicherstadt/docs/check";
import { LANGUAGES, SITE } from "../src/site.ts";

await runCheck(join(import.meta.dirname, "../dist"), {
  site: SITE,
  languages: Object.keys(LANGUAGES),
  required: [
    ["index.html", "application/ld+json"],
    ["de/index.html", "application/ld+json"],
    ["index.html", "showcase-hero"],
    ["de/overview.html", `hreflang="en" href="${SITE}/overview.html"`],
  ],
});
