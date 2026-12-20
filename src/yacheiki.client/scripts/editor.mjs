import {
  appendFileSync,
  cpSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { adaptRibbon } from "./ribbon.mjs";

const dist = new URL(
  "dist/",
  import.meta.resolve("@bvdcode/recalc/package.json"),
);
const target = "public/opencalc";
rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true });

const ribbon = join(target, "ribbon.js");
writeFileSync(ribbon, adaptRibbon(readFileSync(ribbon, "utf8")));
appendFileSync(
  join(target, "editor.core.js"),
  `
READ_ONLY_SAFE.push(/^workbook\\.(new|open|download)$/);
export function setScrollSpeed(scale) { scrollDamp = scale; }
`,
);
