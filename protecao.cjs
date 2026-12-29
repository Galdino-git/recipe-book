const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs"),
  path = require("node:path");
const { gzipSync, gunzipSync } = require("node:zlib");
function verify(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Banco inconsistente");
    for (const table of ["members", "shares"])
      db.prepare("SELECT count(*) FROM " + table).get();
  } finally {
    db.close();
  }
}
function snapshot(db, dir, force = false) {
  const folder = path.resolve(
    process.env.MESA_BACKUP_DIR || path.join(dir, "copias"),
  );
  fs.mkdirSync(folder, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "-");
  const target = path.join(
    folder,
    "mesa-" + (force ? stamp : stamp.slice(0, 10)) + ".sqlite",
  );
  if (!force && fs.existsSync(target)) return target;
  const tmp = target + "." + process.pid + ".tmp";
  db.prepare("VACUUM INTO ?").run(tmp);
  verify(tmp);
  fs.renameSync(tmp, target);
  return target;
}
function protect(db, dir, external = false) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS versions(owner TEXT,revision INTEGER,created TEXT,body BLOB,PRIMARY KEY(owner,revision));",
  );
  const live = db.prepare("SELECT book,revision FROM members WHERE id=?");
  const put = db.prepare("INSERT INTO versions VALUES(?,?,?,?)");
  for (const row of db
    .prepare(
      "SELECT id,revision,book FROM members WHERE book IS NOT NULL AND NOT EXISTS (SELECT 1 FROM versions WHERE owner=members.id AND revision=members.revision)",
    )
    .all()) {
    put.run(row.id, row.revision, null, gzipSync(row.book));
  }
  let warning = false;
  function daily() {
    try {
      const file = snapshot(db, dir);
      if (external)
        require("./cofre.cjs")
          .daily(file)
          .catch((e) => {
            warning = true;
            console.error(
              "Cópia externa pendente. Nova tentativa em uma hora.",
              e.message,
            );
          });
      warning = false;
    } catch (e) {
      warning = true;
      console.error("Falha na cópia diária do servidor:", e.message);
    }
  }
  daily();
  setInterval(daily, 3600000).unref();
  return {
    history(id) {
      return {
        warning,
        versions: db
          .prepare(
            "SELECT revision,created FROM versions WHERE owner=? ORDER BY revision DESC LIMIT 50",
          )
          .all(id),
      };
    },
    pull(id, n) {
      if (n == null) {
        const row = live.get(id);
        return { revision: row.revision, book: JSON.parse(row.book) };
      }
      const row = db
        .prepare("SELECT body FROM versions WHERE owner=? AND revision=?")
        .get(id, n);
      if (!row)
        throw Object.assign(Error("Versão indisponível."), { status: 404 });
      return { revision: n, book: JSON.parse(gunzipSync(row.body)) };
    },
    push(id, previous, book) {
      const text = JSON.stringify(book);
      db.exec("BEGIN IMMEDIATE");
      try {
        const row = live.get(id);
        if (row.book === text) {
          db.exec("COMMIT");
          return { revision: row.revision };
        }
        if (row.revision !== previous)
          throw Object.assign(
            Error(
              "Há outra versão no servidor. Confira o histórico antes de enviar.",
            ),
            { status: 409 },
          );
        if (
          !book ||
          typeof book.name !== "string" ||
          typeof book.large !== "boolean" ||
          !Array.isArray(book.recipes) ||
          !book.recipes.every(
            (r) =>
              typeof r?.id === "string" &&
              typeof r.title === "string" &&
              Array.isArray(r.pages),
          )
        )
          throw Object.assign(Error("Livro inválido."), { status: 400 });
        const revision = previous + 1;
        put.run(
          id,
          revision,
          new Date().toISOString(),
          gzipSync(text, { level: 1 }),
        );
        db.prepare("UPDATE members SET book=?, revision=? WHERE id=?").run(
          text,
          revision,
          id,
        );
        db.exec("COMMIT");
        return { revision };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
module.exports = protect;
if (require.main === module) {
  const dir = path.resolve(
    process.env.MESA_DATA || path.join(__dirname, ".familia"),
  );
  const [action, source, dest] = process.argv.slice(2);
  if (action === "salvar") {
    const db = new DatabaseSync(path.join(dir, "familia.sqlite"), {
      readOnly: true,
    });
    try {
      console.log(snapshot(db, dir, true));
    } finally {
      db.close();
    }
  } else if (action === "recuperar" && source && dest) {
    verify(source);
    fs.mkdirSync(dest);
    const file = path.join(dest, "familia.sqlite");
    fs.copyFileSync(source, file, fs.constants.COPYFILE_EXCL);
    verify(file);
    console.log(
      "Cópia verificada em " + file + ". O banco em uso foi preservado.",
    );
  } else throw Error("Use salvar ou recuperar arquivo.sqlite nova-pasta");
}
