// Compile et lance les tests Java du téléphone, sans appareil Android.
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..');
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT, jar = path.join(sdk, 'platforms/android-36/android.jar'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'java-')), J = (t, f) => path.join(root, `android/app/src/${t}/java/fr/qiblaone/navigateur/${f}.java`), run = (c, ...a) => execFileSync(c, a, { stdio: 'inherit' });
run('javac', '-nowarn', '-encoding', 'UTF-8', '-cp', jar, '-d', out, J('main', 'Pages'), J('main', 'Filtre'), J('test', 'PagesTest'), J('test', 'FiltreTest'));
run('java', '-cp', out + path.delimiter + jar, 'fr.qiblaone.navigateur.PagesTest'); run('java', '-cp', out + path.delimiter + jar, 'fr.qiblaone.navigateur.FiltreTest', path.join(root, 'src/data'));
