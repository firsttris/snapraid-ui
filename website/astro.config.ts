// docs/ as a website at https://firsttris.github.io/snapraid-ui/; most of it comes from
// @speicherstadt/docs (Speicherstadt/bausteine). .github/workflows/docs.yml publishes it.
import { docsConfig } from "@speicherstadt/docs";
import { defineConfig } from "astro/config";
import { footer } from "./src/footer.ts";
import { nav } from "./src/nav.ts";
import { DESCRIPTION, LANGUAGES, REPO, SITE, structuredData } from "./src/site.ts";

export default defineConfig(
  docsConfig({
    site: SITE,
    title: "SnapRAID UI",
    description: DESCRIPTION,
    languages: LANGUAGES,
    // The app's indigo and cyan; as text 6.3:1 on white and 11:1 on black
    accent: { light: "#4f46e5", dark: "#00d3f2" },
    repo: REPO,
    nav,
    footer,
    files: ["*.png", "screenshots/**/*.png", "assets/icon.svg", "assets/favicon.png"],
    pictures: ["screenshot*.png", "screenshots/**/*.png"],
    previewImage: "social-preview.png",
    structuredData,
    starlight: {
      logo: { src: "../docs/assets/icon.svg" },
      // The default branch is master, the package assumes main
      editLink: { baseUrl: `${REPO}/edit/master/website/` },
      social: [
        { icon: "github", label: "GitHub", href: REPO },
        { icon: "seti:docker", label: "Container image", href: `${REPO}/pkgs/container/snapraid-ui` },
      ],
      customCss: ["./src/styles/start.css"],
    },
  }),
);
