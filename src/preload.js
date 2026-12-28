// Le pont n'existe que sur les pages internes qibla:// ; le processus principal revérifie l'expéditeur.
const { contextBridge, ipcRenderer } = require('electron');
if (location.protocol === 'qibla:') {
  contextBridge.exposeInMainWorld('qibla', {
    call: (method, ...args) => ipcRenderer.invoke('qibla', method, args),
    on: cb => { ipcRenderer.on('app-event', (_e, name, data) => cb(name, data)); },
    platform: process.platform,
  });
}
