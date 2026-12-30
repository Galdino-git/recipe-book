// A publicação só muda a versão ativa depois da conferência do pacote completo.
export async function current(db) {
  const row = await db
    .prepare(
      "SELECT body FROM site_assets WHERE version='live' AND path='manifest' AND n=0",
    )
    .first();
  return row ? JSON.parse(row.body) : null;
}
async function digest(data) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function publish(req, env) {
  const fail = (status = 400) => new Response(null, { status });
  if (
    req.method !== "POST" ||
    !env.PUBLISH_HASH ||
    (await digest(
      new TextEncoder().encode(req.headers.get("authorization") || ""),
    )) !== env.PUBLISH_HASH
  )
    return fail(403);
  const { DB: db, APK: kv } = env;
  const id = req.headers.get("release");
  if (!/^ci-\d{1,10}-\d{1,6}$/.test(id)) return fail();
  const live = await current(db);
  const op = req.headers.get("operation");
  if (op === "status")
    return Response.json(live, {
      headers: { "x-worker-sha": env.WORKER_SHA || "" },
    });
  if (Number(id.split("-")[1]) <= (live?.code ?? 15)) return fail(409);
  const idx = Number(req.headers.get("part"));
  if (!Number.isInteger(idx) || idx < 0 || idx > 5) return fail();
  const key = id + "-" + idx;
  if (op === "apk") {
    const bytes = await req.arrayBuffer();
    if (
      !bytes.byteLength ||
      bytes.byteLength > 16000000 ||
      (await digest(bytes)) !== req.headers.get("checksum")
    )
      return fail();
    await kv.put(key, bytes);
  } else if (op === "check") {
    const bytes = await kv.get(key, "arrayBuffer");
    return new Response(bytes ? await digest(bytes) : "pending");
  } else if (op === "web") {
    const { path, n, body, mime } = await req.json();
    if (
      !/^\/[\w@./-]*$/.test(path) ||
      !Number.isInteger(n) ||
      n < 0 ||
      n >= 50 ||
      body.length > 600000 ||
      !/^[\w.+/-]+(;charset=utf-8)?$/.test(mime)
    )
      return fail();
    await db
      .prepare("INSERT OR REPLACE INTO site_assets VALUES(?,?,?,?,?)")
      .bind(id, path, n, body, mime)
      .run();
  } else if (op === "activate") {
    const m = await req.json();
    if (
      m.id !== id ||
      m.code !== Number(id.split("-")[1]) ||
      !/^\d+\.\d+\.\d+\.\d+$/.test(m.version) ||
      !Number.isInteger(m.parts) ||
      m.parts < 1 ||
      m.parts > 6 ||
      !Number.isInteger(m.size) ||
      m.size < 1
    )
      return fail();
    const r = await db
      .prepare(
        "SELECT count(*) AS total, sum(path='/') AS home, sum(path='/sw.js') AS sw FROM site_assets WHERE version=?",
      )
      .bind(id)
      .first();
    if (r.total !== m.rows || !r.home || !r.sw) return fail();
    const items = await Promise.all(
      Array.from({ length: m.parts }, (_, i) => kv.get(id + "-" + i, "stream")),
    );
    if (items.some((x) => !x)) return fail(503);
    for (const s of items) await s.cancel();
    const old = live?.previous;
    if (live) {
      delete live.previous;
      m.previous = live;
    }
    await db
      .prepare(
        "INSERT OR REPLACE INTO site_assets VALUES('live','manifest',0,?,'application/json')",
      )
      .bind(JSON.stringify(m))
      .run();
    if (old) {
      await db
        .prepare("DELETE FROM site_assets WHERE version=?")
        .bind(old.id)
        .run();
      for (let i = 0; i < old.parts; i++) await kv.delete(old.id + "-" + i);
    }
  } else return fail();
  return new Response(null, { status: 204 });
}
