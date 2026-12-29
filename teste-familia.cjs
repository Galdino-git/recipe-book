const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict");
const { chromium } = require("playwright");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mesa-"));
const server = require("node:child_process").fork("rede.cjs", [], {
  silent: true,
  env: {
    ...process.env,
    MESA_PORT: "8791",
    MESA_DATA: dir,
    MESA_DIST: process.argv[2] || "dist",
  },
});
server.stderr.pipe(process.stderr);
let b, url;
async function page(name) {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  p.on("pageerror", (e) => console.error(e.message));
  p.setDefaultTimeout(4500);
  const click = (t) => p.getByText(t, { exact: true }).first().click(),
    visible = (t) => p.getByText(t, { exact: true }).first().waitFor(),
    back = () => p.getByLabel("Voltar").first().click();
  await p.goto(url);
  await click("Família");
  await p.getByLabel("Seu nome").fill(name);
  await p
    .getByLabel("Convite ou chave pessoal")
    .fill(fs.readFileSync(path.join(dir, "convite.txt"), "utf8"));
  await click("Criar acesso com convite");
  await visible("Ocultar chave");
  const token = await p.evaluate(
    () =>
      JSON.parse(localStorage.getItem("mesa-session:" + location.origin)).token,
  );
  return { p, click, back, visible, token };
}
async function api(action, user, x = {}) {
  const r = await fetch(url + "api/" + action, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + user.token,
    },
    body: JSON.stringify(x),
  });
  return { status: r.status, x: await r.json() };
}
async function test() {
  url = await new Promise((resolve) =>
    server.stdout.once("data", (s) =>
      resolve(String(s).trim().split(" ").at(-1)),
    ),
  );
  b = await chromium.launch({ channel: "msedge" });
  const a = await page("Ana");
  await a.back();
  await a.click("Gravatinha ao pesto");
  await a.click("Compartilhar com a família");
  await a.click("Confirmar");
  await a.visible("Atualizar no catálogo");
  const l = (await api("list", a)).x;
  assert.equal(l.length, 1);
  const id = l[0].id;
  const recipe = (await api("read", a, { id })).x;
  assert.equal(recipe.note, undefined);
  assert.equal(recipe.pages, undefined);
  const c = await page("Caio");
  assert.equal((await api("remove", c, { id })).status, 403);
  await c.click("Gravatinha ao pesto");
  await c.click("Clonar para meu livro");
  await c.visible("Receita original de Tia Clara");
  await c.click("Editar receita");
  assert.equal(await c.p.getByLabel("Receita de", { exact: true }).count(), 0);
  await c.p.getByLabel("Nome da receita").fill("Pesto do Caio");
  await c.click("Salvar receita");
  await c.click("Compartilhar com a família");
  await c.click("Confirmar");
  await c.visible("Atualizar no catálogo");
  const third = await page("Bia");
  await third.click("Pesto do Caio");
  await third.click("Clonar para meu livro");
  await third.visible("Compartilhada por Ana → Caio");
  await third.visible("Cópia local · Suas alterações ficam no seu livro.");
  await third.p
    .getByText("Cópia salva neste aparelho.")
    .waitFor({ state: "hidden", timeout: 6000 });
  await third.p.screenshot({ path: "Copia.png" });
  assert.equal((await api("remove", a, { id })).status, 200);
  assert.equal((await api("read", c, { id })).status, 404);
  await third.p.context().setOffline(true);
  await third.click("Começar a cozinhar");
  await third.click("Próxima etapa");
  await third.back();
  const file = third.p.waitForEvent("download");
  await third.click("Baixar ficha offline");
  assert.match(
    fs.readFileSync(await (await file).path(), "utf8"),
    /Ana → Caio/,
  );
  await third.p.context().setOffline(false);
  await third.p.reload();
  await third.click("Livro");
  await third.click("Pesto do Caio");
  await third.visible("Receita original de Tia Clara");
  await a.back();
  await a.click("Família");
  await a.click("Enviar meu livro");
  await a.click("Confirmar");
  await a.visible("Cópia privada atualizada.");
  await a.click("Ativar cópia automática");
  await a.click("Confirmar");
  await a.visible("Envio automático ativo");
  await a.back();
  await a.p.context().setOffline(true);
  await a.click("Adicionar");
  await a.p.getByLabel("Nome da receita").fill("Cuscuz da Ana");
  await a.click("Salvar receita");
  await a.visible("Receita salva neste aparelho.");
  await a.p.context().setOffline(false);
  await a.p.waitForTimeout(3400);
  const versions = (await api("history", a)).x.versions;
  assert.deepEqual(
    versions.map((v) => v.revision),
    [2, 1],
  );
  assert.equal((await api("pull", c, { revision: 1 })).status, 404);
  assert.equal(
    (await api("pull", a, { revision: 1 })).x.book.recipes.length,
    6,
  );
  const clean = await b.newPage({ viewport: { width: 390, height: 844 } });
  clean.setDefaultTimeout(5000);
  const tap = (t) => clean.getByText(t, { exact: true }).first().click();
  await clean.goto(url);
  await tap("Família");
  await clean.getByLabel("Convite ou chave pessoal").fill(a.token);
  await tap("Entrar com minha chave");
  await tap("Confirmar");
  await clean.getByText("Livro recuperado.").waitFor();
  await clean.reload();
  await tap("Livro");
  await clean.getByText("Cuscuz da Ana", { exact: true }).waitFor();
  console.log(
    "OK • envio automático após editar offline, histórico privado e recuperação em instalação limpa",
  );
  assert.equal((await api("pull", c)).x.book, null);
  assert.equal(
    (await api("push", a, { revision: 0, book: { recipes: [] } })).status,
    409,
  );
  console.log(
    "OK • 3 perfis, publicação, permissões, clonagem e republicação, origem, remoção, modo avião, download e sincronização",
  );
}
test()
  .catch(async (e) => {
    console.error(e);
    for (const ctx of b?.contexts() || [])
      console.log(
        (await ctx.pages()[0].locator("body").innerText()).slice(0, 430),
      );
    process.exitCode = 1;
  })
  .finally(async () => {
    await b?.close();
    server.kill();
  });
