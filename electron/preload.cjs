const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('airstageDesktop', {
  isElectron: true,
  platform: process.platform,
});
