// Render the site's SVG inside the safe area of both maskable PWA icons.
import { readFile } from "node:fs/promises"
import sharp from "sharp"

const logo = await readFile("public/logo.svg")
const contours = Array.from({ length: 18 }, (_, i) => {
  const y = i * 19
  return `<path d="M-10 ${340 - y} C170 ${350 - y} 48 ${95 - y} 253 ${123 - y}
    S383 ${-15 - y} 535 ${25 - y}"/>`
}).join("")
const background = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">
  <rect width="512" height="512" fill="#112019"/>
  <g fill="none" stroke="#97ED8C" stroke-opacity=".15" stroke-width="2">
    ${contours}
    <g transform="rotate(180 256 256)">${contours}</g>
  </g>
</svg>`)
for (const size of [192, 512]) {
  const mark = await sharp(logo).resize(Math.round(size * 0.63)).png().toBuffer()
  await sharp(background).resize(size).composite([{ input: mark }]).png().toFile(`public/app-icon-${size}.png`)
}
