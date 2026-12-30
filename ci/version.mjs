import fs from "node:fs";
const config = JSON.parse(fs.readFileSync("app.json"));
const code = 15 + Number(process.env.GITHUB_RUN_NUMBER);
if (!Number.isSafeInteger(code) || code <= 15)
  throw Error("Número de execução inválido");
const version = config.expo.version + "." + code;
config.expo.android.versionCode = code;
config.expo.version = version;
fs.writeFileSync("app.json", JSON.stringify(config));
fs.appendFileSync(
  process.env.GITHUB_ENV,
  "VERSION_CODE=" + code + "\nVERSION_NAME=" + version + "\n",
);
