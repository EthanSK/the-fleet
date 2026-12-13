#!/bin/sh
# Package the app's original engravings for Pages and render the link preview. — GPT-6.3 Astra
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
art=desktop/Sources/FleetUI/Artwork
# Row boundaries fall in each illustration's clear gutters. Keep the order
# in sync with ShipDesign. Only the packed sheet ships in the app. — GPT-6.3 Astra
index=0
pack_row() {
  for column in 0 1 2; do
    magick "tools/Artwork/$1.png" -crop "$2x$(($4 - $3))+$((column * $2))+$3" +repage \
      -resize 312x312 -background none -gravity center -extent 320x320 -strip \
      "$temp/ship-$(printf '%02d' "$index").png"
    index=$((index + 1))
  done
}
pack_row Originals 724 0 724
pack_row Explorers 418 0 413
pack_row Explorers 418 413 817
pack_row Explorers 418 817 1236
pack_row Mariners 418 0 394
pack_row Mariners 418 394 790
pack_row Mariners 418 790 1236
pack_row Navigators 418 0 415
pack_row Navigators 418 415 818
pack_row Navigators 418 818 1254
magick montage "$temp"/ship-*.png -tile 6x5 -geometry +0+0 -background none \
  -strip "PNG32:$art/Steamships.png"
cwebp -quiet -q 88 -m 6 "tools/Artwork/BlackFlag.png" -o docs/flagship.webp
cwebp -quiet -q 90 -m 6 -resize 1440 1200 "$art/Steamships.png" -o docs/ships.webp
magick desktop/Resources/FleetShips.png -resize 192x192 -strip docs/icon.png
cp docs/flagship.webp "$temp/"
cat >"$temp/cover.html" <<'HTML'
<!doctype html><html lang="en"><meta charset="utf-8"><title>The Fleet</title>
<style>
body { margin: 0; width: 1200px; height: 630px; background: #041b22; color: #fff0cd; font-family: Georgia, serif; }
img { position: absolute; bottom: 0; right: 0; width: 1250px; mask-image: linear-gradient(transparent, black 8%); }
main { position: relative; padding: 100px 64px; }
h1 { font-weight: normal; margin: 0; font-size: 122px; letter-spacing: -6px; }
em { display: block; font-size: 54px; letter-spacing: -1px; color: #f5c876; }
</style>
<img src="flagship.webp" alt="">
HTML
# Derive the link titles and artwork from the visible two-line tagline. — GPT-6.3 Astra
node --input-type=module - "$temp/cover.html" <<'JS'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
const page = 'docs/index.html';
const html = readFileSync(page, 'utf8');
const [, lead, name] = html.match(/<h1 id="title">([^<]+)<br><em>([^<]+)<\/em><\/h1>/);
const title = (lead + ' ' + name).replaceAll('"', '&quot;');
const updated = html.replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*"/g,
  (_, tag) => tag + title + '"');
if (html !== updated) writeFileSync(page, updated);
appendFileSync(process.argv[2], '<main><h1><em>' + lead + '</em>' + name + '</h1></main>');
JS
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" \
  --headless --disable-background-networking --no-first-run --user-data-dir="$temp/profile" \
  --window-size=1200,630 --force-device-scale-factor=1 --hide-scrollbars \
  --screenshot="$temp/cover.png" "file://$temp/cover.html"
magick "$temp/cover.png" -strip -quality 92 docs/social.jpg
# A changed image needs a new URL for link-preview caches. — GPT-6.3 Astra
node --input-type=module <<'JS'
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const rev = file => createHash('sha256').update(readFileSync('docs/' + file)).digest('hex').slice(0, 12);
for (const file of ['fleet.css', 'index.html']) {
  const path = 'docs/' + file;
  const source = readFileSync(path, 'utf8');
  const updated = source.replace(/\b(social\.jpg|ships\.webp|fleet\.css|flagship\.webp)(?:\?v=[a-f0-9]+)?/g,
    (_, name) => name + '?v=' + rev(name));
  if (updated !== source) writeFileSync(path, updated);
}
JS
