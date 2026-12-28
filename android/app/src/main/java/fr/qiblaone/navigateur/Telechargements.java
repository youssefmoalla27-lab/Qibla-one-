package fr.qiblaone.navigateur;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.webkit.URLUtil;
import org.json.JSONArray;
import org.json.JSONObject;

/** Téléchargements confiés à Android : ils continuent si Qibla One est fermé. */
final class Telechargements {
    private final MainActivity a; private final DownloadManager dm; private final Handler h = new Handler(Looper.getMainLooper()); private boolean suivi;
    Telechargements(MainActivity a) { this.a = a; dm = a.getSystemService(DownloadManager.class); }

    void demander(String url, String ua, String cd, String type, String cookies) {
        if (!URLUtil.isNetworkUrl(url)) { a.toast("Ce type de téléchargement n’est pas pris en charge."); return; }
        String host = Uri.parse(url).getHost(); if (a.filtre().verifier(host) != null) { a.toast("Téléchargement bloqué par le filtrage."); return; }
        String nom = URLUtil.guessFileName(url, cd, type);
        a.confirmer("Télécharger ce fichier ?", nom + "\n\nDepuis " + host, "Télécharger", ok -> { if (ok) lancer(url, ua, type, cookies, nom); });
    }
    private void lancer(String url, String ua, String type, String cookies, String nom) {
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url)).setTitle(nom).setMimeType(type).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED).addRequestHeader("User-Agent", ua);
            if (cookies != null) r.addRequestHeader("Cookie", cookies);
            if (Build.VERSION.SDK_INT >= 29) r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nom); else r.setDestinationInExternalFilesDir(a, Environment.DIRECTORY_DOWNLOADS, nom);
            dm.enqueue(r); a.toast("Téléchargement commencé"); suivre();
        } catch (RuntimeException e) { a.toast("Le téléchargement n’a pas pu commencer."); }
    }
    JSONArray liste() {
        JSONArray l = new JSONArray();
        try (Cursor c = dm.query(new DownloadManager.Query())) {
            while (c != null && c.moveToNext()) {
                int s = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                l.put(MainActivity.objet("id", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_ID)), "name", c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE)), "url", c.getString(c.getColumnIndexOrThrow(DownloadManager.COLUMN_URI)),
                    "got", c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)), "total", Math.max(0, c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))),
                    "state", s == DownloadManager.STATUS_SUCCESSFUL ? "completed" : s == DownloadManager.STATUS_FAILED ? "failed" : "progressing"));
            }
        }
        return l;
    }
    /** Rafraîchit la page des téléchargements tant qu'il y en a un en cours. */
    void suivre() { if (suivi) return; suivi = true; h.postDelayed(this::tour, 1000); }
    private void tour() {
        suivi = false; JSONArray l = liste(); a.diffuser("downloads", l);
        for (int i = 0; i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o.optString("state").equals("progressing")) { suivre(); return; } }
    }
    void action(long id, String act) {
        if ("cancel".equals(act)) { dm.remove(id); a.diffuser("downloads", liste()); return; }
        if (!"open".equals(act)) return;
        Uri u = dm.getUriForDownloadedFile(id);
        try { if (u == null) throw new ActivityNotFoundException(); a.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, dm.getMimeTypeForDownloadedFile(id)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)); }
        catch (RuntimeException e) { a.toast("Aucune application ne peut ouvrir ce fichier."); }
    }
    void arreter() { h.removeCallbacksAndMessages(null); }
}
