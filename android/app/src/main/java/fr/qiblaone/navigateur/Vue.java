package fr.qiblaone.navigateur;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Message;
import android.util.Base64;
import android.view.View;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebBackForwardList;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.UserAgentMetadata;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayOutputStream;
import java.util.Collections;
import org.json.JSONObject;

/** Une vue Web : l'interface de Qibla One, un onglet ou le panneau (Coran, prière…). */
@SuppressLint("SetJavaScriptEnabled")
final class Vue {
    static final String INTERFACE = "interface", PANNEAU = "panneau", PRIVE = "prive";
    final String id; final boolean prive; final WebView web; private final MainActivity a;
    JavaScriptReplyProxy reponse;
    private volatile boolean surQibla; private String demande = ""; private final String agent;

    Vue(MainActivity a, String id, boolean prive) {
        this.a = a; this.id = id; this.prive = prive; web = new WebView(a);
        if (prive) WebViewCompat.setProfile(web, PRIVE);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true);
        s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false); s.setSupportMultipleWindows(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(!estPanneau());
        // Qibla One est un vrai navigateur : sans ces deux mentions, des sites servent une version bridée pour applications
        agent = s.getUserAgentString().replace("; wv", "").replaceFirst("Version/[\\d.]+ ", ""); s.setUserAgentString(agent);
        if (estInterface()) { s.setTextZoom(100); s.setSupportZoom(false); s.setSupportMultipleWindows(false); }
        WebViewCompat.addWebMessageListener(web, "qiblaNatif", Collections.singleton("https://*" + Pages.DOMAINE), (v, m, origine, principal, r) -> {
            String h = origine.getHost(); if (!principal || h == null || h.equals("mobile" + Pages.DOMAINE) != estInterface()) return;
            reponse = r; a.message(this, m.getData());
        });
        web.setWebViewClient(new Client()); web.setWebChromeClient(new Chrome());
        web.setDownloadListener((u, ua, cd, type, n) -> a.telecharger(this, u, ua, cd, type));
        web.setFindListener((i, n, fini) -> { if (fini) a.evenement("trouve", MainActivity.objet("n", n, "i", n == 0 ? 0 : i + 1)); });
        if (!estInterface()) web.setOnLongClickListener(v -> a.menuLien(this));
    }
    boolean estInterface() { return id.equals(INTERFACE); }
    boolean estPanneau() { return id.equals(PANNEAU); }
    boolean estOnglet() { return !estInterface() && !estPanneau(); }

    void envoyer(String json) { if (reponse != null) try { reponse.postMessage(json); } catch (RuntimeException e) { reponse = null; } }

    /** Charge une adresse après passage par le filtre. */
    void charger(String url) {
        url = Pages.versWeb(url);
        if (!url.startsWith("https://") && !url.startsWith("http://")) return;
        String u = Pages.interne(url) ? url : a.destination(url);
        demande = u; web.loadUrl(u);
    }
    /** Avance ou recule, en sautant la page qui avait mené à un écran d'erreur ou de blocage. */
    void aller(int d) {
        WebBackForwardList l = web.copyBackForwardList(); int i = l.getCurrentIndex(), but = i + d;
        if (d < 0 && i > 0) {
            Uri u = Uri.parse(l.getItemAtIndex(i).getUrl()); String h = u.getHost();
            if (("erreur" + Pages.DOMAINE).equals(h) || ("bloque" + Pages.DOMAINE).equals(h)) { String x = u.getQueryParameter("u"); if (x != null && x.equals(l.getItemAtIndex(but).getUrl())) but--; }
        }
        if (but < 0) charger("qibla://accueil/"); else if (but < l.getSize()) web.goBackOrForward(but - i);
    }
    void ordinateur(boolean on) {
        WebSettings s = web.getSettings();
        s.setUserAgentString(on ? agent.replaceFirst("\\([^)]*\\)", "(X11; Linux x86_64)").replace(" Mobile ", " ") : agent);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.USER_AGENT_METADATA)) WebSettingsCompat.setUserAgentMetadata(s, new UserAgentMetadata.Builder(WebSettingsCompat.getUserAgentMetadata(s)).setMobile(!on).setPlatform(on ? "Linux" : "Android").build());
        web.reload();
    }
    void detruire() { reponse = null; web.stopLoading(); if (web.getParent() != null) ((android.view.ViewGroup) web.getParent()).removeView(web); web.destroy(); }

    private void etat(Object... kv) { if (estOnglet()) { JSONObject o = MainActivity.objet(kv); MainActivity.mettre(o, "id", id); a.evenement("page", o); } }
    private void adresse(String url) { etat("url", Pages.versQibla(url), "back", web.canGoBack(), "fwd", web.canGoForward()); }
    private void erreur(String url, String code) { if (!Pages.interne(url)) web.loadUrl("https://erreur" + Pages.DOMAINE + "/?u=" + Uri.encode(url) + "&c=" + Uri.encode(code)); }

    private final class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl(); String h = u.getHost(); if (h == null) return null;
            if (h.endsWith(Pages.DOMAINE)) {
                if (r.isForMainFrame()) surQibla = true;
                String ref = r.getRequestHeaders().get("Referer");
                return Pages.servir(a, r, estInterface(), surQibla || Pages.interne(ref), a.phase, a.mode);
            }
            if (estInterface() && r.isForMainFrame()) return Pages.vide(403);
            String cat = a.filtre().verifier(h);
            if (r.isForMainFrame()) {
                surQibla = false; String d = a.destination(u.toString());
                if (!d.equals(u.toString())) { v.post(() -> v.loadUrl(d)); return Pages.vide(403); }
            }
            return cat == null ? null : Pages.vide(403);
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            String u = r.getUrl().toString(), s = String.valueOf(r.getUrl().getScheme()); boolean http = s.equals("http") || s.equals("https");
            if (!r.isForMainFrame()) return !http && !s.equals("about") && !s.equals("data") && !s.equals("blob");
            if (estInterface()) return true;
            // Un site ne peut pas ouvrir nos pages internes
            if (Pages.interne(u)) return r.isRedirect() || !Pages.interne(v.getUrl());
            if (http) {
                if (estPanneau()) { a.ouvrir(u, false, false, null); return true; }
                String d = a.destination(u); if (!d.equals(u)) { v.loadUrl(d); return true; }
                demande = u; return false;
            }
            if (s.equals("about") || s.equals("blob")) return false;
            if (r.hasGesture()) a.externe(u);
            return true;
        }
        @Override public void onPageStarted(WebView v, String url, Bitmap i) { demande = url; etat("url", Pages.versQibla(url), "loading", true, "progress", 5, "back", v.canGoBack(), "fwd", v.canGoForward()); }
        @Override public void onPageFinished(WebView v, String url) { etat("loading", false, "back", v.canGoBack(), "fwd", v.canGoForward()); if (estPanneau()) a.placer(); }
        @Override public void doUpdateVisitedHistory(WebView v, String url, boolean recharge) {
            adresse(url); a.placer();
            if (!recharge && estOnglet() && url.startsWith("http") && !Pages.interne(url)) a.evenement("visite", MainActivity.objet("id", id, "url", url, "title", titre(v)));
        }
        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) erreur(r.getUrl().toString(), String.valueOf(e.getDescription()).replace("net::", "")); }
        @Override public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) { h.cancel(); if (e.getUrl().equals(demande)) erreur(demande, "ERR_CERT_INVALID"); }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { a.plantage(Vue.this, d.didCrash()); return true; }
    }
    private static String titre(WebView v) { String t = v.getTitle(); return t == null ? "" : t; }

    private final class Chrome extends WebChromeClient {
        @Override public void onProgressChanged(WebView v, int p) { etat("progress", p, "loading", p < 100); }
        @Override public void onReceivedTitle(WebView v, String t) {
            etat("title", t); String u = v.getUrl(); if (u != null && !Pages.interne(u)) a.evenement("titre", MainActivity.objet("id", id, "url", u, "title", t));
        }
        @Override public void onReceivedIcon(WebView v, Bitmap b) {
            if (b == null || !estOnglet() || Pages.interne(v.getUrl())) return;
            ByteArrayOutputStream o = new ByteArrayOutputStream(); Bitmap.createScaledBitmap(b, 64, 64, true).compress(Bitmap.CompressFormat.PNG, 100, o);
            etat("icon", "data:image/png;base64," + Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP));
        }
        @Override public boolean onCreateWindow(WebView v, boolean dialogue, boolean geste, Message m) {
            if (!geste || !estOnglet()) return false;
            Vue n = a.fenetre(Vue.this); ((WebView.WebViewTransport) m.obj).setWebView(n.web); m.sendToTarget(); return true;
        }
        @Override public void onCloseWindow(WebView v) { if (estOnglet()) a.evenement("fermer", MainActivity.objet("id", id)); }
        @Override public void onShowCustomView(View v, CustomViewCallback c) { a.pleinEcran(v, c); }
        @Override public void onHideCustomView() { a.pleinEcran(null, null); }
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> c, FileChooserParams p) { return a.choisirFichiers(c, p); }
        @Override public void onGeolocationPermissionsShowPrompt(String origine, GeolocationPermissions.Callback c) { a.autoriserPosition(origine, c); }
        @Override public void onPermissionRequest(PermissionRequest r) { a.runOnUiThread(() -> a.autoriserMedias(r)); }
    }
}
