// Service worker: uygulama dosyalarını önbelleğe alır, internet yokken de açılsın.
// Strateji: kendi dosyalarımız için "önce ağ, olmazsa önbellek" (güncellemeler hemen gelsin);
// CDN kütüphaneleri ve fontlar için "önce önbellek". Veri istekleri (Supabase) önbelleğe alınmaz.
const SURUM = "12h-v17";
const CEKIRDEK = ["./", "index.html", "css/app.css", "js/main.js", "js/config.js", "manifest.webmanifest", "icons/ikon.svg"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SURUM).then(c => c.addAll(CEKIRDEK)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SURUM).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.hostname.endsWith("supabase.co")) return; // veri: her zaman ağ
  const cdn = /cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.hostname);
  if (cdn) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(y => { const k = y.clone(); caches.open(SURUM).then(c => c.put(e.request, k)); return y; })));
    return;
  }
  if (u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(y => { if (y.ok) { const k = y.clone(); caches.open(SURUM).then(c => c.put(e.request, k)); } return y; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
