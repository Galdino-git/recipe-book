import { readFileSync as read, readdirSync, appendFileSync } from "node:fs";
import { extname } from "node:path";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
const e = process.env,
  base = e.EXPO_PUBLIC_MESA_URL,
  code = Number(e.VERSION_CODE),
  id = "ci-" + code + "-" + e.GITHUB_RUN_ATTEMPT;
const sha = (b) => createHash("sha256").update(b).digest("hex");
async function request(url, params = {}) {
  const r = await fetch(url, { redirect: "error", ...params });
  if (!r.ok)
    throw Error(
      "HTTP " +
        r.status +
        " " +
        new URL(url).pathname +
        " " +
        (params.headers?.operation ?? ""),
    );
  return r;
}
async function latest() {
  const head = await (
    await request(
      "https://api.github.com/repos/" + e.GITHUB_REPOSITORY + "/commits/main",
      { headers: { authorization: "Bearer " + e.GH_TOKEN } },
    )
  ).json();
  if (head.sha !== e.GITHUB_SHA)
    throw Error("A main avançou. A execução mais nova publicará.");
}
if (!e.PUBLISH_KEY || !e.CF_ACCOUNT)
  throw Error("Credenciais de produção incompletas");
await latest();
const workerSha = sha(read("dist-next-check.mjs"));
async function deployWorker() {
  const worker =
    "https://api.cloudflare.com/client/v4/accounts/" +
    e.CF_ACCOUNT +
    "/workers/scripts/a-mesa-familia";
  const auth = { authorization: "Bearer " + e.CF_TOKEN };
  const { result: s } = await (
    await request(worker + "/settings", { headers: auth })
  ).json();
  for (const name of [
    "APK",
    "DB",
    "GMAIL_APP_PASSWORD",
    "PASSWORD_PEPPER",
    "KEY_WRAP",
    "PUBLISH_HASH",
  ])
    if (!s.bindings.some((b) => b.name === name))
      throw Error("Falta vínculo " + name);
  const form = new FormData();
  form.append(
    "metadata",
    JSON.stringify({
      main_module: "worker.mjs",
      compatibility_date: s.compatibility_date,
      compatibility_flags: s.compatibility_flags,
      bindings: [
        ...s.bindings
          .filter((b) => b.name !== "WORKER_SHA")
          .map(({ name }) => ({ name, type: "inherit" })),
        { name: "WORKER_SHA", type: "plain_text", text: workerSha },
      ],
    }),
  );
  form.append(
    "worker.mjs",
    new Blob([read("dist-next-check.mjs")], {
      type: "application/javascript+module",
    }),
    "worker.mjs",
  );
  await request(worker, { method: "PUT", headers: auth, body: form });
}
const post = (operation, body, headers = {}) =>
  request(base + "/_publish", {
    method: "POST",
    headers: {
      authorization: e.PUBLISH_KEY,
      release: id,
      operation,
      ...headers,
    },
    body,
  });
const status = await post("status");
const live = await status.json();
if (!e.CF_TOKEN && status.headers.get("x-worker-sha") !== workerSha)
  throw Error("Worker alterado. Configure CLOUDFLARE_API_TOKEN para publicar.");
if (live?.code >= code)
  throw Error("Versão já publicada. Inicie uma nova execução.");
const apk = read("release.apk"),
  step = 16000000;
const m = {
  id,
  code,
  version: e.VERSION_NAME,
  commit: e.GITHUB_SHA,
  sha: sha(apk),
  size: apk.length,
  parts: Math.ceil(apk.length / step),
  rows: 0,
};
for (let part = 0; part < m.parts; part++) {
  const b = apk.subarray(part * step, (part + 1) * step),
    checksum = sha(b);
  await post("apk", b, { part, checksum });
  for (let n = 0; ; n++) {
    if ((await (await post("check", null, { part })).text()) === checksum)
      break;
    if (n >= 16) throw Error("Falha na conferência do APK");
    await sleep(5000);
  }
}
console.log("APK conferido");
for (const file of readdirSync("dist-next", {
  recursive: true,
  withFileTypes: true,
})) {
  if (!file.isFile() || file.name === "metadata.json") continue;
  const f = file.parentPath + "/" + file.name;
  const path = file.name === "index.html" ? "/" : f.slice("dist-next".length);
  const mime =
    {
      ".html": "text/html;charset=utf-8",
      ".js": "application/javascript;charset=utf-8",
      ".jpg": "image/jpeg",
      ".ttf": "font/ttf",
      ".webmanifest": "application/manifest+json",
      ".png": "image/png",
      ".md": "text/plain",
      ".css": "text/css",
      ".svg": "image/svg+xml",
      ".wasm": "application/wasm",
    }[extname(f)] || "application/octet-stream";
  const data = gzipSync(read(f)).toString("base64");
  for (let i = 0; i < data.length; i += 600000) {
    await post(
      "web",
      JSON.stringify({
        path,
        n: i / 600000,
        body: data.slice(i, i + 600000),
        mime,
      }),
    );
    m.rows++;
  }
}
console.log("Site preparado");
await latest();
if (e.CF_TOKEN) {
  await deployWorker();
  await sleep(8000);
} else console.log("Worker já atualizado e conferido");
await post("activate", JSON.stringify(m));
const path = "/Chez-Nous-" + m.version + ".apk";
for (const url of ["/instalar", "/cadastro", "/convite"])
  if (!(await (await request(base + url)).text()).includes(path))
    throw Error(url);
if (
  (await (await request(base + "/inicio")).text()) !==
  read("dist-next/index.html", "utf8")
)
  throw Error("Site divergente");
if (
  sha(Buffer.from(await (await request(base + path)).arrayBuffer())) !== m.sha
)
  throw Error("Download divergente");
appendFileSync(
  e.GITHUB_STEP_SUMMARY,
  "[Instalar Chez Nous " +
    m.version +
    "](" +
    base +
    "/instalar) · SHA-256 " +
    m.sha +
    "\n",
);
console.log("Publicado e verificado", m.version, m.sha);
