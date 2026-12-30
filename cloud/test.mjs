import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./worker.mjs";

const db = new DatabaseSync(":memory:");
db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
const DB = {
  batch: (statements) => Promise.all(statements.map((s) => s.run())),
  prepare(sql) {
    const q = db.prepare(sql);
    return {
      first: async () => q.get(),
      bind(...args) {
        return {
          first: async (name) =>
            name ? q.get(...args)?.[name] : q.get(...args),
          all: async () => ({ results: q.all(...args) }),
          run: async () => ({ meta: q.run(...args) }),
        };
      },
    };
  },
};
const token = "a".repeat(50);
const hash = Buffer.from(
  await crypto.subtle.digest("SHA-256", Buffer.from(token)),
).toString("hex");
db.prepare("insert into members values(?,?,?)").run("family", "Test", hash);
db.exec("INSERT INTO accounts VALUES('family','test',null,null,0)");
db.prepare("insert into signins values(?,'family',?)").run(
  hash,
  Date.now() + 86400000,
);
const secret = crypto.getRandomValues(new Uint8Array(32)),
  iv = crypto.getRandomValues(new Uint8Array(12));
const wrap = await crypto.subtle.importKey("raw", secret, "AES-GCM", false, [
  "encrypt",
]);
const cipher = await crypto.subtle.encrypt(
  { name: "AES-GCM", iv },
  wrap,
  Buffer.from("fake"),
);
db.prepare("insert into private_config values(?,?,?)").run(
  "chef",
  Buffer.from(iv).toString("base64"),
  Buffer.from(cipher).toString("base64"),
);
const env = {
  DB,
  PASSWORD_PEPPER: btoa("p".repeat(32)),
  KEY_WRAP: Buffer.from(secret).toString("base64"),
};
const month = new Date().toISOString().slice(0, 7);
db.prepare("insert into finance(id,claim) values(1,?)").run(
  (await import("node:crypto"))
    .createHash("sha256")
    .update("teste")
    .digest("hex"),
);
db.prepare(
  "insert into spending values('seed',?,'family','chef',4993500,0,'',0)",
).run(month);
let calls = 0;
globalThis.fetch = async (url, options) => {
  calls++;
  assert.equal(options.headers.Authorization, "Bearer fake");
  assert.equal(JSON.parse(options.body).store, false);
  return Response.json({
    status: "completed",
    output: [{ content: [{ type: "output_text", text: "teste" }] }],
  });
};
function call(action, t = token, data = { request: "banana", options: [] }) {
  return worker.fetch(
    new Request("https://example.test/api/" + action, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + t,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }),
    env,
  );
}
assert.equal((await call("openai", "")).status, 401);
assert.equal((await (await call("quota")).json()).left, 1);
const results = await Promise.all([call("openai"), call("openai")]);
assert.deepEqual(results.map((r) => r.status).sort(), [200, 429]);
assert.equal(calls, 1);
assert.equal((await (await call("quota")).json()).left, 0);
console.log(
  "OK • última reserva compartilhada, bloqueio de concorrência e autenticação",
);
const invite = "b".repeat(48);
const digest = Buffer.from(
  await crypto.subtle.digest("SHA-256", Buffer.from(invite)),
).toString("hex");
db.prepare("insert into invite_links values (?)").run(digest);
db.prepare("INSERT INTO kitchen_codes VALUES(?,'quintal','today')").run(digest);
const origin = "https://example.test";
const redeem = (body, source = origin) =>
  worker.fetch(
    new Request(origin + "/convite", {
      method: "POST",
      headers: { origin: source },
      body,
    }),
    env,
  );
const join = (ticket) =>
  worker.fetch(
    new Request(origin + "/api/account", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        op: "register",
        login: crypto.randomUUID(),
        password: crypto.randomUUID(),
        name: "Teste",
        ticket,
      }),
    }),
    env,
  );
assert.equal((await redeem(invite, "https://other.test")).status, 403);
assert.equal((await redeem("f".repeat(48))).status, 403);
const granted = await redeem(invite);
assert.match(granted.headers.get("set-cookie"), /HttpOnly; Secure/);
const { ticket } = await granted.json();
assert.deepEqual(
  (await Promise.all([join(ticket), join(ticket)])).map((r) => r.status).sort(),
  [403, 403],
);
const expired = await (await redeem(invite)).json();
db.exec("UPDATE invite_tickets SET expires=0");
assert.equal((await join(expired.ticket)).status, 403);
const revoked = await (await redeem(invite)).json();
db.exec("DELETE FROM invite_links");
assert.equal((await join(revoked.ticket)).status, 403);
assert.equal((await redeem(invite)).status, 403);
console.log("OK • convite, origem, uso único, expiração e revogação");
const samplePhoto = { photo: "data:image/jpeg;base64,YWJj" };
assert.equal((await call("manuscript", "", samplePhoto)).status, 401);

db.exec("DELETE FROM ai_calls");
assert.equal(
  (await call("manuscript", token, { photo: "https://example.com/" })).status,
  400,
);
assert.equal((await (await call("quota")).json()).percent, 0);
const sample = {
  title: "Bolo",
  ingredients: "4 ovos",
  steps: "Misture.",
  warning: "Conferir",
};

const fixtures = [
  { ...sample, literalTitle: sample.title, decision: "preserve" },
  {
    ...sample,
    literalTitle: "Outro bolo",
    title: "Outro bolo",
    decision: "preserve",
  },
  {
    ...sample,
    literalTitle: "Paulo Italiana",
    title: "Paulo Italiana",
    decision: "uncertain",
    ingredients: "Leite condensado, chocolate e biscoitos",
    steps: "Corte em quadrados.",
  },
  {
    ...sample,
    literalTitle: "Paulo Italiana",
    title: "Palha Italiana",
    decision: "correct",
  },
  {
    ...sample,
    literalTitle: "Bolo da Tia Paula",
    title: "Bolo de chocolate",
    decision: "correct",
  },
  {
    ...sample,
    literalTitle: "Bolo de cenoura",
    title: "Bolo de cenoura",
    decision: "uncertain",
  },
  {
    ...sample,
    literalTitle: "Bolo de chocoiate",
    title: "Bolo de chocolate",
    ingredients: "Chocolate e ovos",
    steps: "Misture e asse.",
    decision: "correct",
  },
  {
    ...sample,
    literalTitle: "Bolo",
    decision: "preserve",
    ingredients:
      "1 1/2 xícara de chocoiate\n200 g de manteiga\n[conferir] de leite",
    steps: "Coloque na assadelra.\nLeve à geladeira por 30 min.",
    edits: [
      {
        field: "ingredients",
        from: "chocoiate",
        to: "chocolate",
      },
      { field: "ingredients", from: "1 1/2", to: "2" },
      { field: "ingredients", from: "g", to: "kg" },
      { field: "ingredients", from: "xícara", to: "colher" },
      { field: "ingredients", from: "manteiga", to: "margarina" },
      {
        field: "ingredients",
        from: "[conferir]",
        to: "2 xícaras",
      },
      { field: "steps", from: "assadelra", to: "assadeira" },
      { field: "steps", from: "30", to: "40" },
      { field: "steps", from: "min", to: "horas" },
      {
        field: "steps",
        from: "geladeira",
        to: "geladeira.\nAsse a 180 °C.",
      },
    ],
  },
  {
    ...sample,
    literalTitle: "Brownie",
    decision: "preserve",
    steps: "",
    edits: [{ field: "steps", from: "", to: "Asse por 20 minutos." }],
  },
  {
    ...sample,
    literalTitle: "Paula Stafiana",
    decision: "uncertain",
    ingredients: "leite condensado, biscoito e chocolate",
    steps: "Corte em quadrados.",
  },
  {
    ...sample,
    literalTitle: "(Brownie) Brownie",
    decision: "preserve",
    ingredients:
      "1 1/2 x de açúcar\n200 g de chocolate\n2 x de farinha\n4 ovos",
    measureChecks: [
      { visible: "1 1/2", uncertain: false },
      { visible: "200", uncertain: false },
      { visible: "1", uncertain: false },
      { visible: "4", uncertain: true },
    ],
  },
  {
    ...sample,
    literalTitle: "Outro",
    decision: "preserve",
    ingredients: "açúcar, farinha e ovos",
    steps: "",
  },

  {
    ...sample,
    literalTitle: "Dupla",
    decision: "preserve",
    ingredients: "100 g de biscoito (2 unidades [conferir])",
  },
  {
    ...sample,
    literalTitle: "Doce",
    decision: "preserve",
    ingredients:
      "2 colheres de chocolate em pó\n(50% de cacau) (14g)\n100 g de biscoitos\n1 ovo",
  },
  {
    ...sample,
    literalTitle: "Torta",
    decision: "preserve",
    ingredients:
      "1 1/2 xícara de farinha\n2 x de chocolate em pó\n3 g de açúcar\n5 ovos",
    steps: "Asse por 20 minutos a 180 °C.",
  },
];
let failAudit = false;
let inputs = [];
globalThis.fetch = async (url, opts) => {
  const data = JSON.parse(opts.body);
  calls++;
  assert.equal(data.store, false);
  assert.ok(data.input[0].content[0].image_url.startsWith(samplePhoto.photo));

  const audit = data.text.format.name === "conferencia";
  inputs.push(data.input);
  let reply = fixtures;
  if (audit) {
    if (failAudit) return new Response("unavailable", { status: 503 });
    assert.equal(data.input.length, 1);
    assert.equal(data.input[0].content.length, 1);
    assert.equal(data.input[0].content[0].type, "input_image");
    reply = fixtures.map((r) => ({
      title: r.title,
      ingredients: r.ingredients
        .split("\n")
        .map((text) => ({ text, uncertain: false })),
      steps: r.steps,
    }));
    reply.at(-3).ingredients[0].text = "100 g de biscoito (20 unidades)";
    reply.at(-2).ingredients = [
      { text: "2 col. chocolate em pó 50% de cacau (14 g)" },
      { text: "100 gr de biscoito" },
      { text: "1 ovo", mark: "rasura", uncertain: false },
    ];
    const last = reply.at(-1);
    last.suspectRows = [4];
    last.ingredients[1].text = "1 x de chocolate em pó";
    last.ingredients[2].text = "3 kg de açúcar";
    last.ingredients[3].uncertain = false;
    last.steps = "Asse por 30 minutos a 180 °C.";
  } else
    assert.ok(
      data.text.format.schema.properties.recipes.items.required.includes(
        "edits",
      ),
    );

  return Response.json({
    status: "completed",
    usage: { input_tokens: 3000, output_tokens: 500 },
    output: [
      {
        content: [
          {
            type: "output_text",
            text: JSON.stringify({
              recipes: reply,
            }),
          },
        ],
      },
    ],
  });
};
const vision = await (await call("manuscript", token, samplePhoto)).json();
assert.deepEqual(vision.recipe, sample);
assert.equal(vision.recipes[1].title, "Outro bolo");
assert.equal(vision.recipes[2].title, "Palha Italiana");
assert.match(vision.recipes[2].warning, /Paulo Italiana/);
assert.equal(vision.recipes[3].title, "Paulo Italiana");
assert.equal(vision.recipes[4].title, "Bolo da Tia Paula");
assert.match(vision.recipes[5].warning, /Confira o título/);
assert.equal(vision.recipes[6].title, "Bolo de chocolate");
assert.equal(vision.recipes[6].ingredients, "Chocolate e ovos");
assert.equal(
  vision.recipes[7].ingredients,
  "1 1/2 xícara de chocolate\n200 g de manteiga\n[conferir] de leite",
);
assert.equal(
  vision.recipes[7].steps,
  "Coloque na assadeira.\nLeve à geladeira por 30 min.",
);
assert.match(vision.recipes[7].warning, /Confira os ingredientes/);
assert.match(vision.recipes[7].warning, /Confira o preparo/);
assert.equal(vision.recipes[8].steps, "");
console.log(
  "OK • revisão de palavras sem trocar medidas, completar lacunas ou inserir etapas",
);
assert.equal(vision.recipes[9].title, "Palha Italiana");
assert.equal(vision.recipes[10].title, "Brownie");
assert.equal(
  vision.recipes[10].ingredients,
  "1 1/2 x de açúcar\n200 g de chocolate\n[conferir] x de farinha\n[conferir] ovos",
);
assert.equal(vision.recipes[11].title, "Brownie (outra versão)");
assert.equal(vision.recipes[11].steps, "");
const reread = await (await call("manuscript", token, samplePhoto)).json();
assert.equal(reread.cached, true);
assert.deepEqual(reread.recipes, vision.recipes);

assert.equal(calls, 3);
assert.equal(
  vision.recipes.at(-3).ingredients,
  "100 g de biscoito ([conferir] unidades [conferir])",
);
assert.equal(
  vision.recipes.at(-2).ingredients,
  "2 colheres de chocolate em pó (50% de cacau) (14g)\n100 g de biscoitos\n[conferir] ovo",
);
assert.deepEqual(inputs[0], inputs[1]);
assert.equal(
  vision.recipes.at(-1).ingredients,
  "1 1/2 xícara de farinha\n[conferir] x de chocolate em pó\n[conferir] g de açúcar\n[conferir] ovos",
);
assert.equal(
  vision.recipes.at(-1).steps,
  "Asse por [conferir] minutos a 180 °C.",
);
assert.equal(
  db.prepare("select cost from spending where kind='photo'").get().cost,
  9000,
);
failAudit = true;
const failedPhoto = { photo: samplePhoto.photo + "QQQQ" };
assert.equal((await call("manuscript", token, failedPhoto)).status, 503);
assert.equal(db.prepare("select count(*) n from scans").get().n, 1);
failAudit = false;
assert.equal((await call("manuscript", token, failedPhoto)).status, 200);
assert.equal(calls, 7);
console.log(
  "OK • primeira foto, dois pedidos independentes, divergências, custos, falha, nova tentativa e cache",
);

const admin = async (x) => call("usage", token, x);
assert.equal((await admin({ op: "claim", code: "wrong" })).status, 403);
const panel = await (await admin({ op: "claim", code: "teste" })).json();
assert.equal(panel.rows.find((x) => x.kind === "chef").percent, 0);
assert.equal(panel.rows.find((x) => x.kind === "photo").percent, 100);
assert(!/cost|US\$|saved|pedidos/.test(JSON.stringify(panel)));
assert.equal((await admin({ op: "pause", paused: true })).status, 400);
const issue = async () =>
  (await (await admin({ op: "issue" })).json()).invites[0];
const reg = (link, login = crypto.randomUUID()) =>
  call("account", "", {
    op: "register",
    name: "Conta",
    login,
    password: crypto.randomUUID(),
    registration: link?.split("#cadastro/").at(-1),
  });
assert.equal((await reg()).status, 403);
assert.equal((await reg(invite)).status, 403);
const unused = await issue();
await admin({ op: "revoke", id: unused.id });
assert.equal((await reg(unused.link)).status, 403);
const stale = await issue();
db.prepare("update registration_links set expires=0 where id=?").run(stale.id);
assert.equal((await reg(stale.link)).status, 403);
const fresh = await issue();
assert.equal((await reg(fresh.link, "test")).status, 409);
const pair = await Promise.all([reg(fresh.link), reg(fresh.link)]);
assert.deepEqual(pair.map((x) => x.status).sort(), [200, 403]);
assert.equal(db.prepare("select count(*) n from accounts").get().n, 2);
assert.equal(db.prepare("select count(*) n from members").get().n, 2);
console.log(
  "OK • cadastro independente, revogação, expiração, duplicação e concorrência",
);
db.prepare("update spending set cost=10000000 where kind='photo'").run();
assert.match((await (await call("quota")).json()).alert, /alto/);
db.prepare("delete from spending").run();
for (let i = 0; i < 6; i++)
  assert.equal(
    (await call("manuscript", token, { photo: samplePhoto.photo + "AAA" + i }))
      .status,
    200,
  );

assert.equal(
  (await call("manuscript", token, { photo: samplePhoto.photo + "AAAX" }))
    .status,
  429,
);
console.log(
  "OK • leitura de manuscrito, autenticação, formato da foto e limite separado, alertas, cache e ritmo",
);
const api = async (t, op, data = {}, status = 200) => {
  const r = await call("kitchen", t, { op, ...data }),
    body = await r.json();
  assert.equal(r.status, status, op + " " + body.error);
  return body;
};
const a = token,
  k = (await api(a, "create", { name: "Quintal" })).id;
const other = (await api(a, "create", { name: "Segunda" })).id;
const code = (await api(a, "invite", { k })).code;
const register = async (name) => {
  const link = (await issue()).link;
  const { token } = await (await reg(link, name)).json();
  assert.equal((await api(token, "list")).items.length, 0);
  await api(token, "join", { invite: code });
  return token;
};
const b = await register("Maria"),
  c = await register("Claudio");
assert.equal(
  (await call("usage", b, { op: "claim", code: "teste" })).status,
  403,
);
assert.equal(
  (await call("usage", b, { op: "pause", paused: true })).status,
  403,
);
assert.equal((await call("usage", b, { op: "issue" })).status, 403);
const maria = (await api(b, "list")).me,
  claudio = (await api(c, "list")).me;
await api(b, "room", { k: other }, 403);
await api(b, "join", { invite: (await api(a, "invite", { k: other })).code });
assert.equal((await api(b, "list")).items.length, 2);
await api(a, "leave", { k }, 403);
await api(a, "promote", { k, person: maria });
await api(b, "remove", { k, person: "family" }, 403);
await api(b, "promote", { k, person: claudio }, 403);
{
  env.RECOVERY_FROM = "cheztest@gmail.com";
  env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
  const sent = [];
  env.testTransport = () => ({
    readable: new ReadableStream({
      start(c) {
        c.enqueue(
          new TextEncoder().encode(
            "220 ok\r\n250-test\r\n250 ok\r\n235 ok\r\n250 ok\r\n250 ok\r\n354 ok\r\n250 ok\r\n",
          ),
        );
        c.close();
      },
    }),
    writable: new WritableStream({
      write(b) {
        sent.push(new TextDecoder().decode(b));
      },
    }),
    close: async () => {},
  });

  const mail = (t, kind, id, to = "pessoa+familia@example.net") =>
    call("inviteEmail", t, { kind, id, to });
  const invite = await issue();
  assert.equal((await mail(c, "registration", invite.id)).status, 403);
  assert.equal(
    (
      await mail(
        a,
        "registration",
        invite.id,
        "a@example.net\r\nBcc:b@example.com",
      )
    ).status,
    400,
  );
  assert.equal((await mail(a, "registration", invite.id)).status, 200);
  const html = () =>
    Buffer.from(
      sent
        .at(-1)
        .split("Content-Type: text/html")[1]
        .split("\r\n\r\n")[1]
        .split("\r\n--")[0],
      "base64",
    ).toString();
  assert.ok(html().includes(invite.link));
  await admin({ op: "revoke", id: invite.id });
  assert.equal((await mail(a, "registration", invite.id)).status, 410);
  const fresh = await api(a, "invite", { k });
  assert.equal((await api(c, "room", { k })).codes.length, 0);
  assert.ok(
    (await api(b, "room", { k })).codes.some((i) => i.code === fresh.code),
  );
  assert.equal((await mail(c, "kitchen", fresh.digest)).status, 403);
  assert.equal((await mail(b, "kitchen", fresh.digest)).status, 200);
  assert.ok(html().includes(fresh.link) && html().includes("Quintal"));
  await api(a, "revoke", { k, digest: fresh.digest });
  assert.equal((await mail(a, "kitchen", fresh.digest)).status, 403);
  assert.equal(sent.length, 12);
  delete env.RECOVERY_FROM;
  delete env.GMAIL_APP_PASSWORD;
  delete env.testTransport;
  console.log(
    "OK • apenas administrador no cadastro, Chef/Sous-chef na cozinha, validade e links iguais",
  );
}
const recipe = {
  title: "Bolo",
  author: "Ana",
  ingredients: "ovo",
  steps: "mexer",
  tags: "",
  section: "",
  time: "",
  servings: "",
  note: "privada",
  pages: ["foto"],
};
const { id } = await api(c, "publish", { k, localId: "7", recipe });
await api(c, "edit", { k, id, rev: 1, recipe }, 403);
await api(c, "suggest", { k, id, body: "Menos açúcar" });
await api(c, "star", { k, id, value: true });
await api(b, "edit", {
  k,
  id,
  rev: 1,
  recipe: { ...recipe, author: "Ana 2", title: "Pudim" },
});
const item = await api(a, "read", { id, k });
assert.equal(item.recipe.author, "Ana");
assert.equal(item.recipe.note, undefined);
assert.equal(item.recipe.pages, undefined);
assert.equal(item.suggestions.length, 1);
await api(a, "restore", { id, k, rev: 2, version: 1 });
await api(b, "read", { k: other, id }, 404);
await api(b, "remove", { k, person: claudio });
await api(c, "read", { k, id }, 403);
await api(c, "join", { invite: code }, 403);
assert.equal((await api(a, "read", { k, id })).recipe.title, "Bolo");
await api(a, "allow", { k, person: claudio });
await api(c, "join", { invite: code });
await api(c, "leave", { k });
await api(c, "room", { k }, 403);
await api(a, "offer", { k, person: maria });
await api(b, "accept", { k });
const after = await api(a, "room", { k });
assert.equal(after.c.chef, maria);
assert.equal(after.c.assistant, 1);
await api(a, "remove", { k, person: maria }, 403);
await api(b, "revoke", { k, digest: after.codes[0].digest });
await api(c, "join", { invite: code }, 403);
assert.equal((await call("read", a, { id })).status, 410);
console.log(
  "OK • duas cozinhas, três perfis, atribuição, revisões, transferência, revogação e remoção",
);
db.exec("DELETE FROM spending");
db.prepare(
  "insert into spending values('seed',?,'family','chef',5000000,0,'',0)",
).run(month);
const pct = async (t) => (await (await call("quota", t)).json()).percent;
assert.equal(await pct(a), 0);
assert.equal(await pct(b), 100);
for (let i = 0; i < 3; i++) await api(a, "create", { name: "Extra" + i });
assert.equal((await api(a, "list")).items.length, 5);
await api(a, "create", { name: "Bloqueada" }, 409);
const third = (await api(b, "create", { name: "Convite" })).id,
  inv = (await api(b, "invite", { k: third })).code;
await api(a, "join", { invite: inv }, 409);
assert.equal(await pct(a), 0);
await api(a, "leave", { k });
await api(a, "join", { invite: inv });
assert.equal(await pct(a), 0);
assert.throws(
  () =>
    db.prepare("insert into brigade(k,person) values('extra','family')").run(),
  /kitchen_capacity/,
);
console.log("OK • cinco cozinhas e saldo individual independente das trocas");
{
  const issueReset = async (t = token) =>
    call("account", t, { op: "issueReset", login: "Maria" });
  assert.equal((await issueReset(b)).status, 403);
  const mint = async () =>
    (await (await issueReset()).json()).link.split("#redefinir/")[1];
  const newPassword = crypto.randomUUID();
  const reset = (code, password = newPassword) =>
    call("account", "", { op: "reset", code, password });
  const expired = await mint();
  db.exec("UPDATE password_resets SET expires=0");
  assert.equal((await reset(expired)).status, 403);
  const replaced = await mint(),
    fresh = await mint();
  assert.equal((await reset(replaced)).status, 403);
  assert.equal((await reset(fresh, "short")).status, 400);
  const before = await api(b, "list");
  assert.equal((await reset(fresh)).status, 200);
  assert.equal((await reset(fresh)).status, 403);
  assert.equal((await call("me", b, {})).status, 401);
  const signed = await (
    await call("account", "", {
      op: "login",
      login: "Maria",
      password: newPassword,
    })
  ).json();
  assert.deepEqual(await api(signed.token, "list"), before);
  console.log("OK • recuperação, expiração, uso único, revogação e cozinhas");
}
{
  const request = (login) => call("account", "", { op: "requestReset", login });
  const addr = "teste@example.com";
  assert.equal((await request(addr)).status, 503);
  env.RECOVERY_FROM = "cheztest@gmail.com";
  env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
  const sent = [];
  env.testTransport = () => ({
    readable: new ReadableStream({
      start(c) {
        c.enqueue(
          new TextEncoder().encode(
            "220 ok\r\n250-test\r\n250 ok\r\n235 ok\r\n250 ok\r\n250 ok\r\n354 ok\r\n250 ok\r\n",
          ),
        );
        c.close();
      },
    }),
    writable: new WritableStream({
      write(b) {
        sent.push(new TextDecoder().decode(b));
      },
    }),
    close: async () => {},
  });
  assert.deepEqual(await (await request(addr)).json(), { ok: true });
  assert.equal(sent.length, 0);
  db.prepare("update accounts set login=? where login='Maria'").run(addr);
  assert.deepEqual(await (await request(addr)).json(), { ok: true });
  assert.equal(sent.length, 6);
  await request(addr);
  assert.equal(sent.length, 6);
  const raw = sent.at(-1);
  const boundary = raw.match(/multipart\/alternative; boundary="([^"]+)"/)[1];
  assert.match(
    raw,
    /Message-ID: <[\w-]+@chez-nous\.discord-scheduler\.workers\.dev>/,
  );
  const parts = raw.split("--" + boundary);
  assert.equal(parts.length, 4);
  assert.match(parts[1], /text\/plain/);
  assert.match(parts[2], /text\/html/);
  const [message, html] = parts
    .slice(1, 3)
    .map((p) => Buffer.from(p.split("\r\n\r\n")[1], "base64").toString());
  assert.deepEqual(
    html.match(/https:\/\/[^"]+/g),
    message.match(/https:\/\/\S+/g),
  );
  assert.match(html, /Criar nova senha/);
  assert.ok(!html.includes("<img"));
  const code = message.match(/#redefinir\/([\w-]{43})/)[1];
  const change = () =>
    call("account", "", { op: "reset", code, password: crypto.randomUUID() });
  assert.equal((await change()).status, 200);
  assert.equal((await change()).status, 403);
  console.log("OK • envio simulado, privacidade, intervalo e uso único");
}

// Os testes de publicação não acessam a Cloudflare.
{
  const kv = new Map();
  const env = {
    DB,
    PUBLISH_HASH: hash,
    APK: {
      put: async (k, b) => kv.set(k, b),
      get: async (k, type) =>
        kv.has(k)
          ? type === "stream"
            ? new Response(kv.get(k)).body
            : kv.get(k)
          : null,
      delete: async (k) => kv.delete(k),
    },
  };
  const send = (path, params) =>
    worker.fetch(new Request("https://example.org/" + path, params), env);
  const post = (operation, body, headers = {}) =>
    send("_publish", {
      method: "POST",
      headers: {
        authorization: token,
        release: "ci-16-1",
        operation,
        ...headers,
      },
      body,
    });
  const activate = () =>
    post(
      "activate",
      JSON.stringify({
        id: "ci-16-1",
        version: "2.9.0.16",
        code: 16,
        size: 50,
        parts: 1,
        rows: 3,
      }),
    );
  assert.equal(
    (await post("status", null, { authorization: "invalid" })).status,
    403,
  );
  assert.equal((await activate()).status, 400);
  assert.match(await (await send("instalar")).text(), /2\.9\.0\.apk/);
  for (const path of [
    "/",
    "/sw.js",
    "/assets/node_modules/@expo/vector-icons/Feather.ttf",
  ])
    assert.equal(
      (
        await post(
          "web",
          JSON.stringify({ path, n: 0, body: "AA==", mime: "text/plain" }),
        )
      ).status,
      204,
    );
  assert.equal((await activate()).status, 503);
  assert.equal((await post("apk", token, { checksum: "invalid" })).status, 400);
  assert.equal((await post("apk", token, { checksum: hash })).status, 204);
  assert.equal(await (await post("check")).text(), hash);
  assert.equal((await activate()).status, 204);
  assert.equal((await activate()).status, 409);
  for (const path of ["instalar", "cadastro", "convite"])
    assert.match(await (await send(path)).text(), /2\.9\.0\.16\.apk/);
  console.log(
    "OK • publicação autenticada, pacote incompleto, integridade, ativação e bloqueio de versão antiga",
  );
}

for (const host of [
  "chez-nous.discord-scheduler.workers.dev",
  "a-mesa-familia.discord-scheduler.workers.dev",
]) {
  const response = await worker.fetch(
    new Request("https://" + host + "/api/account", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "192.0.2.1",
      },
      body: JSON.stringify({ op: "options" }),
    }),
    env,
  );
  assert.equal((await response.json()).rpId, host);
}
console.log("OK • biometria nos dois endereços");
