const { DatabaseSync } = require("node:sqlite");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mesa-prova-"));
const database = path.join(dir, "familia.sqlite");
process.env.MESA_BACKUP_DIR = path.join(dir, "snapshots");
process.env.MESA_DATA = dir;
async function test() {
  const db = new DatabaseSync(database);
  const old = {
    large: false,
    name: "Ana",
    recipes: [{ title: "Bolo", id: "A", pages: ["imagem"] }],
  };
  db.exec(
    "CREATE TABLE members(id TEXT PRIMARY KEY,revision INTEGER,book TEXT); CREATE TABLE shares(id TEXT);",
  );
  db.prepare("INSERT INTO members VALUES('a',1,?)").run(JSON.stringify(old));
  const v = require("./protecao.cjs")(db, dir);
  const next = { ...old, name: "Bia" };
  v.push("a", 1, next);
  assert.deepEqual(v.pull("a", 1).book, old);
  assert.equal(v.push("a", 1, next).revision, 2);
  assert.throws(() => v.push("a", 1, old), { status: 409 });
  assert.throws(() => v.push("a", 2, {}), { status: 400 });
  assert.equal(v.history("a").versions.length, 2);
  assert.equal(v.history("a").warning, false);
  const cli = (...args) =>
    execFileSync(process.execPath, ["protecao.cjs", ...args], {
      encoding: "utf8",
    }).trim();
  const dest = path.join(dir, "recuperado");
  cli("recuperar", cli("salvar"), dest);
  const restored = new DatabaseSync(path.join(dest, "familia.sqlite"), {
    readOnly: true,
  });
  assert.deepEqual(
    JSON.parse(restored.prepare("SELECT book FROM members").get().book),
    next,
  );
  assert.equal(restored.prepare("SELECT count(*) n FROM versions").get().n, 2);
  restored.close();
  console.log(
    "OK • migração, versões, concorrência, backup e recuperação em outro banco",
  );
  let n = 0;
  const fake = async (url, init) => {
    n++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    const req = JSON.parse(init.body);
    assert.equal(req.store, false);
    assert.equal(req.max_output_tokens, 300);
    assert(!init.body.includes("privado"));
    return {
      ok: true,
      json: async () => ({
        status: "completed",
        output: [
          { type: "message", content: [{ type: "output_text", text: "Bolo" }] },
        ],
      }),
    };
  };
  const prompt = {
    request: "O que fazer?",
    options: [{ title: "Bolo", note: "privado" }],
  };
  const attach = require("./api-chef.cjs");
  const off = attach(db, {}, fake);
  await assert.rejects(off.ask("a", prompt), { status: 403 });
  const paid = attach(
    db,
    {
      MESA_OPENAI_KEY: "teste",
      MESA_ENABLE_OPENAI: "1",
      MESA_AI_TOTAL: 2,
      MESA_AI_PERSONAL: 1,
    },
    fake,
  );
  const results = await Promise.allSettled([
    paid.ask("a", prompt),
    paid.ask("a", prompt),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(results[1].reason.status, 429);
  assert.equal((await paid.ask("b", prompt)).text, "Bolo");
  await assert.rejects(paid.ask("c", prompt), { status: 429 });
  assert.equal(n, 2);
  console.log(
    "OK • API simulada, cotas por pessoa e família, sem tráfego pago",
  );
  const { rotatingStore } = await import("./rotating.js");
  const files = [null, null, JSON.stringify(old)].map((text) => ({
    get exists() {
      return !!this.value;
    },
    value: text,
    text() {
      return this.value;
    },
    write(s) {
      this.value = s;
    },
  }));
  const device = rotatingStore(files);
  assert.deepEqual(await device.load(), old);
  await device.save(next);
  files[1].write('{"version":');
  assert.deepEqual(await rotatingStore(files).load(), next);
  assert.deepEqual(await device.previous(), old);
  console.log(
    "OK • migração do arquivo nativo e recuperação após gravação interrompida",
  );
  db.close();
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
