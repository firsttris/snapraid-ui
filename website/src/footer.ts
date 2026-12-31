import type { Footer } from "@speicherstadt/docs";
import { REPO } from "./site.ts";

export const footer: Footer = {
  claim: {
    en: "A web interface for SnapRAID, self-hosted.",
    de: "Eine Weboberfläche für SnapRAID, selbst gehostet.",
  },
  columns: [
    {
      title: { en: "Project", de: "Projekt" },
      links: [
        { label: { en: "Source code on GitHub", de: "Quellcode auf GitHub" }, href: REPO },
        { label: { en: "Container image", de: "Container-Image" }, href: `${REPO}/pkgs/container/snapraid-ui` },
      ],
    },
  ],
  legal: {
    text: {
      en: "License AGPL-3.0 · SnapRAID is a project by Andrea Mazzoleni.",
      de: "Lizenz AGPL-3.0 · SnapRAID ist ein Projekt von Andrea Mazzoleni.",
    },
    links: [],
    note: {
      en: "This project is not affiliated with SnapRAID.",
      de: "Dieses Projekt steht in keiner Verbindung zu SnapRAID.",
    },
  },
};
