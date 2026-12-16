package com.hipotech.offlinemusic;

import android.Manifest;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Bridge between the web app and Android: scans the phone's music library
 * (MediaStore) and drives the lock-screen / notification media controls.
 */
@CapacitorPlugin(
    name = "HipoNative",
    permissions = {
        @Permission(alias = "audio", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "audioLegacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class HipoNativePlugin extends Plugin {

    private String[] neededAliases() {
        List<String> aliases = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            aliases.add("audio");
            aliases.add("notifications");
        } else {
            aliases.add("audioLegacy");
        }
        return aliases.toArray(new String[0]);
    }

    private boolean audioGranted() {
        String alias = Build.VERSION.SDK_INT >= 33 ? "audio" : "audioLegacy";
        return getPermissionState(alias) == PermissionState.GRANTED;
    }

    private boolean notificationsGranted() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return getPermissionState("notifications") == PermissionState.GRANTED;
    }

    private JSObject permissionResult() {
        JSObject r = new JSObject();
        r.put("audio", audioGranted());
        r.put("notifications", notificationsGranted());
        return r;
    }

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (audioGranted() && notificationsGranted()) {
            call.resolve(permissionResult());
            return;
        }
        requestPermissionForAliases(neededAliases(), call, "permissionsCallback");
    }

    @PermissionCallback
    private void permissionsCallback(PluginCall call) {
        call.resolve(permissionResult());
    }

    /** Current permission state without showing any dialog. */
    @PluginMethod
    public void checkPermissions(PluginCall call) {
        JSObject r = permissionResult();
        r.put("androidSdk", Build.VERSION.SDK_INT);
        call.resolve(r);
    }

    /** Opens this app's page in Android Settings (needed after a permission was denied twice). */
    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        i.setData(Uri.fromParts("package", getContext().getPackageName(), null));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    // ------------------------------------------------------------------
    // Device music scan
    // ------------------------------------------------------------------

    @PluginMethod
    public void scanAudio(PluginCall call) {
        if (!audioGranted()) {
            call.reject("Audio permission not granted");
            return;
        }
        Context ctx = getContext();
        Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
        String[] projection = new String[] {
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.ALBUM_ID,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.MIME_TYPE,
            MediaStore.Audio.Media.DISPLAY_NAME,
            MediaStore.Audio.Media.TRACK,
            MediaStore.Audio.Media.YEAR,
            MediaStore.Audio.Media.DATE_ADDED,
            MediaStore.Audio.Media.DATE_MODIFIED,
            MediaStore.Audio.Media.IS_RINGTONE,
            MediaStore.Audio.Media.IS_NOTIFICATION,
            MediaStore.Audio.Media.IS_ALARM
        };
        if (Build.VERSION.SDK_INT >= 29) {
            projection = appendColumn(projection, MediaStore.Audio.Media.RELATIVE_PATH);
        }
        // No SQL filtering at all: Android's flags are unreliable (IS_MUSIC / DURATION are often
        // 0 or NULL for real songs), so everything is filtered here in code, leniently.
        JSArray tracks = new JSArray();
        int raw = 0, tooShort = 0, system = 0, folders = 0;
        try (Cursor c = ctx.getContentResolver().query(collection, projection, null, null, MediaStore.Audio.Media.TITLE + " COLLATE NOCASE ASC")) {
            if (c != null) {
                int iId = c.getColumnIndexOrThrow(MediaStore.Audio.Media._ID);
                int iTitle = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE);
                int iArtist = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST);
                int iAlbum = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM);
                int iAlbumId = c.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID);
                int iDuration = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION);
                int iSize = c.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE);
                int iMime = c.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE);
                int iName = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME);
                int iTrack = c.getColumnIndexOrThrow(MediaStore.Audio.Media.TRACK);
                int iYear = c.getColumnIndexOrThrow(MediaStore.Audio.Media.YEAR);
                int iAdded = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED);
                int iMod = c.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_MODIFIED);
                int iRing = c.getColumnIndexOrThrow(MediaStore.Audio.Media.IS_RINGTONE);
                int iNotif = c.getColumnIndexOrThrow(MediaStore.Audio.Media.IS_NOTIFICATION);
                int iAlarm = c.getColumnIndexOrThrow(MediaStore.Audio.Media.IS_ALARM);
                int iRel = Build.VERSION.SDK_INT >= 29 ? c.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH) : -1;
                while (c.moveToNext()) {
                    raw++;
                    long duration = c.getLong(iDuration); // NULL -> 0 (unknown length is allowed)
                    if (duration > 0 && duration < 30000) { tooShort++; continue; }
                    if (c.getInt(iRing) != 0 || c.getInt(iNotif) != 0 || c.getInt(iAlarm) != 0) { system++; continue; }
                    if (iRel >= 0 && isNonMusicFolder(c.getString(iRel))) { folders++; continue; }
                    long id = c.getLong(iId);
                    JSObject t = new JSObject();
                    t.put("id", id);
                    t.put("uri", ContentUris.withAppendedId(collection, id).toString());
                    t.put("title", c.getString(iTitle));
                    t.put("artist", c.getString(iArtist));
                    t.put("album", c.getString(iAlbum));
                    t.put("albumId", c.getLong(iAlbumId));
                    t.put("durationMs", duration);
                    t.put("size", c.getLong(iSize));
                    t.put("mimeType", c.getString(iMime));
                    t.put("fileName", c.getString(iName));
                    t.put("track", c.getInt(iTrack));
                    t.put("year", c.getInt(iYear));
                    t.put("dateAdded", c.getLong(iAdded));
                    t.put("dateModified", c.getLong(iMod));
                    tracks.put(t);
                }
            }
        } catch (Exception e) {
            call.reject("Scan failed: " + e.getMessage());
            return;
        }
        JSObject stats = new JSObject();
        stats.put("androidSdk", Build.VERSION.SDK_INT);
        stats.put("rawRows", raw);
        stats.put("kept", tracks.length());
        stats.put("skippedShort", tooShort);
        stats.put("skippedSystemSounds", system);
        stats.put("skippedRecordingFolders", folders);
        JSObject result = new JSObject();
        result.put("tracks", tracks);
        result.put("stats", stats);
        call.resolve(result);
    }

    private static String[] appendColumn(String[] cols, String extra) {
        String[] out = new String[cols.length + 1];
        System.arraycopy(cols, 0, out, 0, cols.length);
        out[cols.length] = extra;
        return out;
    }

    /** Voice recordings, call recordings and system sounds are not "music". */
    private static boolean isNonMusicFolder(String relativePath) {
        if (relativePath == null) return false;
        String p = relativePath.toLowerCase();
        if (p.contains("voice notes") || p.contains("voice recorder") || p.contains("call recordings")) return true;
        for (String seg : p.split("/")) {
            if (seg.equals("recordings") || seg.equals("call") || seg.equals("ringtones")
                || seg.equals("notifications") || seg.equals("alarms")) {
                return true;
            }
        }
        return false;
    }

    /** Album/track thumbnail as base64 JPEG (API 29+), or null. */
    @PluginMethod
    public void getArtwork(PluginCall call) {
        String uriString = call.getString("uri");
        JSObject result = new JSObject();
        if (uriString == null || Build.VERSION.SDK_INT < 29) {
            result.put("data", (String) null);
            call.resolve(result);
            return;
        }
        try {
            Bitmap bmp = getContext().getContentResolver().loadThumbnail(Uri.parse(uriString), new Size(512, 512), null);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 85, out);
            result.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
        } catch (Exception e) {
            result.put("data", (String) null); // no artwork for this item
        }
        call.resolve(result);
    }

    // ------------------------------------------------------------------
    // Lock screen / notification media controls
    // ------------------------------------------------------------------

    @PluginMethod
    public void updateSession(PluginCall call) {
        Intent i = new Intent(getContext(), PlaybackService.class);
        i.setAction(PlaybackService.ACTION_UPDATE);
        i.putExtra("title", call.getString("title", ""));
        i.putExtra("artist", call.getString("artist", ""));
        i.putExtra("album", call.getString("album", ""));
        i.putExtra("artwork", call.getString("artwork", null));
        i.putExtra("keepArtwork", call.getBoolean("keepArtwork", false));
        i.putExtra("durationMs", call.getLong("durationMs", 0L));
        i.putExtra("positionMs", call.getLong("positionMs", 0L));
        i.putExtra("playing", call.getBoolean("playing", false));
        i.putExtra("speed", call.getDouble("speed", 1.0));
        PlaybackService.listener = (action, positionMs) -> {
            JSObject data = new JSObject();
            data.put("action", action);
            data.put("positionMs", positionMs);
            notifyListeners("mediaAction", data);
        };
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                getContext().startForegroundService(i);
            } else {
                getContext().startService(i);
            }
        } catch (Exception e) {
            call.reject("Could not start media session: " + e.getMessage());
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stopSession(PluginCall call) {
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        PlaybackService.listener = null;
        getContext().stopService(new Intent(getContext(), PlaybackService.class));
        super.handleOnDestroy();
    }
}
