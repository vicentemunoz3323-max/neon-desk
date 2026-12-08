if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let listo = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!listo) { listo = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
