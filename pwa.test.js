// Guards the offline shell and the wiring between the page and its scripts.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = __dirname;
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');
const sw = read('sw.js');

// local files the page pulls in: scripts, stylesheets, icons, manifest
function pageAssets() {
  const out = new Set();
  const re = /(?:src|href)="([^"#:]+\.(?:js|css|svg|png|webmanifest))"/g;
  let m;
  while ((m = re.exec(html))) out.add(m[1].replace(/^\.\//, ''));
  return [...out];
}
function precacheList() {
  const m = sw.match(/var ASSETS = \[([\s\S]*?)\];/);
  assert.ok(m, 'sw.js must declare an ASSETS array');
  return m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
}

test('every local file the page loads exists', () => {
  const assets = pageAssets();
  assert.ok(assets.length >= 14, 'expected the page to load its scripts: ' + assets.join(','));
  assets.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), 'missing file: ' + f));
});

test('the modules the page imports are cached too, so a cold start works offline', () => {
  const cached = new Set(precacheList());
  const seen = new Set();
  const queue = ['appsync.js'];
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f) || !fs.existsSync(path.join(root, f))) continue;
    seen.add(f);
    assert.ok(cached.has(f), 'imported module not precached: ' + f);
    const re = /from\s+"(\.\/[^"]+)"/g;
    let m;
    while ((m = re.exec(read(f)))) queue.push(m[1].replace(/^\.\//, ''));
  }
  assert.ok(seen.size >= 3, 'expected appsync.js to import its helpers');
});

test('the offline cache covers every local file the page loads', () => {
  const cached = new Set(precacheList().map((f) => f.replace(/^\.\//, '')));
  pageAssets().forEach((f) => assert.ok(cached.has(f), 'not precached: ' + f));
});

test('the offline cache has no duplicates and no outside URLs', () => {
  const list = precacheList();
  assert.strictEqual(new Set(list).size, list.length, 'duplicate entry in ASSETS');
  list.forEach((f) => assert.ok(!/^https?:|^\/\//.test(f), 'cross-origin entry: ' + f));
});

test('the offline cache is versioned, so a new build replaces the old copy', () => {
  assert.match(sw, /var CACHE = 'typing-trainer-v\d+';/);
  assert.match(sw, /caches\.delete/, 'old caches must be cleaned up on activate');
});

test('precaching skips the HTTP cache, so a fresh install never stores the previous build', () => {
  assert.match(sw, /fetch\(new Request\(u, \{ cache: 'reload' \}\)\)/);
});

test('an installed app picks up a new deploy on its next visit', () => {
  // cache-first alone would freeze the app on the build that installed it
  assert.match(sw, /caches\.match\(req, \{ ignoreSearch: true \}\)[\s\S]*var fresh = fetch\(req\)/);
  assert.match(sw, /c\.put\(req, copy\)/);
});

test('the page registers the service worker and links the manifest', () => {
  assert.match(html, /serviceWorker\.register\('sw\.js'\)/);
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icon-192\.png">/);
});

test('the web app manifest is valid and its icons exist', () => {
  const mf = JSON.parse(read('manifest.webmanifest'));
  ['name', 'short_name', 'start_url', 'display', 'theme_color', 'background_color', 'icons'].forEach((k) =>
    assert.ok(mf[k], 'manifest is missing ' + k));
  assert.strictEqual(mf.display, 'standalone');
  assert.strictEqual(mf.lang, 'ar');
  assert.ok(mf.icons.some((i) => i.sizes === '192x192'));
  assert.ok(mf.icons.some((i) => i.sizes === '512x512'));
  mf.icons.forEach((i) => assert.ok(fs.existsSync(path.join(root, i.src)), 'missing icon: ' + i.src));
});

test('canonical and social URLs point at where the app is actually deployed', () => {
  const url = 'https://abdalhadymahmoud9-crypto.github.io/typing-trainer/';
  assert.ok(html.includes('<link rel="canonical" href="' + url + '">'), 'canonical is stale');
  assert.ok(html.includes('content="' + url + '"'), 'og:url is stale');
  assert.ok(!/typing-trainer\.vercel\.app/.test(html), 'old host still referenced');
  assert.ok(read('sitemap.xml').includes(url), 'sitemap is stale');
  assert.ok(read('robots.txt').includes(url), 'robots.txt sitemap line is stale');
});

test('every element id the page scripts reach for exists in the page', () => {
  const ids = new Set();
  const re = /\$\('([A-Za-z0-9_-]+)'\)/g;
  ['app.js', 'lessons.js'].forEach((f) => {
    let m;
    while ((m = re.exec(read(f)))) ids.add(m[1]);
  });
  const missing = [...ids].filter((id) => !new RegExp('id="' + id + '"').test(html));
  assert.deepStrictEqual(missing, [], 'scripts use ids the page does not have: ' + missing.join(','));
});

test('the page scripts parse as valid JavaScript', () => {
  ['app.js', 'lessons.js', 'logic.js', 'sw.js', 'course.js', 'coursestate.js', 'coursegen.js', 'course-ui.js'].forEach((f) => {
    execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' });
  });
});
