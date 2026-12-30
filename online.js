import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
export const server =
  Platform.OS === "web"
    ? /^https?:$/.test(location.protocol)
      ? location.origin
      : ""
    : process.env.EXPO_PUBLIC_MESA_URL;
const legacy = "https://a-mesa-familia.discord-scheduler.workers.dev";
const primary = "https://chez-nous.discord-scheduler.workers.dev";
export const shareOrigin = server === legacy ? primary : server;
// Android updates reuse the same session and passkey namespace.
export const accountOrigin =
  Platform.OS === "android" && server === primary ? legacy : server;
const key = "chez-session:" + accountOrigin;
export const session = {
  read: async () => JSON.parse(await AsyncStorage.getItem(key)),
  write: (user) =>
    user
      ? AsyncStorage.setItem(key, JSON.stringify(user))
      : AsyncStorage.removeItem(key),
};
export async function call(action, data = {}, token = "") {
  if (!server)
    throw Error("Abra o aplicativo pelo endereço da família para se conectar.");
  if (action === "account" && !server.startsWith("https://"))
    throw Error("Para entrar, abra o Chez Nous pelo endereço seguro.");
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    action === "inviteEmail"
      ? 30000
      : action === "kitchen" && ["check", "room", "read"].includes(data.op)
        ? 7000
        : action === "chef"
          ? 155000
          : action === "manuscript"
            ? 90000
            : action === "openai"
              ? 50000
              : 15000,
  );
  try {
    const endpoint =
      action === "account" && ["options", "verify"].includes(data.op)
        ? accountOrigin
        : server;
    const res = await fetch(endpoint + "/api/" + action, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify(data),
      signal: controller.signal,
    });
    const json = await res.json();
    if (!res.ok)
      throw Object.assign(Error(json.error), {
        known: true,
        status: res.status,
      });
    return json;
  } catch (e) {
    throw e.known
      ? e
      : Error("Servidor indisponível. Seu livro local continua disponível.");
  } finally {
    clearTimeout(timeout);
  }
}
export function payload(r) {
  const {
    title,
    author,
    section,
    tags,
    time,
    servings,
    ingredients,
    steps,
    cover,
    photo,
  } = r;
  return {
    localId: r.id,
    parent: r.origin?.chain.at(-1).id,
    recipe: {
      title,
      author,
      section,
      tags,
      time,
      servings,
      ingredients,
      steps,
      cover,
      photo,
    },
  };
}
