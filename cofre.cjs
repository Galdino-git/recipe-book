const crypto = require("node:crypto"),
  fs = require("node:fs"),
  path = require("node:path");
const { gzipSync, gunzipSync } = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const dir = path.join(__dirname, ".familia");
const key = (name) =>
  fs.readFileSync(path.join(dir, name + ".txt"), "utf8").trim();
const hash = (b) => crypto.createHash("sha256").update(b).digest("hex");
async function vault(data) {
  const r = await fetch(
    "https://a-mesa-familia.discord-scheduler.workers.dev/api/vault",
    {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: "Bearer " + key("cofre"),
        "content-type": "application/json",
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(60000),
    },
  );
  if (!r.ok) throw Error("Falha no cofre remoto HTTP " + r.status);
  return r.json();
}
async function retrieve(id) {
  const { body } = await vault({ id });
  if (hash(body) !== id) throw Error("Identificador da cópia incorreto");
  const raw = Buffer.from(body, "base64");
  const d = crypto.createDecipheriv(
    "aes-256-gcm",
    Buffer.from(key("restauracao"), "base64url"),
    raw.subarray(0, 12),
  );
  d.setAuthTag(raw.subarray(12, 28));
  return gunzipSync(Buffer.concat([d.update(raw.subarray(28)), d.final()]));
}
async function upload(file) {
  const local = fs.readFileSync(file);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv(
    "aes-256-gcm",
    Buffer.from(key("restauracao"), "base64url"),
    iv,
  );
  const encrypted = Buffer.concat([c.update(gzipSync(local)), c.final()]);
  const body = Buffer.concat([iv, c.getAuthTag(), encrypted]).toString(
    "base64",
  );
  const id = hash(body);
  if (body.length > 31999000)
    throw Error("Cópia acima do limite. Mantenha a cópia local.");
  await vault({ id, body });
  const remote = await retrieve(id);
  if (!remote.equals(local)) throw Error("Divergência na verificação da cópia");
  return id;
}
let inProgress = false;
async function daily(file) {
  if (inProgress) return;
  inProgress = true;
  try {
    const receipt = path.join(dir, "ultimo-envio.json");
    const digest = hash(fs.readFileSync(file));
    if (
      fs.existsSync(receipt) &&
      JSON.parse(fs.readFileSync(receipt, "utf8")).digest === digest
    )
      return;
    const id = await upload(file);
    fs.writeFileSync(
      receipt,
      JSON.stringify({ id, digest, verified: new Date().toISOString() }),
    );
    console.log("Cópia externa verificada.");
  } finally {
    inProgress = false;
  }
}
module.exports = { daily };
if (require.main === module)
  (async () => {
    const [, , action, id, dest] = process.argv;
    if (action === "listar") return console.table(await vault({ list: true }));
    if (action === "recuperar" && id && dest) {
      const data = await retrieve(id);
      fs.writeFileSync(dest, data, { flag: "wx" });
      const db = new DatabaseSync(dest, { readOnly: true });
      try {
        if (db.prepare("pragma integrity_check").get().integrity_check !== "ok")
          throw Error("Falha na verificação SQLite");
      } finally {
        db.close();
      }
      console.log("Restauração verificada.");
      return;
    }
    if (action === "enviar" && id) return daily(id);
    throw Error(
      "Use listar, enviar arquivo.sqlite ou recuperar id novo-arquivo.sqlite",
    );
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
