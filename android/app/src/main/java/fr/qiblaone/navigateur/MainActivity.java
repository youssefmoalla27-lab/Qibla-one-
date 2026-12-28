package fr.qiblaone.navigateur;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.app.role.RoleManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.AtomicFile;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;
import androidx.core.graphics.Insets;
import androidx.core.location.LocationManagerCompat;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.Profile;
import androidx.webkit.ProfileStore;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Fenêtre de Qibla One. Les décisions se prennent dans src/mobile/app.js ; ici, on exécute ses commandes. */
public class MainActivity extends Activity {
    interface Suite<T> { void suite(T t); }
    private static WeakReference<MainActivity> courante = new WeakReference<>(null);
    private static boolean apresPlantage; private static volatile Filtre filtre;
    private static final ExecutorService DISQUE = Executors.newSingleThreadExecutor();

    volatile String phase = "nuit", mode = "dark";
    private FrameLayout racine, zone; private Vue ui; private final Map<String, Vue> vues = new LinkedHashMap<>();
    private String visible; private boolean panneau, voile, pret; private int numero;
    private Insets barres = Insets.NONE; private boolean clavier; private JSONObject cadre = new JSONObject();
    private final List<JSONObject> attente = new ArrayList<>(); private String demarrage;
    private Telechargements dl; private Son son; private Boussole boussole; private boolean cap; private double lat, lng;
    private View video; private WebChromeClient.CustomViewCallback finVideo;
    private final Map<Integer, Suite<Intent>> resultats = new LinkedHashMap<>(); private final Map<Integer, Suite<Boolean>> permissions = new LinkedHashMap<>(); private int code = 100;
    private Runnable auRetour; private final Handler minuterie = new Handler(Looper.getMainLooper()); private final Runnable finRecitation = () -> stopService(new Intent(this, RecitationService.class));

    /* ───────── Cycle de vie ───────── */
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); courante = new WeakReference<>(this);
        SharedPreferences p = getSharedPreferences("ciel", MODE_PRIVATE); phase = p.getString("phase", "nuit"); mode = p.getString("mode", "dark");
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        racine = new FrameLayout(this); racine.setLayoutParams(new ViewGroup.LayoutParams(-1, -1)); setContentView(racine); couleurs(p.getInt("cadre", 0xFF0E1531));
        dl = new Telechargements(this); son = new Son(this); boussole = new Boussole(this, (deg, ok) -> diffuser("cap", objet("deg", deg, "ok", ok)));
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            new AlertDialog.Builder(this).setTitle("Mise à jour nécessaire").setMessage("Qibla One a besoin d’une version plus récente d’« Android System WebView ». Mettez-la à jour depuis le Play Store, puis rouvrez Qibla One.").setPositiveButton("Fermer", (d, w) -> finish()).setCancelable(false).show(); return;
        }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::retour);
        ViewCompat.setOnApplyWindowInsetsListener(racine, (v, i) -> {
            barres = i.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()); Insets ime = i.getInsets(WindowInsetsCompat.Type.ime()); clavier = i.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > barres.bottom;
            if (video == null) racine.setPadding(barres.left, 0, barres.right, clavier ? ime.bottom : 0);
            evenement("marges", marges()); return WindowInsetsCompat.CONSUMED;
        });
        DISQUE.execute(this::filtre); effacerPrive(true);
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest r) { return filtre().verifier(r.getUrl().getHost()) == null ? null : Pages.vide(403); }
        });
        demarrage = adresse(getIntent()); if (b != null) demarrage = null;
        ui = new Vue(this, Vue.INTERFACE, false); zone = new FrameLayout(this); zone.setVisibility(View.INVISIBLE);
        racine.addView(ui.web, new FrameLayout.LayoutParams(-1, -1)); racine.addView(zone, new FrameLayout.LayoutParams(-1, -1));
        fond(); ui.web.loadUrl("https://mobile" + Pages.DOMAINE + "/");
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String u = adresse(i); if (u != null) ouvrir(u, false, false, null); }
    private static String adresse(Intent i) { String u = i == null || !Intent.ACTION_VIEW.equals(i.getAction()) ? null : i.getDataString(); return u != null && u.matches("(?i)https?://.+") && !Pages.interne(u.toLowerCase(java.util.Locale.ROOT)) ? u : null; }
    @Override protected void onResume() { super.onResume(); for (Vue v : vues.values()) v.web.onResume(); evenement("reprise", null); boussoler(); if (auRetour != null) { Runnable r = auRetour; auRetour = null; r.run(); } }
    @Override protected void onPause() { super.onPause(); evenement("sauver", null); boussole.arreter(); }
    // La récitation du Coran continue en arrière-plan ; les sites, non
    @Override protected void onStop() { super.onStop(); for (Vue v : vues.values()) if (v.estOnglet() && !Pages.interne(v.web.getUrl())) v.web.onPause(); }
    @Override protected void onDestroy() {
        super.onDestroy(); minuterie.removeCallbacksAndMessages(null); if (dl != null) dl.arreter(); if (son != null) son.arreter(); if (boussole != null) boussole.arreter(); stopService(new Intent(this, RecitationService.class));
        for (Vue v : vues.values()) v.detruire(); vues.clear(); if (ui != null) ui.detruire(); if (courante.get() == this) courante.clear();
    }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); placer(); }
    @android.annotation.SuppressLint("GestureBackNavigation") @SuppressWarnings("deprecation") @Override public void onBackPressed() { retour(); }
    private void retour() { if (video != null) pleinEcran(null, null); else if (pret) evenement("retour", null); else moveTaskToBack(true); }

    /* ───────── Dialogue avec l'interface ───────── */
    static JSONObject objet(Object... kv) { JSONObject o = new JSONObject(); for (int i = 0; i < kv.length; i += 2) mettre(o, (String) kv[i], kv[i + 1]); return o; }
    static void mettre(JSONObject o, String k, Object v) { try { o.put(k, v == null ? JSONObject.NULL : v); } catch (JSONException e) { throw new IllegalArgumentException(e); } }
    void evenement(String ev, JSONObject data) {
        if (ui == null) return; JSONObject m = objet("ev", ev, "data", data == null ? new JSONObject() : data);
        if (pret) ui.envoyer(m.toString()); else if (ev.equals("ouvrir")) attente.add(m);
    }
    /** Transmet un événement aux pages internes ouvertes. */
    void diffuser(String nom, Object data) { String m = objet("ev", nom, "data", data).toString(); for (Vue v : vues.values()) if (Pages.interne(v.web.getUrl())) v.envoyer(m); }
    void ouvrir(String url, boolean priv, boolean fond, String parent) { evenement("ouvrir", objet("url", url, "priv", priv, "bg", fond, "parent", parent)); }

    void message(Vue v, String texte) {
        JSONObject m; try { m = new JSONObject(texte); } catch (JSONException | NullPointerException e) { return; }
        String nom = m.optString("m"); int id = m.optInt("id");
        if (!v.estInterface()) { if (id > 0) evenement("appel", objet("de", v.id, "id", id, "m", nom, "a", m.optJSONArray("a"))); return; }
        JSONObject a = m.optJSONObject("a"); if (a == null) a = new JSONObject();
        try { commande(nom, a, id); } catch (RuntimeException e) { Log.e("QiblaOne", nom, e); erreur(id, "Une erreur est survenue."); }
    }
    private void ok(int id, Object r) { if (id > 0) ui.envoyer(objet("id", id, "ok", r).toString()); }
    private void erreur(int id, String t) { if (id > 0) ui.envoyer(objet("id", id, "err", t).toString()); }

    private void commande(String nom, JSONObject a, int id) {
        Vue v = vues.get(a.optString("id"));
        switch (nom) {
            case "charger": charger(id); break;
            case "pret": pret = true; for (JSONObject m : attente) ui.envoyer(m.toString()); attente.clear(); evenement("marges", marges()); break;
            case "ecrire": ecrire(a.optString("name"), a.optString("text")); break;
            case "cadre": cadre = a; placer(); break;
            case "voile": voile = a.optBoolean("on"); placer(); break;
            case "onglet.creer": if (v == null) creer(a.optString("id"), a.optBoolean("priv")).charger(a.optString("url")); break;
            case "onglet.montrer": visible = a.optString("id"); panneau = false; placer(); break;
            case "onglet.fermer": fermer(a.optString("id")); break;
            case "onglet.charger": if (v != null) v.charger(a.optString("url")); break;
            case "onglet.aller": if (v != null) v.aller(a.optInt("d")); break;
            case "onglet.arreter": if (v != null) v.web.stopLoading(); break;
            case "onglet.recharger": if (v != null) v.web.reload(); break;
            case "onglet.ordinateur": if (v != null) v.ordinateur(a.optBoolean("on")); break;
            case "onglet.chercher": if (v == null) break; if (a.optString("text").isEmpty()) v.web.clearMatches(); else if (a.isNull("back")) v.web.findAllAsync(a.optString("text")); else v.web.findNext(!a.optBoolean("back")); break;
            case "panneau": panneau(a.isNull("page") ? null : a.optString("page"), a.optString("url")); break;
            case "diffuser": diffuser(a.optString("name"), a.opt("data")); break;
            case "repondre": Vue w = vues.get(a.optString("de")); if (w != null) { a.remove("de"); w.envoyer(a.toString()); } break;
            case "filtre": regler(a); break;
            case "alarmes": String t = a.toString(); DISQUE.execute(() -> Rappels.enregistrer(getApplicationContext(), t)); break;
            case "telechargements": dl.suivre(); ok(id, dl.liste()); break;
            case "telechargement": dl.action(a.optLong("id"), a.optString("act")); break;
            case "choisirAdhan": choisirAdhan(id); break;
            case "son": son.arreter(); if (!a.optString("kind").equals("aucun")) son.jouer(a.optString("kind"), (float) a.optDouble("volume", .8), true, () -> { }); break;
            case "confirmer": confirmer(a.optString("title"), a.optString("text"), a.optString("ok"), r -> ok(id, r)); break;
            case "effacer": effacer(() -> ok(id, true)); break;
            case "prive.effacer": effacerPrive(false); break;
            case "parDefaut": parDefaut(id); break;
            case "position": position(id); break;
            case "rappels": ok(id, rappels()); break;
            case "demanderRappels": demanderRappels(id); break;
            case "boussole": cap = a.optBoolean("on"); lat = a.optDouble("lat"); lng = a.optDouble("lng"); boussoler(); break;
            case "recitation": reciter(a.optBoolean("on"), a.optString("title")); break;
            case "imprimer": Vue i = affichee(); if (i != null) getSystemService(PrintManager.class).print("QiblaOne", i.web.createPrintDocumentAdapter("Qibla One"), new PrintAttributes.Builder().build()); break;
            case "copier": getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("QiblaOne", a.optString("text"))); break;
            case "partager": startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, a.optString("url")).putExtra(Intent.EXTRA_SUBJECT, a.optString("title")), null)); break;
            case "clavier": ui.web.requestFocus(); getSystemService(InputMethodManager.class).showSoftInput(ui.web, 0); break;
            case "ciel": ciel(a); break;
            case "toast": toast(a.optString("text")); break;
            case "quitter": moveTaskToBack(true); break;
            default: Log.w("QiblaOne", "commande inconnue : " + nom); erreur(id, "Commande inconnue");
        }
    }
    void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_SHORT).show(); }

    /* ───────── Données ───────── */
    private AtomicFile fichier(String nom) { return new AtomicFile(new File(getFilesDir(), nom + ".json")); }
    private void charger(int id) {
        JSONObject files = new JSONObject();
        for (String n : new String[]{"reglages", "historique", "favoris", "suivi"}) try { mettre(files, n, new String(fichier(n).readFully(), StandardCharsets.UTF_8)); } catch (IOException e) { /* premier lancement */ }
        android.content.pm.PackageInfo w = WebViewCompat.getCurrentWebViewPackage(this);
        ok(id, objet("files", files, "caps", objet("prive", WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE), "exact", Rappels.exactes(this), "webview", w == null ? "" : w.versionName), "insets", marges(), "url", demarrage, "plantage", apresPlantage));
        demarrage = null; apresPlantage = false;
    }
    private void ecrire(String nom, String texte) {
        if (!nom.matches("reglages|historique|favoris|suivi")) return;
        AtomicFile f = fichier(nom);
        DISQUE.execute(() -> { FileOutputStream o = null; try { o = f.startWrite(); o.write(texte.getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); } catch (IOException e) { if (o != null) f.failWrite(o); Log.e("QiblaOne", "écriture", e); } });
    }

    /* ───────── Filtrage ───────── */
    Filtre filtre() {
        if (filtre == null) synchronized (MainActivity.class) {
            if (filtre == null) try { filtre = new Filtre(liste("adult"), liste("gambling"), liste("ads")); } catch (IOException e) { throw new IllegalStateException(e); }
        }
        return filtre;
    }
    private Filtre.Liste liste(String n) throws IOException { return new Filtre.Liste(getAssets().open("data/block-" + n + ".txt")); }
    private static Set<String> ensemble(JSONArray a) { Set<String> s = new HashSet<>(); for (int i = 0; a != null && i < a.length(); i++) s.add(a.optString(i)); return s; }
    private void regler(JSONObject a) {
        Filtre f = filtre(); Filtre.Regles r = new Filtre.Regles();
        r.adult = a.optBoolean("adult", true); r.gambling = a.optBoolean("gambling", true); r.ads = a.optBoolean("ads", true); r.safe = a.optBoolean("safe", true);
        r.block = ensemble(a.optJSONArray("block")); r.allow = ensemble(a.optJSONArray("allow")); r.once = new HashSet<>(f.regles.once);
        if (!a.isNull("once")) r.once.add(a.optString("once")); f.regles = r;
    }
    /** Adresse réellement ouverte : page de blocage, recherche sécurisée ou adresse d'origine. */
    String destination(String url) {
        String cat = filtre().verifier(Uri.parse(url).getHost()); if (cat != null) return "https://bloque" + Pages.DOMAINE + "/?u=" + Uri.encode(url) + "&c=" + cat;
        String s = filtre().regles.safe ? Filtre.rechercheSure(url) : null; return s == null ? url : s;
    }

    /* ───────── Vues ───────── */
    private Vue creer(String id, boolean prive) {
        Vue v = new Vue(this, id, prive); v.web.setBackgroundColor(id.equals(Vue.PANNEAU) ? Color.TRANSPARENT : Color.WHITE); v.web.setVisibility(View.INVISIBLE);
        vues.put(id, v); zone.addView(v.web, new FrameLayout.LayoutParams(-1, -1)); return v;
    }
    Vue fenetre(Vue parent) { Vue v = creer("f" + System.currentTimeMillis() + ++numero, parent.prive); evenement("fenetre", objet("id", v.id, "parent", parent.id)); return v; }
    private void fermer(String id) { Vue v = vues.remove(id); if (v != null) v.detruire(); }
    private void panneau(String page, String url) {
        panneau = page != null;
        if (panneau) {
            Vue v = vues.get(Vue.PANNEAU); if (v == null) v = creer(Vue.PANNEAU, false);
            String la = Pages.versQibla(String.valueOf(v.web.getUrl()));
            if (!url.isEmpty()) v.charger(url + (url.contains("?") ? "&" : "?") + "panneau=1"); else if (!la.startsWith("qibla://" + page + "/")) v.charger("qibla://" + page + "/?panneau=1");
        }
        placer();
    }
    private Vue affichee() { return vues.get(panneau ? Vue.PANNEAU : visible); }
    void placer() {
        if (zone == null) return; float d = getResources().getDisplayMetrics().density; Vue v = affichee();
        FrameLayout.LayoutParams p = (FrameLayout.LayoutParams) zone.getLayoutParams(); int h = Math.round(cadre.optInt("top") * d), b = Math.round(cadre.optInt("bottom") * d);
        if (p.topMargin != h || p.bottomMargin != b) { p.topMargin = h; p.bottomMargin = b; zone.setLayoutParams(p); }
        for (Vue x : vues.values()) x.web.setVisibility(x == v ? View.VISIBLE : View.INVISIBLE);
        zone.setVisibility(voile || v == null ? View.INVISIBLE : View.VISIBLE);
        // Un onglet privé n'apparaît ni dans les captures ni dans la liste des applications récentes
        if (v != null && v.prive) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        boussoler();
    }
    void plantage(Vue v, boolean faute) {
        if (isFinishing() || isDestroyed()) return;
        if (v.estInterface()) { apresPlantage = faute; recreate(); return; }
        if (vues.remove(v.id) == null) return; v.detruire(); if (v.estPanneau()) { if (panneau) panneau("coran", ""); } else evenement("liberee", objet("id", v.id, "plante", faute));
    }
    private JSONObject marges() { float d = getResources().getDisplayMetrics().density; return objet("top", Math.round(barres.top / d), "bottom", clavier ? 0 : Math.round(barres.bottom / d), "clavier", clavier); }

    private void ciel(JSONObject l) {
        phase = l.optString("phase", "nuit").replaceAll("\\W", ""); mode = l.optString("mode", "dark").replaceAll("\\W", ""); int c; try { c = Color.parseColor(l.optString("frame")); } catch (IllegalArgumentException e) { c = 0xFF0E1531; }
        getSharedPreferences("ciel", MODE_PRIVATE).edit().putString("phase", phase).putString("mode", mode).putInt("cadre", c).apply(); couleurs(c); fond();
    }
    private void couleurs(int c) { racine.setBackgroundColor(c); WindowInsetsControllerCompat w = WindowCompat.getInsetsController(getWindow(), racine); boolean clair = mode.equals("light"); w.setAppearanceLightStatusBars(clair); w.setAppearanceLightNavigationBars(clair); }
    private void fond() { if (ui != null) ui.web.setBackgroundColor(Color.TRANSPARENT); }

    void pleinEcran(View v, WebChromeClient.CustomViewCallback c) {
        WindowInsetsControllerCompat w = WindowCompat.getInsetsController(getWindow(), racine);
        if (v == null) { if (video == null) return; racine.removeView(video); video = null; w.show(WindowInsetsCompat.Type.systemBars()); getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); WebChromeClient.CustomViewCallback f = finVideo; finVideo = null; if (f != null) f.onCustomViewHidden(); ViewCompat.requestApplyInsets(racine); return; }
        if (video != null) { c.onCustomViewHidden(); return; }
        video = v; finVideo = c; v.setBackgroundColor(Color.BLACK); racine.setPadding(0, 0, 0, 0); racine.addView(v, new FrameLayout.LayoutParams(-1, -1));
        w.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); w.hide(WindowInsetsCompat.Type.systemBars()); getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /* ───────── Médias ───────── */
    static void pauseRecitation() { MainActivity m = courante.get(); if (m != null) m.runOnUiThread(() -> m.diffuser("media", null)); }
    static void pauseMedias() { MainActivity m = courante.get(); if (m == null) return; pauseRecitation(); m.runOnUiThread(() -> { for (Vue v : m.vues.values()) if (!Pages.interne(v.web.getUrl())) v.web.evaluateJavascript("document.querySelectorAll('video,audio').forEach(m=>m.pause())", null); }); }
    /** Garde Qibla One actif pendant la récitation. L'arrêt attend un peu : entre deux sourates, le son se coupe un instant. */
    private void reciter(boolean on, String titre) {
        minuterie.removeCallbacks(finRecitation);
        if (!on) { minuterie.postDelayed(finRecitation, 8000); return; }
        try { startService(new Intent(this, RecitationService.class).putExtra("titre", titre)); } catch (RuntimeException e) { Log.w("QiblaOne", "récitation", e); }
    }
    private void boussoler() {
        Vue v = affichee(); boolean on = cap && !voile && v != null && Pages.versQibla(String.valueOf(v.web.getUrl())).startsWith("qibla://qibla/");
        if (boussole == null) return; if (on) boussole.demarrer(lat, lng); else boussole.arreter();
    }

    /* ───────── Demandes à la personne ───────── */
    void confirmer(String titre, String texte, String bouton, Suite<Boolean> s) {
        if (isFinishing()) { s.suite(false); return; } boolean[] oui = {false};
        new AlertDialog.Builder(this).setTitle(titre).setMessage(texte).setPositiveButton(bouton, (d, w) -> oui[0] = true).setNegativeButton("Annuler", null).setOnDismissListener(d -> s.suite(oui[0])).show();
    }
    private void demander(Suite<Boolean> s, String... p) {
        boolean tout = true; for (String x : p) tout &= checkSelfPermission(x) == PackageManager.PERMISSION_GRANTED;
        if (tout) { s.suite(true); return; } permissions.put(++code, s); requestPermissions(p, code);
    }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { Suite<Boolean> s = permissions.remove(c); if (s == null) return; boolean un = false; for (int x : r) un |= x == PackageManager.PERMISSION_GRANTED; s.suite(un); }
    private boolean lancer(Intent i, Suite<Intent> s) { resultats.put(++code, s); try { startActivityForResult(i, code); return true; } catch (ActivityNotFoundException e) { resultats.remove(code); return false; } }
    @Override protected void onActivityResult(int c, int r, Intent d) { super.onActivityResult(c, r, d); Suite<Intent> s = resultats.remove(c); if (s != null) s.suite(r == RESULT_OK ? d == null ? new Intent() : d : null); }

    private JSONObject rappels() { return objet("notif", getSystemService(NotificationManager.class).areNotificationsEnabled(), "exact", Rappels.exactes(this)); }
    private void demanderRappels(int id) {
        Runnable exact = () -> {
            if (Rappels.exactes(this) || !getSystemService(NotificationManager.class).areNotificationsEnabled()) { ok(id, rappels()); return; }
            auRetour = () -> ok(id, rappels()); reglage(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
        };
        if (getSystemService(NotificationManager.class).areNotificationsEnabled()) { exact.run(); return; }
        // Un premier refus peut être redemandé ; après deux, seul l'écran de réglages d'Android le permet
        boolean deja = getSharedPreferences("rappels", MODE_PRIVATE).getBoolean("demande", false);
        if (Build.VERSION.SDK_INT >= 33 && (!deja || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            getSharedPreferences("rappels", MODE_PRIVATE).edit().putBoolean("demande", true).apply(); demander(o -> exact.run(), Manifest.permission.POST_NOTIFICATIONS); return;
        }
        auRetour = exact; try { startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())); } catch (ActivityNotFoundException e) { auRetour = null; ok(id, rappels()); }
    }
    private void reglage(String action) { try { startActivity(new Intent(action, Uri.parse("package:" + getPackageName()))); } catch (ActivityNotFoundException e) { Runnable r = auRetour; auRetour = null; if (r != null) r.run(); } }

    private void parDefaut(int id) {
        if (Build.VERSION.SDK_INT >= 29) {
            RoleManager m = getSystemService(RoleManager.class); if (m.isRoleHeld(RoleManager.ROLE_BROWSER)) { toast("Qibla One est déjà le navigateur par défaut."); ok(id, true); return; }
            if (m.isRoleAvailable(RoleManager.ROLE_BROWSER) && lancer(m.createRequestRoleIntent(RoleManager.ROLE_BROWSER), i -> ok(id, i != null))) return;
        }
        try { startActivity(new Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)); } catch (ActivityNotFoundException e) { toast("Choisissez Qibla One dans les réglages d’Android, rubrique Applications par défaut."); } ok(id, false);
    }
    private void position(int id) {
        demander(oui -> {
            if (!oui) { erreur(id, "La position n’est pas autorisée. Tapez le nom de votre ville."); return; }
            LocationManager lm = getSystemService(LocationManager.class); String src = null; for (String p : new String[]{LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER}) if (src == null && lm.getAllProviders().contains(p) && lm.isProviderEnabled(p) && (p.equals(LocationManager.NETWORK_PROVIDER) || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)) src = p;
            if (src == null) { erreur(id, "La localisation est désactivée sur ce téléphone."); return; }
            AtomicBoolean fait = new AtomicBoolean(); CancellationSignal stop = new CancellationSignal();
            Suite<Location> fin = l -> { if (!fait.compareAndSet(false, true)) return; if (l == null) erreur(id, "Position introuvable. Tapez le nom de votre ville."); else ok(id, objet("lat", l.getLatitude(), "lng", l.getLongitude())); };
            try {
                Location vue = lm.getLastKnownLocation(src); if (vue != null && System.currentTimeMillis() - vue.getTime() < 3600000) { fin.suite(vue); return; }
                LocationManagerCompat.getCurrentLocation(lm, src, stop, getMainExecutor0(), fin::suite);
                new Handler(Looper.getMainLooper()).postDelayed(() -> { if (!fait.get()) { fin.suite(vue); stop.cancel(); } }, 20000);
            } catch (SecurityException e) { fin.suite(null); }
        }, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION);
    }
    private java.util.concurrent.Executor getMainExecutor0() { return this::runOnUiThread; }

    private void choisirAdhan(int id) {
        if (!lancer(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), i -> {
            Uri u = i == null ? null : i.getData(); if (u == null) { ok(id, null); return; }
            DISQUE.execute(() -> {
                String nom = "Fichier audio"; File tmp = new File(getCacheDir(), "adhan");
                try {
                    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst() && c.getString(0) != null) nom = c.getString(0); }
                    try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(tmp)) { if (in == null) throw new IOException(); byte[] b = new byte[65536]; long n = 0; for (int k; (k = in.read(b)) > 0; ) { if ((n += k) > 40_000_000) throw new IOException("trop gros"); o.write(b, 0, k); } }
                    try (FileOutputStream o = new FileOutputStream(Son.adhan(this)); InputStream in = new java.io.FileInputStream(tmp)) { byte[] b = new byte[65536]; for (int k; (k = in.read(b)) > 0; ) o.write(b, 0, k); }
                    String f = nom; runOnUiThread(() -> ok(id, f));
                } catch (Exception e) { runOnUiThread(() -> erreur(id, "Ce fichier n’a pas pu être copié (40 Mo au maximum).")); } finally { tmp.delete(); }
            });
        })) erreur(id, "Aucun gestionnaire de fichiers disponible.");
    }
    private void effacer(Runnable fin) {
        WebStorage.getInstance().deleteAllData(); GeolocationPermissions.getInstance().clearAll(); for (Vue v : vues.values()) v.web.clearHistory(); ui.web.clearCache(true);
        CookieManager.getInstance().removeAllCookies(o -> { CookieManager.getInstance().flush(); fin.run(); });
    }
    private void effacerPrive(boolean debut) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) return; ProfileStore s = ProfileStore.getInstance();
        if (debut) try { s.deleteProfile(Vue.PRIVE); return; } catch (IllegalStateException e) { /* déjà chargé : on le vide */ }
        Profile p = s.getProfile(Vue.PRIVE); if (p == null) return; p.getCookieManager().removeAllCookies(null); p.getWebStorage().deleteAllData(); p.getGeolocationPermissions().clearAll();
    }

    /* ───────── Demandes des sites ───────── */
    void telecharger(Vue v, String url, String ua, String cd, String type) {
        CookieManager c = v.prive ? WebViewCompat.getProfile(v.web).getCookieManager() : CookieManager.getInstance(); dl.demander(url, ua, cd, type, c.getCookie(url));
    }
    boolean choisirFichiers(ValueCallback<Uri[]> c, WebChromeClient.FileChooserParams p) {
        Intent i = p.createIntent(); if (p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        if (!lancer(i, d -> {
            Uri[] u = null; if (d != null && d.getClipData() != null) { u = new Uri[d.getClipData().getItemCount()]; for (int k = 0; k < u.length; k++) u[k] = d.getClipData().getItemAt(k).getUri(); } else if (d != null && d.getData() != null) u = new Uri[]{d.getData()};
            // Un site ne doit jamais recevoir un fichier interne de Qibla One
            if (u != null) for (Uri x : u) if (!"content".equals(x.getScheme())) { u = null; break; }
            c.onReceiveValue(u);
        })) c.onReceiveValue(null);
        return true;
    }
    void autoriserPosition(String origine, GeolocationPermissions.Callback c) {
        if (Pages.interne(origine)) { c.invoke(origine, false, false); return; }
        confirmer("Partager votre position ?", Uri.parse(origine).getHost() + " demande à connaître votre position.", "Autoriser", o -> { if (o) demander(p -> c.invoke(origine, p, false), Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION); else c.invoke(origine, false, false); });
    }
    void autoriserMedias(PermissionRequest r) {
        List<String> p = new ArrayList<>(), res = new ArrayList<>(), noms = new ArrayList<>();
        for (String x : r.getResources()) { if (x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { p.add(Manifest.permission.CAMERA); res.add(x); noms.add("la caméra"); } if (x.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { p.add(Manifest.permission.RECORD_AUDIO); res.add(x); noms.add("le micro"); } }
        if (res.isEmpty()) { r.deny(); return; }
        confirmer("Autoriser " + String.join(" et ", noms) + " ?", r.getOrigin().getHost() + " demande l’accès à " + String.join(" et à ", noms).replace("à le ", "au ") + ".", "Autoriser", o -> { if (!o) { r.deny(); return; } demander(ok -> {
            List<String> eus = new ArrayList<>(); for (int k = 0; k < p.size(); k++) if (checkSelfPermission(p.get(k)) == PackageManager.PERMISSION_GRANTED) eus.add(res.get(k)); if (eus.isEmpty()) r.deny(); else r.grant(eus.toArray(new String[0]));
        }, p.toArray(new String[0])); });
    }
    /** Lien vers une autre application (téléphone, courriel, boutique…). */
    void externe(String url) {
        Intent i; try { i = url.startsWith("intent:") ? Intent.parseUri(url, Intent.URI_INTENT_SCHEME) : new Intent(Intent.ACTION_VIEW, Uri.parse(url)); } catch (java.net.URISyntaxException e) { return; }
        String s = i.getScheme(), secours = i.getStringExtra("browser_fallback_url"); if (s == null || s.matches("(?i)file|content|javascript|data|qibla")) return;
        // On ne garde que l'action et l'adresse : un site ne doit pas viser un composant précis ni passer d'autres données
        Intent net = new Intent(Intent.ACTION_VIEW, i.getData()).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(i.getPackage()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        if (getPackageName().equals(net.getPackage())) return;
        confirmer("Ouvrir une autre application ?", "Ce site veut ouvrir : " + i.getDataString(), "Ouvrir", o -> { if (o) try { startActivity(net); } catch (RuntimeException e) { if (secours != null && secours.startsWith("https://")) ouvrir(secours, false, false, visible); else toast("Aucune application ne peut ouvrir ce lien."); } });
    }
    boolean menuLien(Vue v) {
        WebView.HitTestResult r = v.web.getHitTestResult(); int t = r.getType(); String x = r.getExtra(); if (x == null || Pages.interne(v.web.getUrl())) return false;
        if (t == WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE) { Handler h = new Handler(Looper.getMainLooper(), m -> { menu(v, m.getData().getString("url"), x); return true; }); v.web.requestFocusNodeHref(h.obtainMessage()); return true; }
        if (t == WebView.HitTestResult.SRC_ANCHOR_TYPE) { menu(v, x, null); return true; } if (t == WebView.HitTestResult.IMAGE_TYPE) { menu(v, null, x); return true; } return false;
    }
    private void menu(Vue v, String lien, String image) {
        Map<String, Runnable> m = new LinkedHashMap<>(); boolean web = lien != null && lien.matches("(?i)https?://.+");
        if (web) { m.put("Ouvrir dans un nouvel onglet", () -> ouvrir(lien, v.prive, true, v.id)); if (!v.prive) m.put("Ouvrir dans un onglet privé", () -> ouvrir(lien, true, false, v.id)); m.put("Partager le lien", () -> commande("partager", objet("url", lien), 0)); }
        if (lien != null) m.put("Copier le lien", () -> commande("copier", objet("text", lien), 0));
        if (image != null && image.matches("(?i)https?://.+")) m.put("Télécharger l’image", () -> telecharger(v, image, v.web.getSettings().getUserAgentString(), null, null));
        if (m.isEmpty()) return; String[] n = m.keySet().toArray(new String[0]); new AlertDialog.Builder(this).setTitle(lien != null ? lien : image).setItems(n, (d, k) -> m.get(n[k]).run()).show();
    }
}
