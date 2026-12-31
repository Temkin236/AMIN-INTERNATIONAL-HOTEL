/** Renders the still pictures used on destination pages, for slow connections and for link previews: npx tsx scripts/stills.ts */
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { VIEWS } from "../src/components/terrain/scene";
const js = (await build({ stdin: { contents: `import {createTerrain,VIEWS} from "./src/components/terrain/scene"; window.go=(k)=>createTerrain(document.querySelector("canvas"),{view:VIEWS[k],detail:1.5,dpr:1,warmth:k==="region"?.75:1});`, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "iife" })).outputFiles[0].text;
const server = createServer(async (q, r) => { const u = q.url!; if (u.startsWith("/terrain/")) return void r.end(await readFile("public" + u)); r.setHeader("content-type", "text/html"); r.end(`<style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas><script>${js.replace(/<\/script/g, "<\\/script")}</script>`); }).listen(4599);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const only = process.argv.slice(2);
for (const k of Object.keys(VIEWS).filter((x) => !only.length || only.includes(x))) for (const [name, w, h] of [[k, 1920, 1120], ...(k === "hero" ? [["hero-tall", 900, 1500], ["og", 1200, 630]] : [])] as [string, number, number][]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on("console", (m) => { if (m.type() !== "log") console.log(m.text().slice(0, 300)); });
  await page.goto("http://localhost:4599/"); await page.evaluate((x) => (window as any).go(x), k); await page.waitForTimeout(900);
  await sharp(await page.screenshot()).webp({ quality: 82 }).toFile(`public/terrain/stills/${name}.webp`);
  await page.close(); console.log(name);
}
await browser.close(); server.close();
