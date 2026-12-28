package fr.qiblaone.navigateur;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.util.AtomicFile;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/** Alertes de prière. L'application calcule 60 jours d'avance ; ici, on programme toujours la prochaine. */
public class Rappels extends BroadcastReceiver {
    static final String CANAL = "prieres";
    private static final String ALARME = "fr.qiblaone.navigateur.ALARME";
    private static final long RETARD_MAX = 10 * 60000L;

    @Override public void onReceive(Context c, Intent i) {
        if (ALARME.equals(i.getAction())) sonner(c);
        programmer(c);
    }

    static void enregistrer(Context c, String json) {
        AtomicFile f = fichier(c); FileOutputStream o = null;
        try { o = f.startWrite(); o.write(json.getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); } catch (Exception e) { if (o != null) f.failWrite(o); Log.w("QiblaOne", "alarmes", e); }
        programmer(c);
    }
    private static AtomicFile fichier(Context c) { return new AtomicFile(new File(c.getFilesDir(), "alarmes.json")); }
    private static JSONObject lire(Context c) { try { return new JSONObject(new String(fichier(c).readFully(), StandardCharsets.UTF_8)); } catch (Exception e) { return new JSONObject(); } }
    private static SharedPreferences etat(Context c) { return c.getSharedPreferences("rappels", Context.MODE_PRIVATE); }

    static boolean exactes(Context c) { return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms(); }

    static void programmer(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        // Prioritaire : sinon l'alerte attend derrière les messages d'arrière-plan des autres applications
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Rappels.class).setAction(ALARME).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        JSONArray l = lire(c).optJSONArray("list"); if (l == null) return;
        long now = System.currentTimeMillis();
        for (int i = 0; i < l.length(); i++) {
            long at = l.optJSONObject(i).optLong("at"); if (at <= now) continue;
            if (exactes(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi); else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            return;
        }
    }

    private static void sonner(Context c) {
        // Sans notification, rien ne permettrait d'arrêter le son
        if (!c.getSystemService(NotificationManager.class).areNotificationsEnabled()) return;
        JSONObject o = lire(c); JSONArray l = o.optJSONArray("list"); if (l == null) return;
        long now = System.currentTimeMillis(), vu = etat(c).getLong("vu", 0); JSONObject due = null;
        for (int i = 0; i < l.length(); i++) { JSONObject a = l.optJSONObject(i); long at = a.optLong("at"); if (at > now + 1000) break; if (at > vu && at > now - RETARD_MAX) due = a; }
        if (due == null) return;
        etat(c).edit().putLong("vu", due.optLong("at")).apply();
        boolean appel = due.optBoolean("call"), sonnerie = c.getSystemService(AudioManager.class).getRingerMode() == AudioManager.RINGER_MODE_NORMAL;
        String son = o.optString("sound", "carillon");
        if (appel && o.optBoolean("pause", true)) MainActivity.pauseMedias();
        if (appel && sonnerie && !son.equals("aucun")) {
            Intent s = new Intent(c, AdhanService.class).putExtra("titre", due.optString("title")).putExtra("texte", due.optString("text")).putExtra("son", son).putExtra("volume", (float) o.optDouble("volume", .8)).putExtra("pause", o.optBoolean("pause", true));
            // Sans alarme exacte, Android peut interdire de lancer le son : on garde au moins la notification
            try { c.startForegroundService(s); return; } catch (RuntimeException e) { Log.w("QiblaOne", "adhan", e); }
        }
        c.getSystemService(NotificationManager.class).notify(10, notification(c, due.optString("title"), due.optString("text")).build());
    }

    static void premierPlan(Service s, int id, Notification n) {
        if (Build.VERSION.SDK_INT >= 29) s.startForeground(id, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); else s.startForeground(id, n);
    }

    static Notification.Builder notification(Context c, String titre, String texte) {
        NotificationChannel ch = new NotificationChannel(CANAL, "Heures de prière", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null); ch.enableVibration(true);
        c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        PendingIntent ouvrir = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(c, CANAL).setSmallIcon(R.drawable.ic_qibla).setContentTitle(titre).setContentText(texte).setContentIntent(ouvrir).setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PUBLIC).setTimeoutAfter(45 * 60000L);
    }
}
