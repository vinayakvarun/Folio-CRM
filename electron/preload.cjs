'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Minimal, frozen desktop bridge exposed to the renderer with contextIsolation enabled.
contextBridge.exposeInMainWorld(
  'folioDesktop',
  Object.freeze({
    isDesktop: true,
    platform: process.platform,
    printDocument: () => {
      ipcRenderer.send('folio:print');
    },
  }),
);
