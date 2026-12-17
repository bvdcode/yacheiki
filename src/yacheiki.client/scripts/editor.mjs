import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import openCalc from "../opencalc.json" with { type: "json" };
import { adaptRibbon } from "./ribbon.mjs";

const repo = "https://github.com/CasualOffice/opencalc.git";
const { commit } = openCalc;
const source = join("node_modules/.cache/opencalc-source", commit);
const target = "public/opencalc";
const engine = "node_modules/@opencalc/engine";
const { version } = JSON.parse(
  readFileSync(join(engine, "package.json"), "utf8"),
);
if (!version.endsWith("-" + commit.slice(0, 7))) {
  throw new Error("OpenCalc editor and engine versions differ");
}
if (!existsSync(join(source, "webapp"))) {
  const git = (...args) => execFileSync("git", args, { stdio: "inherit" });
  git("init", "-q", source);
  git("-C", source, "fetch", "--depth=1", repo, commit);
  git("-C", source, "checkout", "-q", "--detach", commit);
}
if (
  execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim() !== commit
) {
  throw new Error("Unexpected OpenCalc editor version");
}
rmSync(target, { recursive: true, force: true });
const web = join(source, "webapp");
mkdirSync(join(target, "pkg"), { recursive: true });
for (const file of readdirSync(web)) {
  if (
    file === "editor.html" ||
    file === "icons.fluent.svg" ||
    /^(editor|ribbon).*\.css$/.test(file) ||
    (file.endsWith(".js") && !["site.js", "app.js", "ribbon.js"].includes(file))
  ) {
    copyFileSync(join(web, file), join(target, file));
  }
}
writeFileSync(
  join(target, "ribbon.js"),
  adaptRibbon(readFileSync(join(web, "ribbon.js"), "utf8")),
);
appendFileSync(
  join(target, "editor.core.js"),
  `
READ_ONLY_SAFE.push(/^workbook\\.(new|open|download)$/);
export function setScrollSpeed(scale) { scrollDamp = scale; }
`,
);
cpSync(join(web, "fonts"), join(target, "fonts"), { recursive: true });
copyFileSync(join(source, "LICENSE"), join(target, "LICENSE.txt"));
for (const file of ["casual_calc_wasm.js", "casual_calc_wasm_bg.wasm"]) {
  copyFileSync(join(engine, file), join(target, "pkg", file));
}
