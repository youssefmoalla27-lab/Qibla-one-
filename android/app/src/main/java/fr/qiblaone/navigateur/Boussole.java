package fr.qiblaone.navigateur;

import android.app.Activity;
import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.view.Surface;

/** Cap du haut de l'écran par rapport au nord géographique. */
final class Boussole implements SensorEventListener {
    interface Suite { void cap(Double deg, boolean fiable); }
    private final SensorManager sm; private final Activity a; private final Suite suite;
    private boolean active; private float declinaison; private long dernier; private int precision = SensorManager.SENSOR_STATUS_ACCURACY_HIGH;
    Boussole(Activity a, Suite s) { this.a = a; suite = s; sm = (SensorManager) a.getSystemService(Context.SENSOR_SERVICE); }

    void demarrer(double lat, double lng) {
        declinaison = new GeomagneticField((float) lat, (float) lng, 0, System.currentTimeMillis()).getDeclination();
        if (active) return;
        Sensor s = sm.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR), m = sm.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (s == null || m == null) { suite.cap(null, false); return; }
        active = sm.registerListener(this, s, SensorManager.SENSOR_DELAY_UI);
        sm.registerListener(this, m, SensorManager.SENSOR_DELAY_NORMAL); // seul le magnétomètre signale un étalonnage douteux
    }
    void arreter() { if (active) sm.unregisterListener(this); active = false; }

    @Override public void onAccuracyChanged(Sensor s, int p) { if (s.getType() == Sensor.TYPE_MAGNETIC_FIELD) precision = p; }
    @Override public void onSensorChanged(SensorEvent e) {
        if (e.sensor.getType() == Sensor.TYPE_MAGNETIC_FIELD) { precision = e.accuracy; return; }
        long t = System.currentTimeMillis(); if (t - dernier < 60) return; dernier = t;
        float[] r = new float[9], m = new float[9], o = new float[3]; SensorManager.getRotationMatrixFromVector(r, e.values);
        int x = SensorManager.AXIS_X, y = SensorManager.AXIS_Y;
        switch (a.getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90: x = SensorManager.AXIS_Y; y = SensorManager.AXIS_MINUS_X; break;
            case Surface.ROTATION_180: x = SensorManager.AXIS_MINUS_X; y = SensorManager.AXIS_MINUS_Y; break;
            case Surface.ROTATION_270: x = SensorManager.AXIS_MINUS_Y; y = SensorManager.AXIS_X; break;
            default:
        }
        SensorManager.remapCoordinateSystem(r, x, y, m); SensorManager.getOrientation(m, o);
        suite.cap((Math.toDegrees(o[0]) + declinaison + 360) % 360, precision >= SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM);
    }
}
