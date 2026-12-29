// Recovery and invitation messages use the same dedicated Gmail account.
export function mailReady(env) {
  return (
    /^[a-z0-9.]+@gmail\.com$/i.test(env.RECOVERY_FROM || "") &&
    /^[a-z]{16}$/i.test((env.GMAIL_APP_PASSWORD || "").replace(/\s/g, ""))
  );
}

function buildMessage(from, to, link, kind, detail) {
  const target = new URL(link);
  const patterns = {
    recovery: /^\/inicio#redefinir\/[\w-]{43}$/,
    registration: /^\/cadastro#cadastro\/[\w-]{43}$/,
    kitchen: /^\/convite#[a-f0-9]{48}$/,
  };
  if (
    target.protocol !== "https:" ||
    !patterns[kind]?.test(link.slice(target.origin.length))
  )
    throw Error("Invalid recovery link");
  const boundary = "chez-" + crypto.randomUUID();
  function part(type, content) {
    const encoded = btoa(
      String.fromCharCode(...new TextEncoder().encode(content)),
    );
    return [
      "--" + boundary,
      "Content-Type: text/" + type + "; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      ...encoded.match(/.{1,76}/g),
    ];
  }
  const [subject, intro, action, validity, safety] =
    kind === "registration"
      ? [
          "Convite para criar sua conta",
          "Você recebeu um convite para criar seu livro de receitas no Chez Nous.",
          "Criar minha conta",
          "Este convite é de uso único e vale até " +
            detail +
            " (horário de Brasília). Cada cozinha tem seu próprio convite.",
          "Guarde o link para você. Se não reconhecer o convite, ignore esta mensagem.",
        ]
      : kind === "kitchen"
        ? [
            "Convite para uma cozinha",
            "Você recebeu um convite para participar da cozinha “" +
              detail +
              "” no Chez Nous.",
            "Abrir convite",
            "Entre com uma conta existente para participar como Commis. Se ainda não tem conta, peça um convite de cadastro ao administrador.",
            "Este link pode ser usado enquanto estiver ativo. Não o encaminhe.",
          ]
        : [
            "Pedido de nova senha",
            "Recebemos um pedido para redefinir a senha da sua conta no Chez Nous, seu livro de receitas.",
            "Criar nova senha",
            "O link vale por uma hora e só pode ser usado uma vez.",
            "Se você não fez esse pedido, ignore este e-mail. Sua senha continuará a mesma.",
          ];
  const plain = [
    "Chez Nous",
    "",
    intro,
    "",
    action,
    "",
    link,
    "",
    validity,
    safety,
  ].join("\r\n");
  const html = `<!doctype html><html lang="pt-BR"><body style="font:16px/1.55 Arial,sans-serif;color:#312c24">
  <div style="max-width:520px;margin:auto;padding:20px">
  <h1 style="font: bold 26px Georgia,serif;color:#405c46">Chez Nous</h1>
  <p>${intro.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</p>
  <p style="margin:26px 0"><a href="${link}" style="display:inline-block;background:#ac4427;color:white;font-weight:bold;padding:12px 18px;border-radius:10px;text-decoration:none">${action}</a></p>
  <p>${validity}</p><p>${safety}</p></div></body></html>`;
  return [
    "From: Chez Nous <" + from + ">",
    "To: " + to,
    "Date: " + new Date().toUTCString(),
    "Message-ID: <" + crypto.randomUUID() + "@" + target.hostname + ">",
    "Subject: Chez Nous - " + subject,
    "Auto-Submitted: auto-generated",
    "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="' + boundary + '"',
    "",
    ...part("plain", plain),
    ...part("html", html),
    "--" + boundary + "--",
    ".",
  ].join("\r\n");
}

export async function sendRecovery(env, to, link, transport) {
  return sendMail(env, to, link, transport, "recovery");
}
export function validRecipient(to) {
  return (
    typeof to === "string" &&
    to.length <= 254 &&
    !to.includes("..") &&
    /^[a-z0-9_+%'-][a-z0-9._+%'-]{0,63}(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(
      to,
    )
  );
}
export async function sendMail(env, to, link, transport, kind, detail) {
  if (!mailReady(env) || !validRecipient(to)) throw Error("Invalid address");
  const message = buildMessage(env.RECOVERY_FROM, to, link, kind, detail);
  const connect = transport || (await import("cloudflare:sockets")).connect;
  const socket = connect(
    { hostname: "smtp.gmail.com", port: 465 },
    { secureTransport: "on" },
  );
  const timeout = setTimeout(() => socket.close().catch(() => {}), 20000);
  const reader = socket.readable.getReader(),
    writer = socket.writable.getWriter();
  const decoder = new TextDecoder(),
    encoder = new TextEncoder();
  let pending = "";
  async function exchange(line, expected) {
    if (line !== null) await writer.write(encoder.encode(line + "\r\n"));
    for (;;) {
      while (!pending.includes("\r\n")) {
        const { done, value } = await reader.read();
        if (done || pending.length > 8192) throw Error("SMTP interrupted");
        pending += decoder.decode(value, { stream: true });
      }
      const end = pending.indexOf("\r\n"),
        reply = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (!reply.startsWith(String(expected))) throw Error("SMTP rejected");
      if (reply[3] !== "-") return;
    }
  }
  const from = env.RECOVERY_FROM;
  try {
    await exchange(null, 220);
    await exchange("EHLO " + new URL(link).hostname, 250);
    await exchange(
      "AUTH PLAIN " +
        btoa("\0" + from + "\0" + env.GMAIL_APP_PASSWORD.replace(/\s/g, "")),
      235,
    );
    await exchange("MAIL FROM:<" + from + ">", 250);
    await exchange("RCPT TO:<" + to + ">", 250);
    await exchange("DATA", 354);
    await exchange(message, 250);
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
    writer.releaseLock();
    await socket.close().catch(() => {});
  }
}
