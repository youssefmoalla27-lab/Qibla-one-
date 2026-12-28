# Qibla One, navigateur islamique

<img src="build/icon.png" width="160" alt="Logo de Qibla One">

Un navigateur Web pour **PC** (Windows, Linux, macOS) et **Android**, et une application pour **iPhone**, avec les horaires de prière, le Coran, la qibla, le tasbih, des invocations et un filtrage des sites pour adultes, des jeux d'argent et des publicités.

Les versions partagent le même cœur : horaires, Coran, qibla, tasbih et invocations sont identiques. Sur iPhone, les sites s'ouvrent dans Safari : le filtrage et les onglets n'existent que sur PC et Android.

## Installer

- **Android 8 ou plus récent** : ouvrir `Qibla-One-1.0.0-android.apk` sur le téléphone, puis autoriser l'installation depuis cette source. « Android System WebView » doit être à jour (Play Store).
- **iPhone** : ouvrir <https://youssefmoalla27-lab.github.io/Qibla-one-/> dans Safari, toucher Partager, puis « Sur l'écran d'accueil ». Elle marche ensuite hors connexion, sauf les récitations.
- **Windows** : décompresser `Qibla-One-1.0.0-win-x64.zip`, puis ouvrir `Qibla One.exe`. L'application n'est pas signée : si Windows affiche un avertissement, choisir « Informations complémentaires », puis « Exécuter quand même ».
- **Linux** : `chmod +x Qibla-One-1.0.0-linux-x86_64.AppImage`, puis l'ouvrir.
- **macOS, ou depuis le code** : installer Node.js, puis `npm install` et `npm start`. `npm run dist:mac` crée un `.dmg` (à lancer sur un Mac).

Au premier lancement, choisir sa ville et la méthode de sa mosquée dans Réglages. Sur téléphone, activer les rappels depuis la page d'accueil.

GitHub fabrique aussi toutes les versions : onglet **Actions**, dernière exécution, rubrique **Artifacts**.

## Développer

| Commande | Effet |
|---|---|
| `npm start` | Lance le navigateur sur PC |
| `npm test` | Tests des horaires, du filtrage et de la barre d'adresse |
| `npm run test:e2e` | Scénario complet dans le vrai navigateur PC |
| `npm run test:mobile` | Interface du téléphone dans un écran simulé (demande `playwright`) |
| `npm run web`, `npm run test:web` | Version iPhone, dans `site/`, puis ses essais (demande `playwright`) |
| `npm run test:iphone` | Essai dans le vrai Safari du simulateur d'iPhone (sur Mac, avec Xcode) |
| `npm run icones` | Refait toutes les icônes à partir de `build/logo.png` |
| `npm run data` | Régénère `src/data` à partir de `sources/` |
| `npm run dist:win`, `npm run dist:linux` | Versions PC, dans `dist/` |
| `npm run dist:android` | APK, dans `android/app/build/outputs/apk/release/` (demande Java 17+ et le SDK Android) |

- `src/core.js` : cœur commun au PC et au téléphone (réglages, prières, historique, code de verrouillage)
- `src/prayer.js`, `src/omnibox.js`, `src/filter-rules.js` : horaires et qibla, barre d'adresse, règles de filtrage
- `src/pages/` : pages `qibla://` communes
- `src/main.js`, `src/filter.js` : version PC (Electron)
- `src/mobile/` : interface et pont de la version téléphone
- `src/web/` : version iPhone, une application Web installable
- `android/` : application Android ; `npm run mobile` y copie les pages

Pour mettre à jour les listes de filtrage, remplacer `sources/hosts-*.txt` par les versions récentes de StevenBlack/hosts, puis lancer `npm run data`.

### Clé de signature Android

Android n'accepte une mise à jour que si elle porte la même signature. La clé (`android/qibla.jks` et `android/cle.properties`) n'est **jamais** envoyée sur GitHub : gardez-en une copie en lieu sûr. Pour que GitHub signe avec elle, ajoutez les secrets `QIBLA_CLE` (le fichier `.jks` en base64) et `QIBLA_CLE_MDP`. Sans elle, l'APK de GitHub porte une clé d'essai : il ne pourra pas mettre à jour une version déjà installée.

## Limites

- Le filtrage agit par nom de site : il réduit les risques, sans tout bloquer. Sur téléphone, le mode restreint de YouTube n'est pas imposé.
- Les horaires sont calculés. Comparez-les à ceux de votre mosquée et corrigez-les au besoin dans Réglages.
- Sur iPhone, l'appel retentit seulement quand Qibla One est ouvert. Pour être prévenu quand il est fermé, Réglages propose d'ajouter 30 jours d'horaires au calendrier ; il faut recommencer chaque mois.

## Sources

Texte arabe : Quran Academy (uthmani, Hafs). Traduction : Rachid Maach, QuranEnc.com. Récitations et minutage : mp3quran.net. Horaires : bibliothèque Adhan. Villes : GeoNames (CC BY 4.0). Filtres : StevenBlack/hosts (MIT). Polices : Readex Pro, Amiri, Amiri Quran (OFL).
