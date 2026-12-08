'use strict';
/* ============================================================
   ORT TIENDA · proceso principal
   - Una sola ventana, una sola instancia.
   - Los datos de la tienda (productos, categorías, carrito y ventas) se guardan en
     <userData>/tienda.json (por ejemplo ~/.config/ort-tienda/tienda.json).
   - Actualizaciones por GitHub Releases (solo en la app instalada).
   ============================================================ */
const { app, BrowserWindow, ipcMain, shell, Notification, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

app.setName('ort-tienda');
if (process.platform === 'linux') app.commandLine.appendSwitch('class', 'ort-tienda');

const esPrincipal = app.requestSingleInstanceLock();
if (!esPrincipal) app.quit();

let ventana = null;
app.on('second-instance', () => {
  if (ventana && !ventana.isDestroyed()) { if (ventana.isMinimized()) ventana.restore(); ventana.show(); ventana.focus(); }
});

/* ---------- Datos ---------- */
const rutaDatos = () => path.join(app.getPath('userData'), 'tienda.json');

ipcMain.handle('tienda:leer', () => {
  try { return JSON.parse(fs.readFileSync(rutaDatos(), 'utf8')); } catch (e) { return null; }
});
ipcMain.handle('tienda:guardar', (_e, datos) => {
  try {
    const texto = JSON.stringify(datos);
    if (texto.length > 50 * 1024 * 1024) return { ok: false, error: 'Los datos son demasiado grandes.' };
    fs.mkdirSync(path.dirname(rutaDatos()), { recursive: true });
    const tmp = rutaDatos() + '.tmp';
    fs.writeFileSync(tmp, texto);
    fs.renameSync(tmp, rutaDatos());   // se escribe completo o no se escribe
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('tienda:carpeta', () => shell.openPath(app.getPath('userData')));
ipcMain.handle('app:version', () => app.getVersion());
// Bug de Electron en Linux: después de un diálogo los campos dejan de recibir teclado
ipcMain.handle('app:reenfocar', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w && !w.isDestroyed()) { w.blur(); w.focus(); w.webContents.focus(); }
  return true;
});

/* ---------- Ventana ---------- */
function icono() {
  const img = nativeImage.createFromPath(path.join(__dirname, 'icons', '48x48.png'));
  const hd = path.join(__dirname, 'icons', '96x96.png');
  if (!img.isEmpty() && fs.existsSync(hd)) img.addRepresentation({ scaleFactor: 2, buffer: fs.readFileSync(hd) });
  return img.isEmpty() ? path.join(__dirname, 'logo.png') : img;
}

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1280, height: 860, minWidth: 820, minHeight: 560,
    backgroundColor: '#eceff3', autoHideMenuBar: true, icon: icono(),
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, 'preload.js') }
  });
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
  ventana.on('closed', () => { ventana = null; });
  ventana.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  if (!esPrincipal) return;
  crearVentana();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) crearVentana(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

/* ---------- Actualizaciones (GitHub Releases) ---------- */
let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch (e) { console.log('[update] falta electron-updater: corre "npm install"'); }

function enviarUpdate(estado, datos = {}) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('update:estado', { estado, ...datos });
}
if (autoUpdater) {
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => enviarUpdate('buscando'));
  autoUpdater.on('update-not-available', () => enviarUpdate('actual', { version: app.getVersion() }));
  autoUpdater.on('update-available', (info) => {
    enviarUpdate('disponible', { version: info.version });
    if (Notification.isSupported()) new Notification({ title: 'ORT Tienda', body: `Nueva versión ${info.version}: se está descargando.` }).show();
  });
  autoUpdater.on('download-progress', (p) => enviarUpdate('descargando', { porcentaje: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => enviarUpdate('lista', { version: info.version }));
  autoUpdater.on('error', (e) => enviarUpdate('error', { mensaje: e ? String(e.message).split('\n')[0] : 'Error desconocido' }));
}
async function buscarActualizaciones() {
  if (!autoUpdater) return enviarUpdate('error', { mensaje: 'Falta electron-updater. Corre "npm install".' });
  if (!app.isPackaged) return enviarUpdate('dev');
  try { await autoUpdater.checkForUpdates(); } catch (e) { enviarUpdate('error', { mensaje: String(e.message).split('\n')[0] }); }
}
ipcMain.handle('update:buscar', () => buscarActualizaciones());
ipcMain.handle('update:instalar', () => { if (autoUpdater) autoUpdater.quitAndInstall(); });
app.whenReady().then(() => {
  if (!app.isPackaged || !esPrincipal) return;
  setTimeout(buscarActualizaciones, 5000);
  setInterval(buscarActualizaciones, 60 * 60 * 1000);
});
