export function downloadRecipe(r) {
  const esc = (s) =>
    String(s || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const list = (s, tag) =>
    "<" +
    tag +
    ">" +
    s
      .split("\n")
      .filter(Boolean)
      .map((x) => "<li>" + esc(x) + "</li>")
      .join("") +
    "</" +
    tag +
    ">";
  const history = r.origin
    ? "<p>Receita original • " +
      esc(r.origin.title) +
      "</p><p>Compartilhada por " +
      esc(r.origin.chain.map((x) => x.name).join(" → ")) +
      "</p><small>" +
      esc(r.origin.root) +
      "</small>"
    : "";
  const html =
    '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(r.title) +
    "</title><style>body{max-width:640px;margin:auto;padding:24px;font:19px/1.55 Georgia;color:#312c24;background:#fffbf3}h1,h2{line-height:1.12;color:#963b23}img{width:100%;border-radius:18px}li{margin-bottom:10px}small{overflow-wrap:anywhere}</style><b>À Mesa</b><h1>" +
    esc(r.title) +
    "</h1>Receita de " +
    esc(r.author) +
    history +
    (r.photo &&
    /^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(r.photo)
      ? '<img src="' + r.photo + '">'
      : "") +
    "<p>" +
    [r.time && esc(r.time) + " min", r.servings && esc(r.servings) + " porções"]
      .filter(Boolean)
      .join(" · ") +
    "</p><h2>Ingredientes</h2>" +
    list(r.ingredients, "ul") +
    "<h2>Preparo</h2>" +
    list(r.steps, "ol") +
    "</html>";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  a.download = r.title.replace(/[^\p{L}\d ]/gu, "").slice(0, 70) + ".html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
if (
  window.isSecureContext &&
  location.protocol !== "file:" &&
  navigator.serviceWorker
)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
