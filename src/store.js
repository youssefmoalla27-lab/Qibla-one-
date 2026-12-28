// Petits fichiers JSON dans le profil utilisateur, écrits de façon atomique.
const fs = require('fs'), path = require('path'), { merge } = require('./core');

class Store {
  constructor(dir, name, defaults) {
    this.file = path.join(dir, name + '.json');
    this.data = JSON.parse(JSON.stringify(defaults));
    try {
      const saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = Array.isArray(defaults) ? saved : merge(this.data, saved);
    } catch (e) {
      if (e.code !== 'ENOENT') { try { fs.renameSync(this.file, this.file + '.illisible'); } catch {} }
    }
  }
  save() { clearTimeout(this.t); this.t = setTimeout(() => this.flush(), 400); }
  flush() {
    clearTimeout(this.t); this.t = null;
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
