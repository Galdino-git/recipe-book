import {
  startRegistration,
  startAuthentication,
} from "@simplewebauthn/browser";
export const passkey = (register, optionsJSON) =>
  (register ? startRegistration : startAuthentication)({ optionsJSON });
export async function supportsPasskey() {
  return !!(
    window.isSecureContext &&
    (await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.())
  );
}
let database;
export function selectBook(id) {
  database = "chez-" + id;
}
function access(value, key = "book") {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("books");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("books", value ? "readwrite" : "readonly"),
        store = tx.objectStore("books"),
        req = store.get(key);
      if (value)
        req.onsuccess = () => {
          if (req.result) store.put(req.result, "previous");
          store.put(value, "book");
        };
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onabort = () => reject(tx.error);
    };
  });
}
export const load = () => access(),
  previous = () => access(null, "previous"),
  save = access;
export function pick(camera) {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (camera) input.setAttribute("capture", "environment");
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try {
        if (!input.files[0]) return resolve(null);
        const img = new Image();
        img.src = URL.createObjectURL(input.files[0]);
        await img.decode();
        URL.revokeObjectURL(img.src);
        const canvas = document.createElement("canvas"),
          ratio = Math.min(1, 1800 / Math.max(img.width, img.height));
        canvas.width = img.width * ratio;
        canvas.height = img.height * ratio;
        canvas
          .getContext("2d")
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      } catch (e) {
        reject(e);
      }
    };
    input.click();
  });
}
export async function scan(uri) {
  const base = location.origin + "/ocr/";
  if (!window.Tesseract)
    await new Promise((ok, fail) => {
      const script = document.createElement("script");
      script.src = base + "tesseract.min.js";
      script.onload = ok;
      script.onerror = fail;
      document.head.append(script);
    });
  const worker = await window.Tesseract.createWorker("por", 1, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base,
    workerBlobURL: false,
  });
  try {
    return (await worker.recognize(uri)).data.text;
  } finally {
    await worker.terminate();
  }
}
export function backup(book) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(book)], { type: "application/json" }),
  );
  a.download = "a-mesa.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function restore() {
  return new Promise((ok, fail) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".json,application/json";
    i.oncancel = () => ok(null);
    i.onchange = async () => {
      try {
        ok(JSON.parse(await i.files[0].text()));
      } catch (e) {
        fail(e);
      }
    };
    i.click();
  });
}
