const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  http = require("node:http");
const privateHost = process.env.MESA_HTTPS_HOST;
if (privateHost && !/^[a-z0-9.-]+\.ts\.net$/.test(privateHost))
  throw Error("Informe o nome HTTPS da rede Tailscale.");
const ip = privateHost
  ? "127.0.0.1"
  : Object.values(os.networkInterfaces())
      .flat()
      .find((i) => i.family === "IPv4" && i.address.startsWith("192.168."))
      ?.address;
if (!ip) throw Error("Conecte-se à rede doméstica 192.168.x.x.");
const port = Number(process.env.MESA_PORT || 8787);
const hosted = !process.env.MESA_DATA && process.env.MESA_LOCAL_ONLY !== "1";
const url = hosted ? "https://a-mesa-familia.discord-scheduler.workers.dev/" : privateHost
    ? "https://" + privateHost + "/"
    : "http://" + ip + ":" + port + "/",
  root = path.resolve(__dirname, process.env.MESA_DIST || "dist");
const api = require("./familia.cjs")(
  process.env.MESA_DATA || path.join(__dirname, ".familia"),
  { cloud: !process.env.MESA_DATA && process.env.MESA_LOCAL_ONLY !== "1" },
);
const files = new Map(
  fs
    .readdirSync(root, { recursive: true })
    .filter((f) => fs.statSync(path.join(root, f)).isFile())
    .map((f) => ["/" + f.split(path.sep).join("/"), path.join(root, f)]),
);
const mime = {
  ".webmanifest": "application/manifest+json",
  ".apk": "application/vnd.android.package-archive",
  ".html": "text/html;charset=utf-8",
  ".js": "application/javascript",
  ".ttf": "font/ttf",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".gz": "application/octet-stream",
};
const apk = path.join(__dirname, "Chez-Nous-2.8.0.apk");
if (port === 8787 && fs.existsSync(apk)) files.set("/Chez-Nous-2.8.0.apk", apk);
http
  .createServer((req, res) => {
    const file = files.get(req.url === "/" ? "/index.html" : req.url);
    if (
      req.headers.host !== (privateHost || ip + ":" + port) ||
      !req.socket.remoteAddress.startsWith(ip.slice(0, ip.lastIndexOf(".") + 1))
    ) {
      res.writeHead(404);
      return res.end();
    }
    if (hosted) {
      if(req.method==="GET" || req.method==="HEAD") res.writeHead(302, {Location:url+(req.url.endsWith(".apk")?"instalar":"inicio")});
      else res.writeHead(410);
      return res.end();
    }
    if (req.url.startsWith("/api/")) return api(req, res);
    if (!file || !["GET", "HEAD"].includes(req.method)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      ...(file === apk
        ? {
            "Content-Disposition": 'attachment; filename="Chez-Nous-2.8.0.apk"',
            "Content-Length": fs.statSync(file).size,
          }
        : {}),
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, ip, async () => {
    console.log("Chez Nous • " + url);
    if (port !== 8787) return;
    if (fs.existsSync(apk))
      await require("qrcode").toFile(
        path.join(__dirname, "Instalar-Android.png"),
        url + "Chez-Nous-2.8.0.apk",
        { width: 340, margin: 3 },
      );
    await require("qrcode").toFile(path.join(__dirname, "celular.png"), url, {
      width: 320,
      margin: 3,
    });
    console.log(
      "Abra celular.png e escaneie com a câmera do celular. Feche esta janela para encerrar.",
    );
  });
