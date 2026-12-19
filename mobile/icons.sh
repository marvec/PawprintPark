#!/bin/sh
# The app icon and launch image from public/icon.svg (no asset files are drawn by hand: CLAUDE.md).
# Needs rsvg-convert (MacPorts: librsvg, Homebrew: librsvg) and macOS's sips. Run from mobile/: sh icons.sh
set -e
cd "$(dirname "$0")"
svg=../public/icon.svg
assets=ios/App/App/Assets.xcassets
tmp=$(mktemp -d)

# The App Store wants a 1024 px icon with no alpha channel: fill the rounded corners, then go through JPEG to drop it.
rsvg-convert -w 1024 -h 1024 -b '#f6ead2' "$svg" -o "$tmp/icon.png"
sips -s format jpeg -s formatOptions 100 "$tmp/icon.png" --out "$tmp/icon.jpg" >/dev/null
sips -s format png "$tmp/icon.jpg" --out "$assets/AppIcon.appiconset/AppIcon-512@2x.png" >/dev/null

# The launch image: the icon in the middle of the page's background colour (the storyboard fills the screen with it).
inner=$(sed -e '1d' -e '$d' "$svg")
cat > "$tmp/splash.svg" <<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <rect width="2732" height="2732" fill="#f1dfc0"/>
  <svg x="1110" y="1110" width="512" height="512" viewBox="0 0 512 512">$inner</svg>
</svg>
SVG
for f in splash-2732x2732.png splash-2732x2732-1.png splash-2732x2732-2.png; do
  rsvg-convert "$tmp/splash.svg" -o "$assets/Splash.imageset/$f"
done
rm -rf "$tmp"
echo "Icon and launch image written to $assets"
