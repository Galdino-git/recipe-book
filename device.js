import * as Picker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as Document from "expo-document-picker";
import { rotatingStore } from "./rotating";
import { requireOptionalNativeModule } from "expo";
let store;
export function selectBook(id) {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw Error("Conta inválida");
  store = rotatingStore(
    ["a", "b"].map(
      (s) => new File(Paths.document, "chez-" + id + "-" + s + ".json"),
    ),
  );
}
export const load = () => store.load(),
  save = (x) => store.save(x),
  previous = () => store.previous();
export const passkey = async (register, options) =>
  JSON.parse(await ocr.passkey(register, JSON.stringify(options)));
const ocr = requireOptionalNativeModule("MesaOcr");
export async function supportsPasskey() {
  return !!ocr?.passkey;
}
export const scan = ocr ? (uri) => ocr.read(uri) : null;
export async function pick(camera) {
  if (camera && !(await Picker.requestCameraPermissionsAsync()).granted)
    throw Error();
  const r = await (
    camera ? Picker.launchCameraAsync : Picker.launchImageLibraryAsync
  )({ base64: true, quality: 0.6, mediaTypes: ["images"] });
  return r.canceled ? null : "data:image/jpeg;base64," + r.assets[0].base64;
}
export async function backup(data) {
  const out = new File(Paths.cache, "a-mesa.json");
  await out.write(JSON.stringify(data));
  await Sharing.shareAsync(out.uri);
}
export async function restore() {
  const r = await Document.getDocumentAsync({ type: "application/json" });
  return r.canceled ? null : JSON.parse(await new File(r.assets[0].uri).text());
}
