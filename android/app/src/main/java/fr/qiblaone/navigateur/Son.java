package fr.qiblaone.navigateur;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;

/** Joue le carillon ou le fichier d'adhan choisi, en suspendant les autres sons. */
final class Son {
    static final AudioAttributes ATTR = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private MediaPlayer lecteur; private AudioFocusRequest focus; private final AudioManager am; private final Context c;
    Son(Context c) { this.c = c.getApplicationContext(); am = c.getSystemService(AudioManager.class); }

    static File adhan(Context c) { return new File(c.getFilesDir(), "adhan"); }

    void jouer(String genre, float volume, boolean pause, Runnable fin) {
        arreter();
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioAttributes(ATTR); p.setWakeMode(c, PowerManager.PARTIAL_WAKE_LOCK);
            if (genre.equals("fichier") && adhan(c).exists()) p.setDataSource(adhan(c).getPath());
            else try (AssetFileDescriptor d = c.getResources().openRawResourceFd(R.raw.carillon)) { p.setDataSource(d.getFileDescriptor(), d.getStartOffset(), d.getLength()); }
            p.setVolume(volume, volume); p.prepare();
            p.setOnCompletionListener(x -> { arreter(); fin.run(); });
            p.setOnErrorListener((x, a, b) -> { arreter(); if (genre.equals("fichier")) jouer("carillon", volume, pause, fin); else fin.run(); return true; });
            focus = new AudioFocusRequest.Builder(pause ? AudioManager.AUDIOFOCUS_GAIN_TRANSIENT : AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(ATTR).setOnAudioFocusChangeListener(f -> { if (f == AudioManager.AUDIOFOCUS_LOSS || f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { arreter(); fin.run(); } }).build();
            am.requestAudioFocus(focus); lecteur = p; p.start();
        } catch (Exception e) {
            Log.w("QiblaOne", "son", e); p.release();
            if (genre.equals("fichier")) jouer("carillon", volume, pause, fin); else fin.run();
        }
    }
    void arreter() {
        if (lecteur != null) { lecteur.release(); lecteur = null; }
        if (focus != null) { am.abandonAudioFocusRequest(focus); focus = null; }
    }
}
