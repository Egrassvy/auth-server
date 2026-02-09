// Generate PWA icons for server/public
// Run this ONCE before deploying: node server/generate-icons.js
const Jimp = require('jimp');
const path = require('path');

const srcIcon = path.join(__dirname, '..', 'icon.png');
const outDir = path.join(__dirname, 'public');

async function main() {
  console.log('Reading icon from:', srcIcon);
  const img = await Jimp.read(srcIcon);
  const s = Math.min(img.getWidth(), img.getHeight());
  img.cover(s, s);

  // Round mask
  const mask = new Jimp(s, s, 0x00000000);
  const r = s / 2;
  for (let y = 0; y < s; y++)
    for (let x = 0; x < s; x++)
      if ((x - r) * (x - r) + (y - r) * (y - r) <= r * r)
        mask.setPixelColor(0xFFFFFFFF, x, y);
  img.mask(mask, 0, 0);

  await img.clone().resize(192, 192).writeAsync(path.join(outDir, 'icon-192.png'));
  await img.clone().resize(512, 512).writeAsync(path.join(outDir, 'icon-512.png'));
  console.log('PWA icons created in server/public/');
}

main().catch(e => { console.error(e.message); process.exit(1); });
