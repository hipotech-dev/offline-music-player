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

# --- brand: Hipo Music launcher icons (legacy + adaptive) ---
declare -A SZ=( [mdpi]=48 [hdpi]=72 [xhdpi]=96 [xxhdpi]=144 [xxxhdpi]=192 )
for d in "${!SZ[@]}"; do
  s=${SZ[$d]}; f=$((s*108/48))
  convert -background none -density 384 branding/hipo-icon.svg -resize ${s}x${s} $RES/mipmap-$d/ic_launcher.png
  cp $RES/mipmap-$d/ic_launcher.png $RES/mipmap-$d/ic_launcher_round.png
  # adaptive foreground: 108dp canvas; artwork scaled so the logo sits inside the safe zone
  convert -background none -density 384 branding/hipo-foreground.svg -resize $((f*2))x$((f*2)) -gravity center -crop ${f}x${f}+0+0 +repage $RES/mipmap-$d/ic_launcher_foreground.png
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
echo "android project ready: Hipo Music v${VNAME} (${VCODE})"
