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
# Pack the transparent rows at their measured gutters. The galleon’s stern
# overhangs the cutter’s winch, so the first seam steps left at y=480.
pack_ship() {
  sheet=$1
  frame=$2
  shift 2
  magick "tools/Artwork/$sheet.png" -crop "$frame" +repage "$@" \
    -resize 312x312 -background none -gravity center -extent 320x320 -strip \
    "$temp/ship-$(printf '%02d' "$index").png"
  index=$((index + 1))
}
pack_ship Originals 742x724+0+0 -region 28x244+714+480 -channel A -evaluate set 0 +channel +region
pack_ship Originals 775x724+714+0 -region 28x480+0+0 -channel A -evaluate set 0 +channel +region
pack_ship Originals 683x724+1489+0
pack_row() {
  name=$1
  top=$2
  height=$(($3 - top))
  left=0
  shift 3
  for right in "$@"; do
    pack_ship "$name" "$((right - left))x${height}+${left}+${top}"
    left=$right
  done
}
# Each row specifies the top and bottom, then its three right edges.
pack_row Explorers 0 412 418 839 1254
pack_row Explorers 412 829 417 832 1254
pack_row Explorers 829 1254 416 839 1254
pack_row Mariners 0 407 419 838 1254
pack_row Mariners 407 826 414 836 1254
pack_row Mariners 826 1254 417 834 1254
pack_row Navigators 0 412 421 835 1254
# The ferry has a low roof. Frame it separately so the icon fills the sidebar.
pack_ship Navigators 404x324+7+462
pack_ship Navigators 416x411+422+412
pack_ship Navigators 416x411+838+412
pack_row Navigators 823 1254 413 837 1254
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
  const updated = source.replace(/\b(social\.jpg|ships\.webp|fleet\.css|fleet\.js|flagship\.webp)(?:\?v=[a-f0-9]+)?/g,
    (_, name) => name + '?v=' + rev(name));
  if (updated !== source) writeFileSync(path, updated);
}
JS
