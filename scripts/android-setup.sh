#!/usr/bin/env bash
# Generates the native Android project (Capacitor) and applies project patches.
# Usage: scripts/android-setup.sh <versionName> <versionCode>
set -euo pipefail
cd "$(dirname "$0")/.."
VNAME="${1:-1.0.0}"; VCODE="${2:-1}"

npm run build
npx cap add android
npx cap sync android

A=android/app
RES=$A/src/main/res

# --- launcher icons (from the SVG source) ---
FG=$(mktemp --suffix=.svg)
cat > "$FG" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6C5CE7"/><stop offset="1" stop-color="#00D9C0"/></linearGradient></defs>
  <circle cx="256" cy="256" r="120" fill="none" stroke="url(#g)" stroke-width="12"/>
  <circle cx="256" cy="256" r="20" fill="url(#g)"/>
</svg>
SVG
declare -A SZ=( [mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192 )
for d in "${!SZ[@]}"; do
  s=${SZ[$d]}; f=$((s*108/48))
  convert -background none -density 384 public/icons/mask-icon.svg -resize ${s}x${s} $RES/mipmap-$d/ic_launcher.png
  cp $RES/mipmap-$d/ic_launcher.png $RES/mipmap-$d/ic_launcher_round.png
  # adaptive foreground: 108dp canvas, artwork scaled up so the ring fills the safe zone
  convert -background none -density 384 "$FG" -resize $((f*2))x$((f*2)) -gravity center -crop ${f}x${f}+0+0 +repage $RES/mipmap-$d/ic_launcher_foreground.png
done
mkdir -p $RES/values
cat > $RES/values/ic_launcher_background.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources><color name="ic_launcher_background">#0B0B0D</color></resources>
XML

# --- version, release signing, no minify ---
sed -i "s/versionCode 1/versionCode ${VCODE}/; s/versionName \"1.0\"/versionName \"${VNAME}\"/; s/minifyEnabled true/minifyEnabled false/" $A/build.gradle
base64 -d android-signing/release.keystore.b64 > $A/release.keystore
cat >> $A/build.gradle <<'GRADLE'

android {
    signingConfigs {
        release {
            storeFile file('release.keystore')
            storePassword System.getenv('KEYSTORE_PASSWORD') ?: 'offlinemusic-v1'
            keyAlias 'offlinemusic'
            keyPassword System.getenv('KEYSTORE_PASSWORD') ?: 'offlinemusic-v1'
        }
    }
    buildTypes { release { signingConfig signingConfigs.release } }
}
GRADLE
echo "android project ready: v${VNAME} (${VCODE})"
