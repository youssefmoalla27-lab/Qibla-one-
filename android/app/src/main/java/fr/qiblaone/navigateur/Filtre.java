package fr.qiblaone.navigateur;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Collections;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Filtrage par domaine et recherche sécurisée. Mêmes règles que src/filter.js et src/filter-rules.js. */
final class Filtre {
    /** Une liste de domaines gardée sous forme d'empreintes 64 bits triées : 170 000 domaines tiennent dans 1,3 Mo. */
    static final class Liste {
        private final long[] h;
        Liste(InputStream in) throws IOException {
            long[] a = new long[90000]; int n = 0;
            try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                for (String l; (l = r.readLine()) != null; ) if (!l.isEmpty()) { if (n == a.length) a = Arrays.copyOf(a, n * 2); a[n++] = empreinte(l, 0); }
            }
            h = Arrays.copyOf(a, n); Arrays.sort(h);
        }
        boolean contient(String host) {
            for (int i = 0; i >= 0 && host.indexOf('.', i) >= 0; ) {
                if (Arrays.binarySearch(h, empreinte(host, i)) >= 0) return true;
                i = host.indexOf('.', i) + 1;
            }
            return false;
        }
        private static long empreinte(String s, int from) {
            long x = 0xcbf29ce484222325L;
            for (int i = from; i < s.length(); i++) { x ^= s.charAt(i); x *= 0x100000001b3L; }
            return x;
        }
    }

    static final class Regles {
        boolean adult = true, gambling = true, ads = true, safe = true;
        Set<String> block = Collections.emptySet(), allow = Collections.emptySet(), once = Collections.emptySet();
    }

    private static final Pattern TLD = Pattern.compile("\\.(xxx|porn|sex|adult|sexy|cam)$"), MOT = Pattern.compile("porn|xvideo|xnxx|xhamster|hentai");
    private static final Pattern GOOGLE = Pattern.compile("^(www\\.)?google\\.[a-z.]{2,6}$");
    private static final Pattern ADRESSE = Pattern.compile("^https?://(?:[^/?#@]*@)?([^/:?#]+)(?::\\d+)?([^?#]*)(?:\\?([^#]*))?");
    private final Liste adult, gambling, ads;
    volatile Regles regles = new Regles();

    Filtre(Liste adult, Liste gambling, Liste ads) { this.adult = adult; this.gambling = gambling; this.ads = ads; }

    private static boolean dans(Set<String> set, String host) {
        if (set.isEmpty()) return false;
        for (String h = host; h.indexOf('.') >= 0; h = h.substring(h.indexOf('.') + 1)) if (set.contains(h)) return true;
        return false;
    }

    /** Catégorie bloquante (adult, gambling, ads, custom), ou null. */
    String verifier(String host) {
        if (host == null) return null;
        host = host.toLowerCase(Locale.ROOT); if (host.endsWith(".")) host = host.substring(0, host.length() - 1);
        Regles r = regles;
        if (r.once.contains(host) || dans(r.allow, host)) return null;
        if (dans(r.block, host)) return "custom";
        if (r.adult && (adult.contient(host) || TLD.matcher(host).find() || MOT.matcher(host).find())) return "adult";
        if (r.gambling && gambling.contient(host)) return "gambling";
        if (r.ads && ads.contient(host)) return "ads";
        return null;
    }

    /** Adresse corrigée pour imposer le mode strict, ou null si rien à changer. */
    static String rechercheSure(String url) {
        Matcher m = ADRESSE.matcher(url);
        if (!m.find() || m.group(3) == null) return null;
        String host = m.group(1).toLowerCase(Locale.ROOT), path = m.group(2), query = m.group(3);
        boolean q = a(query, "q");
        if (GOOGLE.matcher(host).find() && (path.startsWith("/search") || path.startsWith("/images"))) return avec(url, "safe", "active");
        if (host.matches("(.*\\.)?bing\\.com") && path.matches("/(search|images|videos).*")) return avec(url, "adlt", "strict");
        if (host.matches("(www\\.)?duckduckgo\\.com") && q) return avec(url, "kp", "1");
        if (host.matches("(www\\.)?qwant\\.com") && q) return avec(url, "s", "2");
        if (host.matches("(.*\\.)?search\\.yahoo\\.com") && a(query, "p")) return avec(url, "vm", "r");
        return null;
    }
    private static boolean a(String query, String k) { return ("&" + query).contains("&" + k + "="); }
    private static String avec(String url, String k, String v) {
        String frag = ""; int f = url.indexOf('#'); if (f >= 0) { frag = url.substring(f); url = url.substring(0, f); }
        int i = url.indexOf('?'); StringBuilder out = new StringBuilder(); int n = 0; boolean bon = false;
        for (String p : url.substring(i + 1).split("&")) {
            if (p.startsWith(k + "=")) { n++; bon = p.equals(k + "=" + v); } else if (!p.isEmpty()) out.append(p).append('&');
        }
        return n == 1 && bon ? null : url.substring(0, i + 1) + out + k + "=" + v + frag;
    }
}
