import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const screens = JSON.parse(
  readFileSync(path.join(root, "src/lib/appleStartupScreens.json"), "utf8"),
);
const outDir = path.join(root, "public/splash");
mkdirSync(outDir, { recursive: true });

const mark = `
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64">
  <path d="M 6 42 C 14 36, 22 48, 30 42 S 46 36, 54 42" fill="none" stroke="COLOR" stroke-width="2.4" stroke-linecap="round" opacity="0.45"/>
  <path d="M 8 48 C 16 44, 24 52, 32 48 S 48 44, 56 48" fill="none" stroke="COLOR" stroke-width="2" stroke-linecap="round" opacity="0.3"/>
  <path d="M 24 14 L 24 38 L 42 26 Z" fill="COLOR" stroke="COLOR" stroke-width="1.5" stroke-linejoin="round"/>
</svg>`;

const themes = [
  { name: "dark", background: "#141416", color: "#f2f2f4" },
  { name: "light", background: "#F2F2F7", color: "#1c1c1e" },
];

for (const theme of themes) {
  const logo = await sharp(Buffer.from(mark.replaceAll("COLOR", theme.color)))
    .resize(256, 256)
    .png()
    .toBuffer();
  for (const screen of screens) {
    const file = path.join(
      outDir,
      `${theme.name}-${screen.width}x${screen.height}.png`,
    );
    await sharp({
      create: {
        width: screen.width,
        height: screen.height,
        channels: 4,
        background: theme.background,
      },
    })
      .composite([{ input: logo, gravity: "center" }])
      .png({ compressionLevel: 9 })
      .toFile(file);
  }
}

console.log(`Generated ${screens.length * themes.length} Apple startup images`);
