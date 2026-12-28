// Pose l'icône et le nom dans l'exécutable Windows, sans dépendre de Wine.
const fs = require('fs'), path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'win32') return;
  const { NtExecutable, NtExecutableResource, Data, Resource } = await import('resedit');
  const exe = path.join(ctx.appOutDir, 'Qibla One.exe'), pe = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = NtExecutableResource.from(pe);
  const ico = Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  for (const g of Resource.IconGroupEntry.fromEntries(res.entries)) Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, ico.icons.map(i => i.data));
  const v = Resource.VersionInfo.fromEntries(res.entries)[0], ver = ctx.packager.appInfo.version;
  if (v) { for (const l of v.getAllLanguagesForStringValues()) v.setStringValues(l, { ProductName: 'Qibla One', FileDescription: 'Qibla One', CompanyName: 'Qibla One', InternalName: 'Qibla One', OriginalFilename: 'Qibla One.exe', LegalCopyright: '' }); const n = ver.split('.').map(Number); v.setFileVersion(n[0], n[1], n[2], 0); v.setProductVersion(n[0], n[1], n[2], 0); v.outputToResourceEntries(res.entries); }
  res.outputResource(pe); fs.writeFileSync(exe, Buffer.from(pe.generate()));
};
