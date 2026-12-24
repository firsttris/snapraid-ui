// Loaded before the tests (bunfig.toml): what they store goes to a directory of its own, not into the
// data of `bun run dev`
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.SNAPRAID_BASE_PATH ??= mkdtempSync(join(tmpdir(), "snapraid-test-data-"));
