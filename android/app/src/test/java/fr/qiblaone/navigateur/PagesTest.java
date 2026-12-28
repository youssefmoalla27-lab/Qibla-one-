package fr.qiblaone.navigateur;

/** Vérifie la traduction des adresses internes : qibla://page/ ↔ https://page.qibla.invalid/. */
public final class PagesTest {
    static void egal(String a, String b) { if (!a.equals(b)) throw new AssertionError(b + " au lieu de " + a); }
    public static void main(String[] x) {
        for (String p : "accueil coran priere qibla tasbih invocations reglages bibliotheque bloque erreur".split(" ")) egal("https://" + p + ".qibla.invalid/", Pages.versWeb("qibla://" + p + "/"));
        egal("https://coran.qibla.invalid/?s=36&v=5", Pages.versWeb("qibla://coran/?s=36&v=5")); egal("https://qibla.qibla.invalid/", Pages.versWeb("qibla://qibla")); egal("https://accueil.qibla.invalid/x", Pages.versWeb("qibla://inconnue/x"));
        egal("https://exemple.fr/", Pages.versWeb("https://exemple.fr/"));
        System.out.println("adresses Android : ok");
    }
}
