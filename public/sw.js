/* 七日菜店 · Service Worker（v3.0：Vite 构建版）
   缓存名由 index.html 的 Last-Modified / ETag 自动生成，不手改版本号；
   导航 network-first，静态资源 cache-first（带 hash 的 /assets/* 首次访问时自动入缓存）；
   新 SW 接管后页面自动刷新一次。 */
const PREFIX = "qcr-";
const ASSETS = [
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.webp",
  "./icons/icon-maskable-512.webp",
  "./icons/apple-touch-icon.png",
  "./art/scenes/apple-bruise.svg",
  "./art/scenes/strawberry.svg",
  "./art/scenes/banana.svg",
  "./art/scenes/potato.svg",
  "./art/scenes/flour.svg",
  "./art/scenes/peanut.svg",
  "./art/scenes/tremella.svg",
  "./art/scenes/sugarcane.svg",
  "./art/scenes/tomato.svg",
  "./art/scenes/crab.svg"
];
let ACTIVE_CACHE = "";

function stampOf(res) {
  const raw = res.headers.get("etag") || res.headers.get("last-modified") || String(Date.now());
  return PREFIX + raw.replace(/[^a-zA-Z0-9]/g, "").slice(-48);
}

async function activeCache() {
  if (ACTIVE_CACHE) return caches.open(ACTIVE_CACHE);
  const keys = (await caches.keys()).filter(k => k.startsWith(PREFIX)).sort();
  return caches.open(keys.pop() || PREFIX + "fallback");
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const res = await fetch("./index.html", { cache: "no-store" });
    ACTIVE_CACHE = stampOf(res);
    const cache = await caches.open(ACTIVE_CACHE);
    await cache.put("./index.html", res.clone());
    await cache.put("./", res.clone());
    await cache.addAll(ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const keep = ACTIVE_CACHE || keys.filter(k => k.startsWith(PREFIX)).sort().pop();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== keep).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (!event.data || event.data.type !== "CACHE_INDEX") return;
  event.waitUntil((async () => {
    const [cache, res] = await Promise.all([activeCache(), fetch("./index.html", { cache: "no-store" })]);
    if (res && res.ok) await cache.put("./index.html", res.clone());
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* v4.3：/api 的 GET（榜单、健康检查）必须回源，不能被缓存成离线数据 */
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          activeCache().then(cache => cache.put("./index.html", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("./index.html").then(hit => hit || caches.match("./")))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        const copy = res.clone();
        activeCache().then(cache => cache.put(req, copy)).catch(() => {});
        return res;
      });
    })
  );
});
