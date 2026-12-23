// Service Worker for Ultimate Beradeiros Fighters (UBF 98) PWA
const CORE_CACHE = 'ubf98-core-v80';
const AUDIO_CACHE = 'ubf98-audio-v3';

const CHAR_IDS = [
  'anaobombado',
  'bruxo',
  'demonio',
  'dummy',
  'jobson',
  'kadu',
  'kazan',
  'longneck',
  'motohacker',
  'ratmaster',
  'stinky',
  'superautista',
  'trespernas',
];

const STAGE_IDS = [
  'dojo',
  'garage',
  'gym',
  'market',
  'sewer',
  'soybean',
  'training',
  'tratores',
];

const UI_ASSETS = [
  './assets/ui/wall_bg.jpg',
  './assets/ui/logo.png',
  './assets/ui/card_arcade.png',
  './assets/ui/card_versus.png',
  './assets/ui/card_online.png',
  './assets/ui/card_training.png',
  './assets/ui/btn_lutar.png',
  './assets/ui/btn_menu.png',
  './assets/ui/btn_mode_cpu.png',
  './assets/ui/btn_mode_pvp.png',
  './assets/ui/btn_mode_3v3.png',
  './assets/ui/btn_brutal_on.png',
  './assets/ui/btn_mode_arcade.png',
  './assets/ui/btn_mode_treino.png',
  './assets/ui/btn_mode_online.png',
  './assets/ui/btn_golpes.png',
  './assets/ui/btn_musica_on.png',
  './assets/ui/btn_som_on.png',
  './assets/ui/btn_touch_off.png',
  './assets/ui/btn_controles.png',
  './assets/ui/btn_diff_facil.png',
  './assets/ui/btn_diff_normal.png',
  './assets/ui/btn_diff_snk.png',
  './assets/ui/btn_stage_auto.png',
  './assets/ui/btn_stage_random.png',
  './assets/ui/btn_stage_0.png',
  './assets/ui/btn_stage_1.png',
  './assets/ui/btn_stage_2.png',
  './assets/ui/btn_stage_3.png',
  './assets/ui/btn_stage_4.png',
  './assets/ui/btn_stage_5.png',
  './assets/ui/btn_stage_6.png',
  './assets/ui/btn_sel_p1.png',
  './assets/ui/btn_sel_cpu.png',
  './assets/ui/btn_mapas.png',
  './assets/ui/btn_class_all.png',
  './assets/ui/btn_class_light.png',
  './assets/ui/btn_class_medium.png',
  './assets/ui/btn_class_heavy.png',
];

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './src/main.js',
  './src/engine.js',
  './src/palette.js',
  './src/tutorial.js',
  './src/progression.js',
  './src/fighter.js',
  './src/roster.js',
  './src/stage.js',
  './src/ai.js',
  './src/audio.js',
  './src/bgm.js',
  './src/net.js',
  './src/touch.js',
  './src/pwa.js',
];

const GAME_ASSETS = [
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  ...UI_ASSETS,
  './assets/fx/hit_fx.json',
  './assets/fx/hit_fx.png',
  './assets/fx/gore_fx.json',
  './assets/fx/gore_fx.png',
  './assets/fx/clash_fx.json',
  './assets/fx/clash_fx.png',
  './assets/fx/sub_fx.json',
  './assets/fx/sub_fx.png',
  './assets/fx/rps_fx.json',
  './assets/fx/rps_fx.png',
  './assets/supreme/sky_bg.jpg',
  './assets/supreme/jobson_supreme.json',
  './assets/supreme/jobson_supreme.png',
  './assets/supreme/ratmaster_supreme.json',
  './assets/supreme/ratmaster_supreme.png',
  './assets/supreme/longneck_supreme.json',
  './assets/supreme/longneck_supreme.png',
  './assets/supreme/superautista_supreme.json',
  './assets/supreme/superautista_supreme.png',
  './assets/supreme/kadu_supreme.json',
  './assets/supreme/kadu_supreme.png',
  './assets/supreme/kazan_supreme.json',
  './assets/supreme/kazan_supreme.png',
  './assets/supreme/stinky_supreme.json',
  './assets/supreme/stinky_supreme.png',
  './assets/supreme/trespernas_supreme.json',
  './assets/supreme/trespernas_supreme.png',
  './assets/supreme/motohacker_supreme.json',
  './assets/supreme/motohacker_supreme.png',
  './assets/supreme/anaobombado_supreme.json',
  './assets/supreme/anaobombado_supreme.png',
  './assets/supreme/bruxo_supreme.json',
  './assets/supreme/bruxo_supreme.png',
  './assets/supreme/illuminati_book.jpg',
  './assets/supreme/meteor_crater.jpg',
  './assets/supreme/chess_destroyed.jpg',
  ...Array.from({ length: 12 }, (_, i) => `./assets/supreme/chess_seq_${String(i).padStart(2, '0')}.jpg`),
  './assets/sfx/super_ko.mp3',
  './assets/story/arcade_tower.jpg',
  './assets/story/comic_01.jpg',
  './assets/story/comic_02.jpg',
  './assets/story/comic_03.jpg',
  './assets/story/comic_04.jpg',
  './assets/story/comic_05.jpg',
  './assets/story/comic_06.jpg',
  './assets/story/comic_07.jpg',
  './assets/story/comic_08.jpg',
  ...CHAR_IDS.map((id) => `./assets/portraits/${id}.png`),
  ...CHAR_IDS.flatMap((id) => [`./assets/sprites/${id}.json`, `./assets/sprites/${id}.png`]),
  ...STAGE_IDS.map((id) => `./assets/stages/${id}.jpg`),
];

async function buildRangeResponse(cached, rangeHeader, pathname = '') {
  const buf = await cached.arrayBuffer();
  const total = buf.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader || '');
  if (!match) return cached;

  let start = match[1] ? parseInt(match[1], 10) : 0;
  let end = match[2] ? parseInt(match[2], 10) : total - 1;
  if (!match[1] && match[2]) {
    start = Math.max(0, total - parseInt(match[2], 10));
    end = total - 1;
  }

  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end >= total || start > end) {
    return new Response(null, {
      status: 416,
      statusText: 'Range Not Satisfiable',
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }

  const sliced = buf.slice(start, end + 1);
  const headers = new Headers(cached.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(sliced.byteLength));
  if (!headers.has('Content-Type')) {
    const lower = pathname.toLowerCase();
    const ct = lower.endsWith('.m4a') ? 'audio/mp4'
      : lower.endsWith('.ogg') ? 'audio/ogg'
      : lower.endsWith('.wav') ? 'audio/wav'
      : 'audio/mpeg';
    headers.set('Content-Type', ct);
  }

  return new Response(sliced, {
    status: 206,
    statusText: 'Partial Content',
    headers,
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    await cache.addAll(SHELL_ASSETS.map((url) => new Request(url, { cache: 'reload' })));
    await Promise.allSettled(GAME_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k !== CORE_CACHE && k !== AUDIO_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Ignore cross-origin (PeerJS CDN, WebRTC/STUN, etc.)
  if (url.origin !== self.location.origin) return;

  // Never cache standalone offline bundle or sw.js update checks
  if (url.pathname.includes('/dist/') || url.pathname.endsWith('/sw.js')) return;

  const isAudioPath = (url.pathname.includes('/assets/music/') || url.pathname.includes('/assets/sfx/')) && !url.pathname.endsWith('.json');

  // Support HEAD probes for custom music/SFX tracks when offline
  if (req.method === 'HEAD' && isAudioPath) {
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch (_) {
        const cached = await caches.match(url.pathname, { ignoreSearch: true });
        if (cached) {
          return new Response(null, { status: 200, headers: cached.headers });
        }
        return new Response(null, { status: 404 });
      }
    })());
    return;
  }

  if (req.method !== 'GET') return;

  // Navigation requests: Network-First with offline shell fallback
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const netRes = await fetch(req);
        if (netRes && netRes.ok) {
          const cache = await caches.open(CORE_CACHE);
          await cache.put('./index.html', netRes.clone());
          return netRes;
        }
      } catch (_) {
        // Offline fallback below
      }
      return (await caches.match('./index.html')) || (await caches.match('./'));
    })());
    return;
  }

  // Audio files: Cache on demand by exact URL (so ?v= bumps refresh cleanly), handle Range requests without caching 206 partials
  if (isAudioPath) {
    event.respondWith((async () => {
      const audioCache = await caches.open(AUDIO_CACHE);
      const exact = await audioCache.match(req);
      if (exact && exact.status === 200) {
        if (req.headers.has('range')) {
          return buildRangeResponse(exact, req.headers.get('range'), url.pathname);
        }
        return exact;
      }

      try {
        const netRes = await fetch(req);
        if (req.headers.has('range') || netRes.status === 206) {
          const fullUrl = req.url;
          event.waitUntil(
            fetch(fullUrl)
              .then(async (fullRes) => {
                if (fullRes && fullRes.status === 200) {
                  await audioCache.put(new Request(fullUrl), fullRes.clone());
                  await audioCache.put(url.pathname, fullRes);
                }
              })
              .catch(() => {})
          );
        } else if (netRes && netRes.status === 200) {
          await audioCache.put(new Request(req.url), netRes.clone());
          await audioCache.put(url.pathname, netRes.clone());
        }
        return netRes;
      } catch (_) {
        const fallback = await audioCache.match(url.pathname, { ignoreSearch: true });
        if (fallback && fallback.status === 200) {
          if (req.headers.has('range')) {
            return buildRangeResponse(fallback, req.headers.get('range'), url.pathname);
          }
          return fallback;
        }
        throw new Error('Offline and audio not cached: ' + url.pathname);
      }
    })());
    return;
  }

  // Code and manifest files: Network-First, store under canonical pathname
  const isCodeOrManifest = url.pathname.endsWith('.js')
    || url.pathname.endsWith('.css')
    || url.pathname.endsWith('.webmanifest');

  if (isCodeOrManifest) {
    event.respondWith((async () => {
      try {
        const netRes = await fetch(req);
        if (netRes && netRes.status === 200) {
          const cache = await caches.open(CORE_CACHE);
          await cache.put(url.pathname, netRes.clone());
        }
        return netRes;
      } catch (_) {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        throw new Error('Offline and not cached: ' + url.pathname);
      }
    })());
    return;
  }

  // Static game assets (images, sprite atlases, JSON): exact URL first so ?v= updates bypass stale cache
  if (url.pathname.includes('/assets/')) {
    event.respondWith((async () => {
      const exact = await caches.match(req);
      if (exact) return exact;
      try {
        const netRes = await fetch(req);
        if (netRes && netRes.status === 200) {
          const cache = await caches.open(CORE_CACHE);
          await cache.put(req, netRes.clone());
          await cache.put(url.pathname, netRes.clone());
        }
        return netRes;
      } catch (_) {
        const fallback = await caches.match(req, { ignoreSearch: true });
        if (fallback) return fallback;
        throw new Error('Offline and asset not cached: ' + url.pathname);
      }
    })());
  }
});
