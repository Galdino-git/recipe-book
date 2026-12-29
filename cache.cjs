const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const dir = process.argv[2] || "dist";
const icons = [180, 192, 512].map((n) => ({
  src: "/chez-" + n + ".png",
  sizes: n + "x" + n,
  type: "image/png",
}));
for (const { src } of icons) fs.copyFileSync("assets" + src, dir + src);
const index = path.join(dir, "index.html");
if (!fs.readFileSync(index, "utf8").includes("manifest.webmanifest")) {
  fs.writeFileSync(
    index,
    fs
      .readFileSync(index, "utf8")
      .replace('lang="en"', 'lang="pt-BR"')
      .replace(
        "</head>",
        '<link rel="apple-touch-icon" sizes="180x180" href="/chez-180.png"><link rel="icon" href="/chez-192.png"><meta name="apple-mobile-web-app-title" content="Chez Nous"><link rel="manifest" href="/manifest.webmanifest"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="theme-color" content="#fffaf2"></head>',
      ),
  );
}
fs.writeFileSync(
  path.join(dir, "manifest.webmanifest"),
  JSON.stringify({
    name: "Chez Nous",
    icons,
    short_name: "Chez Nous",
    start_url: "/",
    display: "standalone",
    theme_color: "#fffaf2",
    background_color: "#fffaf2",
  }),
);
const urls = [
  "/",
  "/manifest.webmanifest",
  ...icons.map((i) => i.src),
  ...fs
    .readdirSync(dir, { recursive: true })
    .filter(
      (f) =>
        fs.statSync(path.join(dir, f)).isFile() &&
        /^(assets|_expo|ocr)[\\/]/.test(f),
    )
    .map((f) => "/" + f.split(path.sep).join("/")),
];
const hash = crypto.createHash("sha256");
for (const f of urls)
  hash.update(fs.readFileSync(path.join(dir, f === "/" ? "index.html" : f)));
fs.writeFileSync(
  path.join(dir, "sw.js"),
  `
const name='amesa-'+ '${hash.digest("hex").slice(0, 14)}',files=${JSON.stringify(urls)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('amesa-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname))e.respondWith(caches.open(name).then(async c=>(await c.match(u.pathname))||fetch(e.request)))})
`,
);
