package fr.qiblaone.navigateur;

import java.io.FileInputStream;
import java.util.Collections;

/** Vérifie que le filtre du téléphone donne les mêmes réponses que celui du PC. Se lance avec java, sans Android. */
public final class FiltreTest {
    static void egal(Object a, Object b, String m) { if (a == null ? b != null : !a.equals(b)) throw new AssertionError(m + " : " + b + " au lieu de " + a); }
    public static void main(String[] x) throws Exception {
        String d = x[0] + "/block-";
        Filtre f = new Filtre(new Filtre.Liste(new FileInputStream(d + "adult.txt")), new Filtre.Liste(new FileInputStream(d + "gambling.txt")), new Filtre.Liste(new FileInputStream(d + "ads.txt")));
        String[][] cas = {{"fr.pornhub.com", "adult"}, {"www.winamax.fr", "gambling"}, {"doubleclick.net", "ads"}, {"truc.xxx", "adult"}, {"WWW.FDJ.FR.", "gambling"}};
        for (String[] c : cas) egal(c[1], f.verifier(c[0]), c[0]);
        for (String h : "www.google.com fr.wikipedia.org www.essex.ac.uk github.com www.youtube.com www.lemonde.fr mp3quran.net www.mp3quran.net cdn.mp3quran.net www.ameli.fr www.leboncoin.fr accueil.qibla.invalid localhost".split(" ")) egal(null, f.verifier(h), h);
        Filtre.Regles r = new Filtre.Regles(); r.allow = Collections.singleton("pmu.fr"); r.block = Collections.singleton("exemple.com"); r.ads = false; r.once = Collections.singleton("www.winamax.fr"); f.regles = r;
        egal(null, f.verifier("www.pmu.fr"), "autorisé"); egal("custom", f.verifier("a.exemple.com"), "bloqué"); egal(null, f.verifier("notexemple.com"), "voisin"); egal(null, f.verifier("doubleclick.net"), "pubs permises"); egal(null, f.verifier("www.winamax.fr"), "une fois");
        egal("https://www.google.fr/search?q=a&safe=active", Filtre.rechercheSure("https://www.google.fr/search?q=a&safe=off"), "google"); egal(null, Filtre.rechercheSure("https://www.google.fr/search?q=a&safe=active"), "déjà strict");
        egal("https://duckduckgo.com/?q=a%20b&kp=1#x", Filtre.rechercheSure("https://duckduckgo.com/?q=a%20b#x"), "ddg"); egal("https://www.bing.com/images/search?q=a|b&adlt=strict", Filtre.rechercheSure("https://www.bing.com/images/search?q=a|b"), "bing"); egal("https://www.google.com/search?q={a}^&safe=active", Filtre.rechercheSure("https://www.google.com/search?q={a}^"), "caractères spéciaux"); egal(null, Filtre.rechercheSure("https://exemple.com/search?q=a"), "autre"); egal(null, Filtre.rechercheSure("https://evilgoogle.com/search?q=a"), "faux google");
        System.out.println("filtre Android : ok");
    }
}
