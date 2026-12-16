package com.hipotech.offlinemusic;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Base64;

/**
 * Foreground service that owns the system MediaSession. This is what makes
 * the lock screen / notification shade show title, artwork, progress and
 * previous/play/next controls, and what keeps the app alive while the
 * screen is off. Audio itself is still produced by the web layer; button
 * presses are forwarded back to it through {@link #listener}.
 */
public class PlaybackService extends Service {

    public interface ActionListener {
        void onAction(String action, long positionMs);
    }

    public static final String ACTION_UPDATE = "com.hipotech.offlinemusic.UPDATE";
    public static final String ACTION_PLAY = "com.hipotech.offlinemusic.PLAY";
    public static final String ACTION_PAUSE = "com.hipotech.offlinemusic.PAUSE";
    public static final String ACTION_NEXT = "com.hipotech.offlinemusic.NEXT";
    public static final String ACTION_PREVIOUS = "com.hipotech.offlinemusic.PREVIOUS";
    public static final String ACTION_STOP = "com.hipotech.offlinemusic.STOP";

    private static final String CHANNEL_ID = "hipo_playback";
    private static final int NOTIFICATION_ID = 4242;

    public static volatile ActionListener listener;

    private MediaSession session;
    private String title = "";
    private String artist = "";
    private String album = "";
    private Bitmap artwork;
    private String lastArtworkB64;
    private long durationMs;
    private long positionMs;
    private boolean playing;
    private float speed = 1f;
    private boolean foreground;

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        session = new MediaSession(this, "HipoMusic");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { dispatch("play", -1); }
            @Override public void onPause() { dispatch("pause", -1); }
            @Override public void onSkipToNext() { dispatch("next", -1); }
            @Override public void onSkipToPrevious() { dispatch("previous", -1); }
            @Override public void onStop() { dispatch("stop", -1); }
            @Override public void onSeekTo(long pos) {
                positionMs = pos;
                publishState();
                dispatch("seek", pos);
            }
        });
        session.setActive(true);
    }

    private void dispatch(String action, long pos) {
        ActionListener l = listener;
        if (l != null) l.onAction(action, pos);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (action == null) return START_NOT_STICKY;
        switch (action) {
            case ACTION_UPDATE:
                applyUpdate(intent);
                break;
            case ACTION_PLAY:
                dispatch("play", -1);
                break;
            case ACTION_PAUSE:
                dispatch("pause", -1);
                break;
            case ACTION_NEXT:
                dispatch("next", -1);
                break;
            case ACTION_PREVIOUS:
                dispatch("previous", -1);
                break;
            case ACTION_STOP:
                dispatch("stop", -1);
                stopSelf();
                break;
            default:
                break;
        }
        return START_NOT_STICKY;
    }

    private void applyUpdate(Intent i) {
        title = nz(i.getStringExtra("title"));
        artist = nz(i.getStringExtra("artist"));
        album = nz(i.getStringExtra("album"));
        durationMs = i.getLongExtra("durationMs", 0L);
        positionMs = i.getLongExtra("positionMs", 0L);
        playing = i.getBooleanExtra("playing", false);
        speed = (float) i.getDoubleExtra("speed", 1.0);

        String b64 = i.getStringExtra("artwork");
        if (i.getBooleanExtra("keepArtwork", false)) {
            // metadata-only refresh (progress / play state): keep the current artwork
        } else if (b64 == null || b64.isEmpty()) {
            artwork = null;
            lastArtworkB64 = null;
        } else if (!b64.equals(lastArtworkB64)) {
            try {
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                artwork = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
            } catch (Exception e) {
                artwork = null;
            }
            lastArtworkB64 = b64;
        }

        MediaMetadata.Builder mb = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, album)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs);
        if (artwork != null) {
            mb.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, artwork);
        }
        session.setMetadata(mb.build());
        publishState();
        showNotification();
    }

    private void publishState() {
        long actions = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP;
        PlaybackState state = new PlaybackState.Builder()
            .setActions(actions)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, positionMs, playing ? speed : 0f)
            .build();
        session.setPlaybackState(state);
    }

    private PendingIntent actionIntent(String action, int requestCode) {
        Intent i = new Intent(this, PlaybackService.class).setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, requestCode, i, flags);
    }

    private Notification.Action action(int iconRes, String label, String action, int code) {
        return new Notification.Action.Builder(Icon.createWithResource(this, iconRes), label, actionIntent(action, code)).build();
    }

    private void showNotification() {
        Intent launch = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification.Builder b = new Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_music)
            .setContentTitle(title)
            .setContentText(artist)
            .setSubText(album.isEmpty() ? null : album)
            .setContentIntent(content)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .setDeleteIntent(actionIntent(ACTION_STOP, 5));
        if (artwork != null) b.setLargeIcon(artwork);

        b.addAction(action(android.R.drawable.ic_media_previous, "Previous", ACTION_PREVIOUS, 1));
        if (playing) {
            b.addAction(action(android.R.drawable.ic_media_pause, "Pause", ACTION_PAUSE, 2));
        } else {
            b.addAction(action(android.R.drawable.ic_media_play, "Play", ACTION_PLAY, 3));
        }
        b.addAction(action(android.R.drawable.ic_media_next, "Next", ACTION_NEXT, 4));
        b.setStyle(new Notification.MediaStyle()
            .setMediaSession(session.getSessionToken())
            .setShowActionsInCompactView(0, 1, 2));

        Notification n = b.build();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);

        if (playing) {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
            foreground = true;
        } else {
            if (!foreground) {
                // startForegroundService() requires a startForeground() call even for a paused first update.
                if (Build.VERSION.SDK_INT >= 29) {
                    startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } else {
                    startForeground(NOTIFICATION_ID, n);
                }
                foreground = true;
            }
            // Paused: drop foreground state (notification stays, becomes swipeable).
            stopForeground(Service.STOP_FOREGROUND_DETACH);
            foreground = false;
            nm.notify(NOTIFICATION_ID, n);
        }
    }

    private void createChannel() {
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Playback", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Music playback controls");
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ((NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE)).createNotificationChannel(ch);
    }

    private static String nz(String s) { return s == null ? "" : s; }

    @Override
    public void onDestroy() {
        if (session != null) {
            session.setActive(false);
            session.release();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
