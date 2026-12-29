const fs = require("node:fs"),
  path = require("node:path");
const base = process.argv[2] || "dist";
let html = fs
  .readFileSync(path.join(base, "index.html"), "utf8")
  .replace('lang="en"', 'lang="pt-BR"');
html = html.replace(/<script src="\/([^"]+)" defer><\/script>/, (_, file) => {
  let js = fs.readFileSync(path.join(base, file), "utf8");
  js = js.replace(
    /"(\/assets\/[^"]+\.(jpg|ttf))"/g,
    (_, src, ext) =>
      '"data:' +
      (ext === "jpg" ? "image/jpeg" : "font/ttf") +
      ";base64," +
      fs.readFileSync(path.join(base, src), "base64") +
      '"',
  );
  return "<script>" + js.replace(/<\/script/gi, "<\\/script") + "</script>";
});
fs.writeFileSync("A-Mesa.html", html);
