import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Resvg } from "@resvg/resvg-js";
import { JSDOM } from "jsdom";
import pngToIco from "png-to-ico";

const source = await readFile("src/shared/assets/yacheiki.svg", "utf8");
const { document } = new JSDOM(source, { contentType: "image/svg+xml" }).window;

function render(size) {
  return new Resvg(document.documentElement.outerHTML, {
    fitTo: { mode: "width", value: size },
    font: { loadSystemFonts: false },
  })
    .render()
    .asPng();
}

await mkdir("public/icons", { recursive: true });
await writeFile("public/favicon.ico", await pngToIco([16, 32, 48].map(render)));
for (const size of [192, 512]) {
  await writeFile(`public/icons/yacheiki-${size}.png`, render(size));
}

document.getElementById("tile").removeAttribute("rx");
await writeFile("public/icons/yacheiki-apple-touch-180.png", render(180));

document
  .getElementById("mark")
  .setAttribute("transform", "translate(12.8 12.8) scale(.8)");
await writeFile("public/icons/yacheiki-maskable-512.png", render(512));
