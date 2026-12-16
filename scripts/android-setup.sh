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
JAVA=$A/src/main/java/com/hipotech/offlinemusic

# --- native code: media scan + lock-screen media session ---
mkdir -p "$JAVA" "$RES/drawable"
cp native/android/MainActivity.java native/android/HipoNativePlugin.java native/android/PlaybackService.java "$JAVA/"
cp native/android/ic_stat_music.xml "$RES/drawable/ic_stat_music.xml"

# --- manifest: permissions + foreground media service ---
python3 - <<'PY'
p = "android/app/src/main/AndroidManifest.xml"
s = open(p).read()
perms = """
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
"""
service = """
        <service
            android:name=".PlaybackService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />
    </application>"""
assert "</application>" in s and "</manifest>" in s
s = s.replace("</application>", service, 1)
s = s.replace("</manifest>", perms + "</manifest>", 1)
open(p, "w").write(s)
PY

# --- brand: Hipo Music launcher icons (legacy + adaptive), from the logo ---
declare -A SZ=( [mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192 )
for d in "${!SZ[@]}"; do
  s=${SZ[$d]}; f=$((s*108/48))
  convert branding/icon-legacy.png -resize ${s}x${s} $RES/mipmap-$d/ic_launcher.png
  convert branding/icon-legacy.png -resize ${s}x${s} \( +clone -alpha extract -fill black -colorize 100 -fill white -draw "circle $((s/2)),$((s/2)) $((s/2)),0" \) -alpha off -compose CopyOpacity -composite $RES/mipmap-$d/ic_launcher_round.png
  # adaptive foreground: 108dp canvas, logo already sized to the safe zone
  convert branding/icon-foreground.png -resize ${f}x${f} $RES/mipmap-$d/ic_launcher_foreground.png
done
mkdir -p $RES/values
cat > $RES/values/ic_launcher_background.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources><color name="ic_launcher_background">#000000</color></resources>
XML

# --- launch screen: black with the logo (the animated version runs in-app right after) ---
for f in $(find $RES -name splash.png); do
  dims=$(identify -format "%wx%h" "$f")
  w=${dims%x*}; h=${dims#*x}
  m=$(( (w < h ? w : h) * 55 / 100 ))
  convert -size ${dims} xc:'#040705' \( branding/hipo-mark.png -resize ${m}x \) -gravity center -composite "$f"
done
cp branding/icon-foreground.png $RES/drawable/splash_icon.png
python3 - <<'PY'
p = "android/app/src/main/res/values/styles.xml"
s = open(p).read()
s = s.replace('<item name="android:background">@drawable/splash</item>',
  '<item name="android:background">@drawable/splash</item>\n        <item name="windowSplashScreenBackground">#040705</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>')
assert "windowSplashScreenBackground" in s
open(p, "w").write(s)
PY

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
echo "android project ready: Hipo Music v${VNAME} (${VCODE})"
