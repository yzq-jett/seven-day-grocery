/* 七日菜店 · Service Worker（v3.0：Vite 构建版）
   缓存名由版本号 + index.html 的 Last-Modified / ETag 自动生成；
   导航 network-first（强制回源，不读 HTTP 缓存），静态资源 cache-first；
   只缓存 2xx 成功响应，非 2xx 不写缓存、命中旧错误缓存时删除并回源（v4.31.3）；
   新 SW 接管后清理旧缓存，并主动重载仍停在旧页面的窗口。 */
const SW_VERSION = "v4.31.3-sw1";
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
  "./art/scenes/crab.svg",
  "./art/items/banana1.svg",
  "./art/items/flour1.svg",
  "./art/items/apple1.svg",
  "./art/items/strawberry1.svg",
  "./art/items/greens1.svg",
  "./art/items/tomato1.svg",
  "./art/items/potato1.svg",
  "./art/items/watermelon1.svg",
  "./art/items/apple2.svg",
  "./art/items/orange1.svg",
  "./art/items/rice1.svg",
  "./art/items/garlic1.svg",
  "./art/items/peanut1.svg",
  "./art/items/corn1.svg",
  "./art/items/tremella1.svg",
  "./art/items/strawberry2.svg",
  "./art/items/rice2.svg",
  "./art/items/greens2.svg",
  "./art/items/orange2.svg",
  "./art/items/banana2.svg",
  "./art/items/apple3.svg",
  "./art/items/waxApple.svg",
  "./art/items/coldTomato.svg",
  "./art/items/sugarcane.svg",
  "./art/items/sweetpotato.svg",
  "./art/items/soymilk.svg",
  "./art/items/greenbean.svg",
  "./art/items/daylily.svg",
  "./art/items/pickle.svg",
  "./art/items/woodear.svg",
  "./art/items/egg.svg",
  "./art/items/rawmilk.svg",
  "./art/items/farmoil.svg",
  "./art/items/greentomato.svg",
  "./art/items/almond.svg",
  "./art/items/ginger.svg",
  "./art/items/deadcrab.svg",
  "./art/items/honey.svg",
  "./art/items/chocolate.svg",
  "./art/items/yogurt.svg",
  "./art/items/chive.svg",
  "./art/items/cowpea.svg",
  "./art/items/grape1.svg",
  "./art/items/grape2.svg",
  "./art/items/peach.svg",
  "./art/items/cucumber.svg",
  "./art/items/mushroom.svg",
  "./art/items/lotus.svg",
  "./art/items/lychee.svg",
  "./art/items/egg2.svg",
  "./art/items/chicken.svg",
  "./art/items/ricebowl.svg",
  "./art/items/salad.svg",
  "./art/items/peanut2.svg",
  "./art/items/persimmon.svg",
  "./art/items/ginkgo.svg",
  "./art/items/cassava.svg",
  "./art/items/fern.svg",
  "./art/items/sprout.svg"
];
let ACTIVE_CACHE = "";

function stampOf(res) {
  const raw = res.headers.get("etag") || res.headers.get("last-modified") || String(Date.now());
  const ver = SW_VERSION.replace(/[^a-zA-Z0-9]/g, "");
  return PREFIX + ver + "-" + raw.replace(/[^a-zA-Z0-9]/g, "").slice(-48);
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
    const stale = keys.filter(k => k.startsWith(PREFIX) && k !== keep);
    await Promise.all(stale.map(k => caches.delete(k)));
    await self.clients.claim();
    /* 升级清理过旧缓存时，主动重载仍停在旧页面的窗口；
       旧 index.html 指向的 hashed 资源已随新部署删除，不重载就会停在空白页。 */
    if (stale.length) {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      await Promise.all(wins.map(c => {
        try { return c.navigate ? c.navigate(c.url).catch(() => null) : null; }
        catch (_e) { return null; }
      }));
    }
  })());
});

self.addEventListener("message", event => {
  if (!event.data || event.data.type !== "CACHE_INDEX") return;
  event.waitUntil((async () => {
    const [cache, res] = await Promise.all([activeCache(), fetch("./index.html", { cache: "no-store" })]);
    if (res && res.ok) {
      await cache.put("./index.html", res.clone());
      await cache.put("./", res.clone());
    }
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
      fetch(req, { cache: "no-store" })
        .then(res => {
          if (res && res.ok) {
            const copyIndex = res.clone();
            const copyRoot = res.clone();
            activeCache().then(async cache => {
              await cache.put("./index.html", copyIndex);
              await cache.put("./", copyRoot);
            }).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match("./index.html").then(hit => hit || caches.match("./")))
    );
    return;
  }

  /* v4.31.3：只缓存 2xx 成功响应。v4.31.2 及以前会把部署间隙拿到的 404 写进缓存，
     hashed 资源随后一直命中这个 404，页面只剩「跳到主要内容」空白；
     命中非 2xx 旧缓存时先删掉再回源，已中毒的客户端也能自愈。 */
  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit && hit.ok) return hit;
    if (hit) {
      const cache = await activeCache().catch(() => null);
      if (cache) await cache.delete(req).catch(() => {});
    }
    const res = await fetch(req);
    if (res && res.ok) {
      const copy = res.clone();
      activeCache().then(cache => cache.put(req, copy)).catch(() => {});
    }
    return res;
  })());
});
