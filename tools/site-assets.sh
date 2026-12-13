#!/bin/sh
# Package the app's original engravings for Pages and render the link preview. — GPT-6.3 Astra
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
art=desktop/Sources/FleetUI/Artwork
cwebp -quiet -q 88 -m 6 "tools/Artwork/BlackFlag.png" -o docs/flagship.webp
cwebp -quiet -q 90 -m 6 -resize 1086 362 "$art/ShipSeals.png" -o docs/ships.webp
magick desktop/Resources/FleetShips.png -resize 192x192 -strip docs/icon.png
cp docs/flagship.webp "$temp/"
cat >"$temp/cover.html" <<'HTML'
<!doctype html><html lang="en"><meta charset="utf-8"><title>The Fleet</title>
<style>
body { margin: 0; width: 1200px; height: 630px; background: #041b22; color: #fff0cd; font-family: Georgia, serif; }
img { position: absolute; bottom: 0; right: 0; width: 1250px; mask-image: linear-gradient(transparent, black 8%); }
main { position: relative; padding: 84px 64px; }
h1 { font-weight: normal; margin: 0; font-size: 122px; letter-spacing: -6px; }
p { font-size: 47px; line-height: 1.2; margin: 14px 0; color: #f5c876; font-style: italic; }
</style>
<img src="flagship.webp" alt=""><main><h1>The Fleet</h1><p>Your computers,<br>one fleet.</p></main>
HTML
"${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" \
  --headless --disable-background-networking --no-first-run --user-data-dir="$temp/profile" \
  --window-size=1200,630 --force-device-scale-factor=1 --hide-scrollbars \
  --screenshot="$temp/cover.png" "file://$temp/cover.html"
magick "$temp/cover.png" -strip -quality 92 docs/social.jpg
