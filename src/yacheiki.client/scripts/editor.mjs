import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";

const repo = "https://github.com/CasualOffice/opencalc.git";
const tag = "sdk-v0.0.1";
const commit = "58f81ed6d48c0a4ed3973d6cf0cb5e2295085043";
const source = "node_modules/.cache/opencalc";
const target = "public/opencalc";
if (!existsSync(source)) {
  execFileSync(
    "git",
    ["clone", "--depth=1", "--branch", tag, "--single-branch", repo, source],
    { stdio: "inherit" },
  );
}
if (
  execFileSync("git", ["-C", source, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim() !== commit
) {
  throw new Error("Unexpected OpenCalc editor version");
}
const web = join(source, "webapp");
mkdirSync(join(target, "pkg"), { recursive: true });
for (const file of readdirSync(web)) {
  if (/^editor(\..+)?\.(js|html|css)$/.test(file)) {
    copyFileSync(join(web, file), join(target, file));
  }
}
cpSync(join(web, "fonts"), join(target, "fonts"), { recursive: true });
copyFileSync(join(source, "LICENSE"), join(target, "LICENSE.txt"));
for (const file of ["casual_calc_wasm.js", "casual_calc_wasm_bg.wasm"]) {
  copyFileSync(
    join("node_modules/@opencalc/engine", file),
    join(target, "pkg", file),
  );
}
