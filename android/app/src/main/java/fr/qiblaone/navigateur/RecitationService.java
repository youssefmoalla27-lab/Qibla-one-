package fr.qiblaone.navigateur;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/** Garde l'application en vie pendant une récitation, écran éteint compris. */
public class RecitationService extends Service {
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i == null) { stopSelf(); return START_NOT_STICKY; }
        if ("pause".equals(i.getAction())) { MainActivity.pauseRecitation(); stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return START_NOT_STICKY; }
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("recitation", "Récitation en cours", NotificationManager.IMPORTANCE_LOW));
        PendingIntent pause = PendingIntent.getService(this, 4, new Intent(this, RecitationService.class).setAction("pause"), PendingIntent.FLAG_IMMUTABLE), ouvrir = PendingIntent.getActivity(this, 5, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Rappels.premierPlan(this, 12, new Notification.Builder(this, "recitation").setSmallIcon(R.drawable.ic_qibla).setContentTitle(i.getStringExtra("titre")).setContentText("Récitation du Coran").setContentIntent(ouvrir).setDeleteIntent(pause).setOngoing(true).addAction(new Notification.Action.Builder(null, "Pause", pause).build()).build());
        return START_NOT_STICKY;
    }
    @Override public void onTaskRemoved(Intent i) { stopSelf(); }
}
