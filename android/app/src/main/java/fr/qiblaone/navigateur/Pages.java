package fr.qiblaone.navigateur;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Sert les pages qibla:// embarquées dans l'application, à l'adresse https://page.qibla.invalid/ (domaine qui ne peut pas exister sur Internet). */
final class Pages {
    static final String DOMAINE = ".qibla.invalid", SCHEMA = "qibla://";
    static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https: http:; connect-src 'self' https://www.mp3quran.net; media-src 'self' https://cdn.mp3quran.net; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    private static final Set<String> PAGES = new HashSet<>(Arrays.asList("accueil", "coran", "priere", "qibla", "tasbih", "invocations", "reglages", "bibliotheque", "bloque", "erreur"));
    private static final Map<String, String> TYPES = new HashMap<>();
    static { String[] t = {"html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "woff2", "font/woff2", "png", "image/png", "txt", "text/plain"}; for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]); }

    static boolean interne(String url) { if (url == null || !url.startsWith("https://")) return false; String h = Uri.parse(url).getHost(); return h != null && h.endsWith(DOMAINE); }
    static String versWeb(String url) {
        if (!url.startsWith(SCHEMA)) return url;
        String s = url.substring(SCHEMA.length()); int i = 0; while (i < s.length() && "/?#".indexOf(s.charAt(i)) < 0) i++;
        String page = s.substring(0, i), reste = s.substring(i); if (!PAGES.contains(page)) page = "accueil";
        return "https://" + page + DOMAINE + (reste.startsWith("/") ? reste : "/" + reste);
    }
    static String versQibla(String url) { return interne(url) ? "qibla://" + url.substring(8).replaceFirst("\\.qibla\\.invalid", "") : url; }

    /** Réponse à une requête vers nos pages. « permis » : la demande vient bien d'une de nos pages. */
    static WebResourceResponse servir(Context c, WebResourceRequest r, boolean interfaceQibla, boolean permis, String phase, String mode) {
        String page = r.getUrl().getHost().replace(DOMAINE, ""), p = r.getUrl().getPath();
        if (!r.getMethod().equals("GET") || p == null || !(PAGES.contains(page) || interfaceQibla && page.equals("mobile"))) return vide(403);
        boolean racine = p.isEmpty() || p.equals("/");
        if (racine ? !r.isForMainFrame() : !permis || r.isForMainFrame() || p.contains("..") || !p.matches("/(pages|assets|data|mobile)/[\\w./-]+")) return vide(403);
        String f = racine ? "pages/" + page + ".html" : p.substring(1), type = TYPES.get(f.substring(f.lastIndexOf('.') + 1));
        Map<String, String> h = new HashMap<>();
        h.put("Content-Security-Policy", CSP); h.put("X-Content-Type-Options", "nosniff"); h.put("Cache-Control", "no-store"); h.put("Referrer-Policy", "same-origin");
        try {
            InputStream in = c.getAssets().open(f);
            if (racine) {
                String t = new String(lire(in), StandardCharsets.UTF_8).replace("<html lang=\"fr\"", "<html lang=\"fr\" data-phase=\"" + phase + "\" data-mode=\"" + mode + "\"");
                if (!page.equals("mobile")) t = t.replace("<script src=\"/assets/common.js\">", "<script src=\"/mobile/bridge.js\"></script><script src=\"/assets/common.js\">");
                in = new ByteArrayInputStream(t.getBytes(StandardCharsets.UTF_8));
            }
            return new WebResourceResponse(type == null ? "application/octet-stream" : type, "utf-8", 200, "OK", h, in);
        } catch (IOException e) { return vide(404); }
    }
    static WebResourceResponse vide(int code) { return new WebResourceResponse("text/plain", "utf-8", code, "Non", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
    static byte[] lire(InputStream in) throws IOException {
        try (InputStream i = in; ByteArrayOutputStream o = new ByteArrayOutputStream()) { byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); }
    }
}
