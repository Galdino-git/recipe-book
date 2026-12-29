import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import worker from "./worker.mjs";
import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("cloud/schema.sql", "utf8"));
const DB = {
  batch: (items) => Promise.all(items.map((i) => i.run())),
  prepare(sql) {
    let q = db.prepare(sql);
    return {
      bind(...params) {
        return {
          all: async () => ({ results: q.all(...params) }),
          first: async () => q.get(...params),
          run: async () => ({ meta: q.run(...params) }),
        };
      },
    };
  },
};
db.prepare("insert into finance(id,claim) values(1,?)").run(
  (await import("node:crypto"))
    .createHash("sha256")
    .update("teste")
    .digest("hex"),
);
const RECOVERY_FROM = "cheztest@gmail.com";
const GMAIL_APP_PASSWORD = "abcdefghijklmnop";
const sent = [];
const testTransport = () => ({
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
const screenshots = mkdtempSync(join(tmpdir(), "chez-ui-"));
console.log(screenshots);
const base = "https://a-mesa-familia.discord-scheduler.workers.dev";
const b = await chromium.launch(process.platform === "win32" ? { channel: "msedge" } : {});
let p;
try {
  p = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(5000);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  p.on("pageerror", (e) => console.log(e.stack.slice(0, 450)));
  await p.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    if (u.origin !== base) return route.abort();
    if (u.pathname.startsWith("/api/")) {
      if (u.pathname === "/api/openai")
        return route.fulfill({
          json: { text: "Resposta de teste", quota: { percent: 98 } },
        });
      const r = await worker.fetch(
        new Request(req.url(), {
          method: "POST",
          headers: req.headers(),
          body: req.postData(),
        }),
        {
          DB,
          RECOVERY_FROM,
          GMAIL_APP_PASSWORD,
          testTransport,
          KEY_WRAP: btoa("q".repeat(32)),
          PASSWORD_PEPPER: btoa("p".repeat(32)),
        },
      );
      return route.fulfill({ status: r.status, json: await r.json() });
    }
    return route.fulfill({
      path:
        (process.env.WEB_DIST || "dist-next") +
        (["/", "/inicio"].includes(u.pathname) ? "/index.html" : u.pathname),
    });
  });
  const click = (t) => p.getByText(t, { exact: true }).first().click(),
    fill = (t, v) => p.getByLabel(t, { exact: true }).first().fill(v);
  await p.goto(base);
  await p.getByText("Entrar na conta").waitFor();
  assert.equal(await p.getByText("Entrar com biometria").count(), 0);
  await p.screenshot({ path: screenshots + "/chez-login.png" });
  await click("Entrar na conta");
  await p.getByText("Informe seu e-mail ou login.").waitFor();
  await click("Esqueci minha senha");
  assert.equal(await p.getByLabel("Cole o link de recuperação").count(), 0);
  await click("Já tenho um link");
  await fill("Cole o link de recuperação", "nome@example.com");
  await click("Usar link");
  await p.getByText(/Cole o link completo/).waitFor();
  await click("Como obter o link");
  await click("Voltar para entrar");
  await click("Criar minha conta");
  await fill("Convite de cadastro", "teste");
  await fill("Seu nome", "Lucas");
  await fill("E-mail ou login", "teste");
  await fill("Senha", crypto.randomUUID());
  await click("Cadastrar");
  await p.getByText("Agora não").waitFor();
  await p.screenshot({ path: screenshots + "/chez-offer.png" });
  const acceptEarly = !!process.env.ACCEPT_EARLY;
  await click(acceptEarly ? "Ativar biometria" : "Agora não");
  const snap = async (name) => {
    await p.waitForTimeout(360);
    await p.screenshot({
      path: screenshots + "/" + name + ".png",
    });
  };
  await click("Perfil");
  await click("Painel administrativo");
  await fill("Login da conta", "teste");
  await click("Gerar link de recuperação");
  const recovery = await p
    .getByText(/^https:.*#redefinir\//)
    .first()
    .innerText();
  await p.goto(recovery);
  const pass = crypto.randomUUID();
  await fill("Nova senha", pass);
  await fill("Confirmar nova senha", pass + "x");
  await click("Salvar nova senha");
  await p.getByText("As senhas precisam ser iguais.").waitFor();
  await fill("Confirmar nova senha", pass);
  await click("Salvar nova senha");
  await p.getByText("Senha alterada. Entre com a nova senha.").waitFor();
  assert.equal(new URL(p.url()).hash, "");
  await fill("E-mail ou login", "teste");
  await fill("Senha", pass);
  await click("Entrar na conta");
  await click("Perfil");
  await click("Painel administrativo");
  console.log("OK • recuperação e novo login de administrador");
  await click("Fechar painel");
  if (!acceptEarly) await click("Ativar biometria");
  await p.getByText("Adicionar chave de acesso").waitFor();
  await click("Sair da conta");
  await click("Sair");
  await click("Entrar com biometria");
  await click("Perfil");
  await click("Painel administrativo");
  console.log(
    "OK • recusa persistente, ativação pelo perfil e login com chave",
  );
  const testInvite = async (kind) => {
    await p.getByText("Compartilhar link").waitFor();
    await click("Convidar por e-mail");
    await fill("E-mail do destinatário", "pessoa");
    await click("Enviar convite");
    await p.getByText("Confira o e-mail do destinatário.").waitFor();
    await fill("E-mail do destinatário", "pessoa@example.net");
    const req = p.waitForRequest((r) => r.url().endsWith("/api/inviteEmail"));
    await click("Enviar convite");
    assert.equal((await req).postDataJSON().kind, kind);
    await p.getByText("Convite enviado para pessoa@example.net.").waitFor();
    await click(kind === "kitchen" ? "Ver link e código" : "Ver link");
    await p
      .getByText(kind === "kitchen" ? /\/convite#/ : /\/cadastro#cadastro\//)
      .first()
      .waitFor();
    await click("Ocultar");
  };
  await click("Gerar convite de cadastro");
  await testInvite("registration");
  await click("Revogar convite");
  await click("Revogar");
  await p.getByText("Compartilhar link").waitFor({ state: "hidden" });
  await p.getByText("Uso por pessoa").waitFor();
  await snap("painel");
  await click("Fechar painel");
  await click("Hoje");
  await snap("home");
  await click("Livro");
  await snap("livro");
  await click("Hoje");
  await p.getByLabel("Abrir Chef da casa").click();
  await fill("Mensagem", "Como faço um bolo?");
  await p.getByLabel("Enviar ao Chef").click();
  await click("Enviar");
  await p.getByText("Resposta de teste").waitFor();
  await snap("chef");
  await p.getByLabel("Fechar conversa").click();
  await p.reload();
  await click("Conversas");
  await click("Como faço um bolo?");
  await p.getByText("Resposta de teste").waitFor();
  await snap("thread");
  await p.getByLabel("Voltar às conversas").click();
  await click("Hoje");
  await click("Cozinhas");
  await click("Criar cozinha");
  await fill("Nome da cozinha", "Quintal");
  await click("Criar e assumir como Chef");
  await p.getByText("Brigade", { exact: true }).waitFor();
  await click("Minhas cozinhas");

  await click("Quintal");
  await click("Brigade");
  await p.getByText("Lucas · Você").waitFor();
  await click("Convites");
  await click("Gerar convite");
  await testInvite("kitchen");
  console.log("OK • cadastro e cozinha por e-mail e link");
  await click("Minhas cozinhas");
  await click("Criar cozinha");
  await fill("Nome da cozinha", "Primos");
  await click("Criar e assumir como Chef");
  await p.getByText("Brigade", { exact: true }).waitFor();
  await click("Minhas cozinhas");
  await p.getByLabel("Voltar").first().click();
  await click("Adicionar a primeira receita");
  await snap("nova");
  await fill("Nome da receita", "Rascunho");
  await p.setViewportSize({ width: 360, height: 390 });
  await fill("Porções", "8");
  await p.getByLabel("Porções", { exact: true }).click();
  await p.getByLabel("Voltar", { exact: true }).click();
  await click("Cancelar");
  assert.equal(
    await p.getByLabel("Porções", { exact: true }).inputValue(),
    "8",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await p.getByLabel("Abrir Chef da casa").click();
  await p.getByText("Resposta de teste").waitFor();
  await p.getByLabel("Fechar conversa").click();
  assert.equal(await p.getByLabel("Nome da receita").inputValue(), "Rascunho");
  const camera = p.getByText("Câmera", { exact: true });
  const galeria = p.getByText("Galeria", { exact: true });
  const bg = (el) => el.closest('[role="button"]').style.backgroundColor;
  assert.equal(await camera.evaluate(bg), await galeria.evaluate(bg));
  const chooser = p.waitForEvent("filechooser");
  await click("Galeria");
  await (await chooser).setFiles("assets/chez-192.png");
  await click("Ler manuscrito");
  await snap("leitura");
  await click("Cancelar");
  await fill("Nome da receita", "Gravatinha ao pesto");
  await fill("Receita de", "Ana");
  await fill("Ingredientes", "Macarrão");
  await fill("Modo de preparo", "Cozinhe.");
  await click("Salvar no meu livro");
  await p.getByLabel("Ações de Gravatinha ao pesto").click();
  await click("Compartilhar");
  await click("Fechar");
  await p.getByLabel("Voltar").first().click();
  await click("Livro");
  const actions = () => p.getByLabel("Ações de Gravatinha ao pesto").click();

  assert.equal(await p.getByText("Editar", { exact: true }).count(), 0);
  await actions();
  await snap("lista15");
  await click("Editar");
  await p.getByLabel("Voltar").first().click();
  await actions();
  await click("Compartilhar");
  await click("Selecionar todas");
  assert.equal(await p.getByRole("checkbox", { checked: true }).count(), 2);
  await p.getByText("Compartilhar (2)", { exact: true }).waitFor();
  await click("Limpar seleção");
  await click("Quintal");
  await p.getByText("Compartilhar (1)", { exact: true }).waitFor();
  await click("Primos");
  await snap("escolha16");
  await click("Compartilhar (2)");
  await p.getByText("Receita compartilhada.", { exact: true }).waitFor();
  await actions();
  await click("Compartilhar");

  await p.getByText("Já compartilhada", { exact: true }).first().waitFor();
  assert.equal(
    await p.getByText("Já compartilhada", { exact: true }).count(),
    2,
  );
  await click("Fechar");
  await actions();
  await click("Remover");
  await click("Mover para a lixeira");
  await click("Hoje");
  await click("Cozinhas");
  await click("Quintal");
  await click("Gravatinha ao pesto");
  await click("Favoritar na cozinha");
  await click("Editar na cozinha");
  await fill("Nome", "Pesto da casa");
  await click("Salvar na cozinha");
  await p.getByText("Pesto da casa").waitFor();
  assert.equal(await p.getByText("Clonar para meu livro").count(), 0);
  await click("Voltar à cozinha");
  await click("Minhas cozinhas");
  await click("Primos");
  await p.getByText("Gravatinha ao pesto", { exact: true }).waitFor();
  const owner = db
    .prepare("select person from accounts where login='teste'")
    .get().person;
  await p.evaluate(
    (owner) =>
      new Promise((ok, no) => {
        const req = indexedDB.open("chez-" + owner, 1);
        req.onsuccess = () => {
          const store = req.result
              .transaction("books", "readwrite")
              .objectStore("books"),
            get = store.get("book");
          get.onsuccess = () => {
            const book = get.result,
              first = book.recipes[0];
            book.recipes = Array.from({ length: 200 }, (_, i) => ({
              ...first,
              id: String(i + 1),
              deleted: false,
              pages: [],
              title:
                [
                  "Gravatinha ao pesto",
                  "Bolo de cenoura",
                  "Pão de queijo",
                  "Bolo de milho",
                  "Pudim de leite",
                  "Brownie",
                ][i] || "Receita " + (i + 1),
            }));
            store.put(book, "book");
          };
          store.transaction.oncomplete = () => {
            req.result.close();
            ok();
          };
          store.transaction.onerror = no;
        };
      }),
    owner,
  );
  await p.reload();
  await click("Livro");
  await p.getByText("200 receitas").waitFor();
  const bubble = p.getByLabel("Abrir Chef da casa");
  async function checkPosition() {
    await bubble.waitFor();
    const b = await bubble.boundingBox();
    const rows = await p
      .getByLabel(/^Ações de /)
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON()),
      );
    assert(rows.length > 0);
    assert(b.y > 530 && b.x > 280, JSON.stringify(b));
    assert(
      !rows.some(
        (r) => r.top < b.y + b.height && r.bottom > b.y && r.right > b.x,
      ),
      JSON.stringify([b, rows.filter((r) => Math.abs(r.y - b.y) < 90)]),
    );
  }
  await checkPosition();
  await snap("livro16");
  const second = p.getByLabel("Ações de Bolo de cenoura");
  const before = await second.boundingBox();
  await second.click();
  await snap("menu16");
  assert.equal(await p.getByText("Editar", { exact: true }).count(), 1);
  await p.getByLabel("Fechar menu").click();
  assert.deepEqual(await second.boundingBox(), before);
  await actions();
  await p.getByLabel("Fechar ações").click();
  const search = p.getByLabel("Buscar receita");
  await search.pressSequentially("cenoura", { delay: 50 });
  await p.getByText("1 receita", { exact: true }).waitFor();
  assert.equal(await p.getByText("Editar", { exact: true }).count(), 0);
  await p.getByLabel("Limpar", { exact: true }).click();
  await p.getByText("200 receitas").waitFor();
  await p.mouse.move(200, 480);
  await checkPosition();
  for (const dy of [46, 65, 203, 290]) {
    await p.mouse.wheel(0, dy);
    await bubble.waitFor({ state: "hidden", timeout: 1250 });
    await checkPosition();
  }
  console.log("OK • Chef some durante a rolagem e retorna sem cobrir ações");
  for (
    let i = 0;
    i < 28 && !(await p.getByLabel("Ações de Receita 200").isVisible());
    i++
  ) {
    await p.mouse.wheel(0, 1100);
    await p.waitForTimeout(160);
  }
  await p.getByLabel("Ações de Receita 200").click();
  await click("Editar");
  assert.equal(
    await p.getByLabel("Nome da receita").inputValue(),
    "Receita 200",
  );
  console.log("OK • 200 receitas, menu exclusivo, edição da última receita");
  console.log(
    "OK • perfil, Brigade, convites, duas cozinhas, publicação, favoritos, edição, isolamento",
  );
} catch (e) {
  console.log(
    e.stack.slice(0, 450),
    (await p.locator("body").innerText()).slice(0, 600),
  );
  process.exitCode = 1;
} finally {
  await b.close();
}
