const { DatabaseSync } = require("node:sqlite");
const { randomBytes, createHash, randomUUID } = require("node:crypto");
const fs = require("node:fs"),
  path = require("node:path");
const secret = () => randomBytes(18).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const check = (ok, message = "Dados inválidos.", status = 400) => {
  if (!ok) throw Object.assign(new Error(message), { status });
};
function family(dir, { cloud = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "convite.txt");
  if (!fs.existsSync(file)) fs.writeFileSync(file, secret(), { flag: "wx" });
  const invite = fs.readFileSync(file, "utf8").trim();
  const db = new DatabaseSync(path.join(dir, "familia.sqlite"));
  db.exec(
    "CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY,name TEXT,credential TEXT UNIQUE,book TEXT,revision INTEGER DEFAULT 0); CREATE TABLE IF NOT EXISTS shares(id TEXT PRIMARY KEY,owner TEXT,localId TEXT,origin TEXT,content TEXT,updated INTEGER, UNIQUE(owner,localId));",
  );
  const get = (sql, ...v) => db.prepare(sql).get(...v);
  const run = (sql, ...v) => db.prepare(sql).run(...v);
  const books = require("./protecao.cjs")(db, dir, cloud);
  const ai = require("./api-chef.cjs")(db);
  function processRequest(a, x, key) {
    if (a === "join") {
      check(
        invite && invite === x.invite,
        "Confira o convite da família.",
        403,
      );
      const token = secret(),
        name = x.name?.trim();
      check(name && name.length <= 60, "Informe seu nome, com até 60 letras.");
      run(
        "INSERT INTO members(id,name,credential) VALUES(?,?,?)",
        randomUUID(),
        name,
        digest(token),
      );
      return { token, name };
    }
    const me =
      key &&
      get(
        "SELECT id,name,revision FROM members WHERE credential=?",
        digest(key),
      );
    check(me, "Entre com sua chave pessoal.", 401);
    if (a === "chef") return require("./chef.cjs")(x);
    if (a === "quota") return ai.quota(me.id);
    if (a === "openai") return ai.ask(me.id, x);
    if (a === "history") return books.history(me.id);
    const mine = [me.id, x.localId];
    if (a === "me") return { name: me.name, revision: me.revision };
    if (a === "pull") return books.pull(me.id, x.revision);
    if (a === "push") return books.push(me.id, x.revision, x.book);
    if (a === "list")
      return db
        .prepare(
          "SELECT s.id,s.localId,s.owner,s.origin,s.updated,m.name,json_extract(s.content,'$.title') AS title FROM shares s JOIN members m ON m.id=s.owner WHERE s.content IS NOT NULL ORDER BY s.updated DESC",
        )
        .all()
        .map((r) => ({
          id: r.id,
          title: r.title,
          name: r.name,
          origin: JSON.parse(r.origin),
          updated: r.updated,
          ...(r.owner === me.id ? { localId: r.localId } : {}),
        }));
    if (a === "read") {
      const row = get(
        "SELECT origin,content FROM shares WHERE id=? AND content IS NOT NULL",
        x.id,
      );
      check(row, "Receita retirada do catálogo.", 404);
      return { ...JSON.parse(row.content), origin: JSON.parse(row.origin) };
    }
    if (a === "remove") {
      check(
        run(
          "UPDATE shares SET content=NULL WHERE owner=? AND id=?",
          me.id,
          x.id,
        ).changes,
        "Somente quem compartilhou pode retirar.",
        403,
      );
      return { ok: true };
    }
    check(
      a === "publish" && typeof x.localId === "string" && x.localId.length > 0,
    );
    const r = x.recipe,
      old = get(
        "SELECT id,origin FROM shares WHERE owner=? AND localId=?",
        ...mine,
      );
    const content = {};
    for (const k of [
      "title",
      "section",
      "tags",
      "time",
      "servings",
      "ingredients",
      "steps",
    ]) {
      check(typeof r[k] === "string" && r[k].length < 50000);
      content[k] = r[k];
    }
    check(
      content.title.trim() && content.title.length <= 250,
      "Confira o título da receita.",
    );
    if (r.photo) {
      check(
        /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(r.photo),
      );
      content.photo = r.photo;
    }
    if (Number.isInteger(r.cover) && r.cover >= 0 && r.cover < 6)
      content.cover = r.cover;
    const id = old?.id || randomUUID();
    let origin;
    if (old) origin = JSON.parse(old.origin);
    else {
      const parent =
        x.parent && get("SELECT origin FROM shares WHERE id=?", x.parent);
      check(
        !x.parent || parent,
        "A origem pertence a outro catálogo. Mantenha a cópia local.",
      );
      const prev = parent ? JSON.parse(parent.origin) : null;
      const author = prev?.author || r.author?.trim();
      check(author && author.length <= 150, "Informe quem criou a receita.");
      origin = {
        author,
        root: prev?.root || id,
        title: prev?.title || content.title,
        chain: [...(prev?.chain || []), { id, name: me.name }],
      };
    }
    content.author = origin.author;
    run(
      "INSERT INTO shares VALUES(?,?,?,?,?,?) ON CONFLICT(owner,localId) DO UPDATE SET content=excluded.content,updated=excluded.updated",
      id,
      ...mine,
      JSON.stringify(origin),
      JSON.stringify(content),
      Date.now(),
    );
    return { id, origin };
  }
  return async (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    try {
      check(
        req.method === "POST" &&
          req.headers["content-type"] === "application/json" &&
          (!req.headers.origin ||
            req.headers.origin === "http://" + req.headers.host ||
            req.headers.origin === "https://" + req.headers.host),
        "Origem inválida.",
        403,
      );
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        check(
          size <= (req.url === "/api/push" ? 32000000 : 6000000),
          "Arquivo grande demais. Reduza as fotos.",
          413,
        );
        chunks.push(part);
      }
      const action = req.url.slice(5);
      const body = Buffer.concat(chunks);
      const key = req.headers.authorization?.replace(/^Bearer /, "");
      let result;
      if (cloud) {
        const local = action === "chef";
        check(
          local ||
            [
              "join",
              "quota",
              "openai",
              "manuscript",
              "kitchen",
              "me",
              "history",
              "list",
              "read",
              "publish",
              "remove",
              "push",
              "pull",
            ].includes(action),
          "Ação desconhecida.",
          404,
        );
        const response = await fetch(
          "https://a-mesa-familia.discord-scheduler.workers.dev/api/" +
            (local ? "me" : action),
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              ...(key ? { Authorization: "Bearer " + key } : {}),
            },
            body: local ? "{}" : body,
            redirect: "error",
            signal: AbortSignal.timeout(
              action === "manuscript"
                ? 85000
                : action === "openai"
                  ? 46000
                  : 30000,
            ),
          },
        );
        result = await response.json();
        check(
          response.ok,
          result.error || "Serviço indisponível.",
          response.status,
        );
        if (local) result = await require("./chef.cjs")(JSON.parse(body));
      } else result = await processRequest(action, JSON.parse(body), key);
      res.end(JSON.stringify(result));
    } catch (e) {
      res.statusCode = e.status || 400;
      res.end(
        JSON.stringify({
          error: e.status ? e.message : "Não foi possível processar os dados.",
        }),
      );
    }
  };
}
module.exports = family;
