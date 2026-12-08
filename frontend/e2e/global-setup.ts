/**
 * Generates test images once (using the backend's Python + Pillow), so no
 * binary fixtures need to be committed. Output: e2e/.fixtures/
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), '.fixtures')

const SCRIPT = `
import sys
from PIL import Image, ImageDraw
out = sys.argv[1]
def photo(w, h, color):
    img = Image.linear_gradient("L").resize((w, h)).convert("RGB")
    noise = Image.effect_noise((w, h), 50).convert("RGB")
    img = Image.blend(img, noise, 0.3)
    ImageDraw.Draw(img).ellipse((w*0.55, h*0.25, w*0.85, h*0.75), fill=color)
    return img
photo(1600, 1000, (220, 60, 60)).save(f"{out}/photo.jpg", quality=92)
photo(1200, 900, (60, 120, 220)).save(f"{out}/photo2.png")
logo = Image.new("RGBA", (400, 120), (0, 0, 0, 0))
ImageDraw.Draw(logo).rounded_rectangle((10, 10, 390, 110), 30, fill=(20, 20, 20, 255))
logo.save(f"{out}/logo.png")

# Phase 3 fixtures
big = Image.new("RGB", (1600, 800), (255, 255, 255))
ImageDraw.Draw(big).rounded_rectangle((400, 200, 1200, 600), 60, fill=(200, 30, 30))
big.resize((400, 200), Image.Resampling.LANCZOS).save(f"{out}/logo-white.png")
wide = Image.new("RGB", (900, 200), (255, 255, 255))
ImageDraw.Draw(wide).rectangle((50, 60, 850, 140), fill=(30, 60, 200))
wide.save(f"{out}/wordmark-white.png")
open(f"{out}/icon-star.svg", "w").write(
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">'
    '<!-- exported --><metadata>x</metadata>'
    '<path d="M12.000 2.000 L15.090 8.260 L22.000 9.270 L17.000 14.140 L18.180 21.020 L12.000 17.770 L5.820 21.020 L7.000 14.140 L2.000 9.270 L8.910 8.260 Z" fill="#FF0000" stroke="#0000ff" stroke-width="1.000"/>'
    '</svg>')

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,!?"
def square():
    pen = TTGlyphPen(None); pen.moveTo((80, 0)); pen.lineTo((80, 700)); pen.lineTo((520, 700)); pen.lineTo((520, 0)); pen.closePath(); return pen.glyph()
names = [".notdef"] + [f"uni{ord(c):04X}" for c in chars]
fb = FontBuilder(1000, isTTF=True)
fb.setupGlyphOrder(names)
fb.setupCharacterMap({ord(c): f"uni{ord(c):04X}" for c in chars})
fb.setupGlyf({n: square() for n in names})
fb.setupHorizontalMetrics({n: (600, 80) for n in names})
fb.setupHorizontalHeader(ascent=800, descent=-200)
fb.setupNameTable({"familyName": "E2E Sans", "styleName": "Bold"})
fb.setupOS2(usWeightClass=700, fsSelection=0x20)
fb.setupPost()
fb.font.save(f"{out}/E2ESans-Bold.ttf")
`

export default function globalSetup() {
  mkdirSync(FIXTURES, { recursive: true })
  execFileSync('node', ['../scripts/py.mjs', '-c', SCRIPT, FIXTURES], { stdio: 'inherit' })
}
