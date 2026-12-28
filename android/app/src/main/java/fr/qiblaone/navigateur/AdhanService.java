package fr.qiblaone.navigateur;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.os.IBinder;

/** Fait sonner l'appel même quand l'application est fermée, avec un bouton pour l'arrêter. */
public class AdhanService extends Service {
    private Son son;
    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int flags, int id) {
        if (i == null || "arreter".equals(i.getAction())) { finir(true); return START_NOT_STICKY; }
        PendingIntent stop = PendingIntent.getService(this, 3, new Intent(this, AdhanService.class).setAction("arreter"), PendingIntent.FLAG_IMMUTABLE);
        Notification n = Rappels.notification(this, i.getStringExtra("titre"), i.getStringExtra("texte")).setDeleteIntent(stop).addAction(new Notification.Action.Builder(null, "Arrêter le son", stop).build()).build();
        Rappels.premierPlan(this, 11, n);
        if (son == null) son = new Son(this);
        son.jouer(i.getStringExtra("son"), i.getFloatExtra("volume", .8f), i.getBooleanExtra("pause", true), () -> finir(false));
        return START_NOT_STICKY;
    }
    private void finir(boolean effacer) { if (son != null) son.arreter(); stopForeground(effacer ? STOP_FOREGROUND_REMOVE : STOP_FOREGROUND_DETACH); stopSelf(); }
    @Override public void onDestroy() { if (son != null) son.arreter(); super.onDestroy(); }
}
