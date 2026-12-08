'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tiendaApp', {
  leer: () => ipcRenderer.invoke('tienda:leer'),
  guardar: (datos) => ipcRenderer.invoke('tienda:guardar', datos),
  abrirCarpeta: () => ipcRenderer.invoke('tienda:carpeta'),
  version: () => ipcRenderer.invoke('app:version'),
  reenfocar: () => ipcRenderer.invoke('app:reenfocar'),
  buscarActualizacion: () => ipcRenderer.invoke('update:buscar'),
  instalarActualizacion: () => ipcRenderer.invoke('update:instalar'),
  alActualizar: (fn) => ipcRenderer.on('update:estado', (_e, d) => fn(d))
});
