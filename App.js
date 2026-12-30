import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  FlatList,
  useWindowDimensions,
  TextInput,
  Image,
  Platform,
  Linking,
  AppState,
  Switch,
  Share,
  BackHandler,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Feather from "@expo/vector-icons/Feather";
import { initial, covers, lines, blank, norm, split, transcribe } from "./book";
import {
  selectBook,
  passkey,
  supportsPasskey,
  load,
  save,
  pick,
  scan,
  backup,
  restore,
  previous,
} from "./device";
import { session, call, payload, shareOrigin, accountOrigin } from "./online";
import { downloadRecipe } from "./offline";
import { suggestions } from "./suggest";
const ink = "#312c24",
  rust = "#ac4427",
  paper = "#fffbf3",
  sage = "#405c46",
  muted = "#766e63",
  line = "#e9dfcf",
  cream = "#f5eddf",
  serif = Platform.select({
    ios: "Georgia",
    web: "Georgia, serif",
    default: "serif",
  });
const row = { flexDirection: "row", alignItems: "center", gap: 10 },
  between = { ...row, justifyContent: "space-between" },
  card = {
    backgroundColor: "#fffefa",
    borderRadius: 20,
    borderColor: line,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  };
const T = ({
  children,
  size = 16,
  color = ink,
  bold,
  book,
  style,
  ...props
}) => (
  <Text
    {...props}
    style={[
      {
        fontSize: size,
        color,
        fontFamily: book ? serif : undefined,
        fontWeight: bold ? "700" : "400",
      },
      style,
    ]}
  >
    {children}
  </Text>
);
const I = ({ n, c = ink, s = 20 }) => <Feather name={n} size={s} color={c} />;
const B = ({ children, action, style, label, selected, disabled = false }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    accessibilityState={{ selected, disabled }}
    disabled={disabled}
    onPress={action}
    style={({ pressed }) => [
      style,
      { opacity: disabled ? 0.45 : pressed ? 0.68 : 1 },
    ]}
  >
    {children}
  </Pressable>
);
const Btn = ({ label, action, icon, light, disabled, style }) => (
  <B
    action={action}
    disabled={disabled}
    style={[
      {
        ...row,
        justifyContent: "center",
        backgroundColor: light ? cream : rust,
        paddingHorizontal: 15,
        minHeight: 49,
        borderRadius: 16,
      },
      style,
    ]}
  >
    {icon && <I n={icon} c={light ? rust : "white"} />}
    <T size={15} bold color={light ? rust : "white"}>
      {label}
    </T>
  </B>
);
const Circle = ({ icon, action, label, on }) => (
  <B
    action={action}
    label={label}
    style={{
      backgroundColor: on ? rust : paper,
      width: 48,
      height: 48,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <I n={icon} c={on ? "white" : ink} />
  </B>
);
const Field = ({
  label,
  trailing,
  value,
  onChangeText,
  multi,
  compact,
  placeholder,
  ...props
}) => (
  <View
    style={{
      gap: 7,
      minWidth: 0,
      flex: compact ? 1 : undefined,
      flexShrink: compact ? 1 : 0,
    }}
  >
    <T size={14} bold>
      {label}
    </T>
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={muted}
      multiline={multi}
      textAlignVertical={multi ? "top" : "center"}
      style={{
        color: ink,
        fontSize: 16,
        minHeight: multi ? 130 : 49,
        lineHeight: multi ? 23 : undefined,
        flexShrink: 0,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: line,
        padding: 13,
        ...(trailing ? { paddingRight: 52 } : {}),
        backgroundColor: "white",
      }}
      {...props}
    />
    {trailing}
  </View>
);
const Chips = ({ options, active, select }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={{ gap: 7 }}
  >
    {options.map((x) => (
      <B
        key={x}
        action={() => select(x)}
        style={{
          minHeight: 48,
          justifyContent: "center",
          backgroundColor: active === x ? sage : cream,
          borderRadius: 24,
          paddingHorizontal: 17,
          paddingVertical: 12,
        }}
      >
        <T bold size={14} color={active === x ? "white" : ink}>
          {x}
        </T>
      </B>
    ))}
  </ScrollView>
);
function Photo({ r, style }) {
  const src = r.photo
    ? { uri: r.photo }
    : covers[r.cover] || (r.pages[0] ? { uri: r.pages[0] } : null);
  return src ? (
    <Image source={src} style={[{ backgroundColor: sage }, style]} />
  ) : (
    <View
      style={[
        {
          backgroundColor: sage,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <I n="coffee" s={32} c={paper} />
    </View>
  );
}
const heading = (title, extra, act) => (
  <View style={between}>
    <T book bold size={25} style={{ flex: 1 }}>
      {title}
    </T>
    {extra && (
      <B action={act} style={{ minHeight: 48, justifyContent: "center" }}>
        <T color={rust} bold size={14}>
          {extra}
        </T>
      </B>
    )}
  </View>
);
const meta = (r) =>
  [r.time && r.time + " min", r.servings && r.servings + " porções"]
    .filter(Boolean)
    .join("   ·   ") || "Tempo livre";
const tabs = [
  ["home", "sun", "Hoje"],
  ["list", "book-open", "Livro"],
  ["family", "users", "Cozinhas"],
  ["chef", "message-circle", "Conversas"],
  ["profile", "user", "Perfil"],
];
export default function App() {
  return (
    <SafeAreaProvider>
      <Gate />
    </SafeAreaProvider>
  );
}
function useListChef(active) {
  const nav = useRef(null),
    buttons = useRef(new Map()),
    timer = useRef(),
    generation = useRef(0);
  const [bottom, place] = useState(null);
  function schedule() {
    if (!active) return;
    const version = ++generation.current;
    clearTimeout(timer.current);
    place(null);
    timer.current = setTimeout(() => {
      const measure = (node) =>
        new Promise((resolve) => {
          if (!node?.measureInWindow) return resolve(null);
          const fallback = setTimeout(() => resolve(null), 150);
          node.measureInWindow((x, y, w, h) => {
            clearTimeout(fallback);
            resolve(h > 0 ? { y, h } : null);
          });
        });
      const nodes = Array.from(buttons.current.values());
      Promise.all([measure(nav.current), ...nodes.map(measure)]).then(
        ([bar, ...rows]) => {
          if (version !== generation.current || !bar) return;
          // Fit the 48-point launcher between the visible 48-point action targets.
          let end = bar.y - 8;
          for (const box of rows.filter(Boolean).sort((a, b) => b.y - a.y)) {
            if (box.y < end + 2 && box.y + box.h > end - 50) end = box.y - 2;
          }
          place(bar.h + bar.y - end);
        },
      );
    }, 350);
  }
  useEffect(() => {
    if (active) schedule();
    return () => {
      clearTimeout(timer.current);
      generation.current++;
    };
  }, [active]);
  return { nav, buttons, schedule, bottom };
}
const RecipeGap = () => <View style={{ height: 21 }} />;
function PageReview({ reading, draft, apply, close }) {
  const { recipes } = reading;
  const multiple = recipes.length > 1;
  const [chosen, choose] = useState(multiple ? [] : [0]);
  const selected = recipes.filter((_, i) => chosen.includes(i));
  const hasText = !!(draft.ingredients || draft.steps);
  return (
    <View style={card}>
      {multiple && (
        <>
          <T book bold size={21}>
            Quais receitas deseja cadastrar?
          </T>
          <T color={muted} size={14}>
            Cada seleção vira uma ficha separada.
            {draft.id ? " A primeira atualiza a receita aberta." : ""}
          </T>
        </>
      )}
      {recipes.map((r, i) => {
        const on = chosen.includes(i);
        const title = r.title || "Receita " + (i + 1);
        return (
          <View
            key={i}
            style={{
              gap: 8,
              borderTopWidth: i ? 1 : 0,
              borderColor: line,
              paddingTop: i ? 12 : 0,
            }}
          >
            {multiple ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={title}
                accessibilityState={{ checked: on }}
                aria-checked={on}
                onPress={() =>
                  choose(on ? chosen.filter((n) => n !== i) : [...chosen, i])
                }
                style={{
                  ...row,
                  minHeight: 50,
                  padding: 10,
                  borderRadius: 12,
                  backgroundColor: on ? "#e7efe3" : cream,
                }}
              >
                <I n={on ? "check-square" : "square"} c={sage} />
                <T bold style={{ flex: 1 }}>
                  {title}
                </T>
              </Pressable>
            ) : (
              <T bold>{title}</T>
            )}
            {!!r.ingredients && <T>{r.ingredients}</T>}
            {!!r.steps && <T>{r.steps}</T>}
            {!!r.warning && <T color={rust}>{r.warning}</T>}
          </View>
        );
      })}
      <T size={14}>Confira as medidas e o preparo antes de salvar.</T>
      <Btn
        disabled={!selected.length}
        label={
          hasText
            ? "Substituir ingredientes e preparo"
            : multiple
              ? "Revisar seleção (" + selected.length + ")"
              : "Usar leitura"
        }
        action={() => apply(selected, false)}
      />
      {hasText && (
        <Btn
          light
          disabled={selected.length !== 1}
          label="Acrescentar à receita"
          action={() => apply(selected, true)}
        />
      )}
      <Btn light label="Descartar leitura" action={close} />
    </View>
  );
}
function ExtraRecipe({ r, index, change, remove }) {
  return (
    <View style={card}>
      <T book bold size={22}>
        Receita {index + 2}
      </T>
      {!!r.warning && <T color={rust}>{r.warning}</T>}
      {[
        ["title", "Nome da receita"],
        ["author", "Receita de"],
        ["section", "Seções"],
        ["tags", "Tags"],
        ["ingredients", "Ingredientes"],
        ["steps", "Modo de preparo"],
        ["note", "História e dicas"],
      ].map(([key, label]) => (
        <Field
          key={key}
          label={label}
          accessibilityLabel={label + " · receita " + (index + 2)}
          multi={["ingredients", "steps", "note"].includes(key)}
          value={r[key]}
          onChangeText={(v) => change(key, v)}
        />
      ))}
      <Btn light label="Retirar da seleção" action={remove} />
    </View>
  );
}
function Main({ identity, ticket, setTicket, exit }) {
  const [data, set] = useState(null),
    [screen, show] = useState("home"),
    [from, origin] = useState("home"),
    [id, choose] = useState(""),
    [draft, edit] = useState(blank),
    [q, query] = useState(""),
    [filter, select] = useState("Todas"),
    [expanded, expand] = useState(null),
    [step, jump] = useState(0),
    [checked, mark] = useState([]),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [ask, confirm] = useState(null),
    [page, zoom] = useState(""),
    [spot, feature] = useState(0);
  const scroll = useRef(),
    timer = useRef(),
    queue = useRef(Promise.resolve());
  function tell(m) {
    clearTimeout(timer.current);
    say(m);
    timer.current = setTimeout(() => say(""), 2800);
  }
  const [saveProblem, setSaveProblem] = useState(false);
  const [versions, setVersions] = useState([]),
    [quota, setQuota] = useState(null),
    [sync, setSync] = useState("");
  const [retry, setRetry] = useState(0);
  const initialReadFailed = useRef(false);
  function update(next, notice) {
    if (initialReadFailed.current)
      return tell("Leitura indisponível. Reabra o app antes de editar.");
    next = {
      ...next,
      changeId: Date.now() + "-" + Math.random().toString(36).slice(2),
    };
    set(next);
    queue.current = queue.current
      .then(() => save(next))
      .then(() => {
        setSaveProblem(false);
        if (notice) tell(notice);
      })
      .catch(() => {
        setSaveProblem(true);
        tell("Falha ao salvar. Faça uma cópia em Perfil.");
      });
  }
  useEffect(() => {
    (async () => {
      const local = await load();
      if (local && !valid(local)) throw Error();
      if (!local && identity.remote) {
        try {
          const remote = await call("pull", {}, identity.token);
          if (!valid(remote.book)) throw Error();
          await save(remote.book);
          set(remote.book);
          await remember({
            ...identity,
            revision: remote.revision,
            saved: remote.book.changeId,
          });
          return;
        } catch {
          tell("Confira a cópia na nuvem em Perfil antes de editar.");
        }
      }
      set(local || { ...initial, name: identity.name, recipes: [] });
    })().catch(() => {
      initialReadFailed.current = true;
      setSaveProblem(true);
      set({ ...initial, name: identity.name, recipes: [] });
      tell("Falha ao ler o armazenamento.");
    });
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    confirm(null);
  }, [screen, id]);
  useEffect(() => {
    expand(null);
  }, [screen, filter, q]);
  const [bookSize, rememberBookSize] = useState(null);
  const familyReturn = useRef("home"),
    kitchenBack = useRef(null),
    detailMenu = useRef(false);
  const { width, height } = useWindowDimensions(),
    rail = width >= 600,
    wide = width >= 840 && height >= 480,
    short = height < 480;
  function back() {
    if (page) return zoom("");
    if (ask) return confirm(null);
    if (sharing) {
      if (!shareLock.current) setSharing(null);
      return;
    }
    if (chat.overlay) return chat.popup(false);
    if (screen === "thread") return show("chef");
    if (expanded !== null) {
      expand(null);
      return;
    }
    if (busy || (working && screen !== "chef")) return;
    if (screen === "family") {
      if (!kitchenBack.current?.()) show(familyReturn.current);
      return;
    }
    if (
      screen === "add" &&
      (extras.length > 0 ||
        JSON.stringify(draft) !== JSON.stringify(draft.id ? current : blank))
    )
      return confirm([
        "Descartar alterações?",
        () => show(draft.id ? editSource.current : from),
        "Descartar",
      ]);
    show(
      {
        cook: "detail",
        detail: from,
        add: draft.id ? editSource.current : from,
      }[screen] || "home",
    );
  }
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "home" && !ask && !chat.overlay) return false;
      back();
      return true;
    });
    return () => h.remove();
  });

  const [user, login] = useState(identity),
    [sharing, setSharing] = useState(null),
    [inside, setInside] = useState(false),
    [problem, error] = useState(""),
    [working, workingSet] = useState(false),
    [request, askChef] = useState("");
  const shareLock = useRef(false),
    editSource = useRef("detail");
  const lock = useRef(false);

  const api = (action, body) => call(action, body, user?.token);
  const chat = useChef(identity, api, setQuota, tell, confirm);
  const [reading, setReading] = useState(null),
    [extras, setExtras] = useState([]),
    [caution, setCaution] = useState("");
  const consent = useRef(false);
  useEffect(() => {
    let active = true;
    setQuota(null);
    if (
      (["chef", "profile", "thread"].includes(screen) || chat.overlay) &&
      user
    )
      call("quota", {}, user.token)
        .then((value) => {
          if (active) setQuota(value);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [screen, user, chat.overlay]);
  useEffect(() => {
    let active = true;
    if (screen === "profile" && user)
      call("history", {}, user.token)
        .then((v) => {
          if (!active) return;
          setVersions(v.versions);
          if (v.warning)
            error(
              "A cópia diária do servidor falhou. Guarde também uma exportação.",
            );
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [screen, user]);
  useEffect(() => {
    if (
      !user?.auto ||
      !data ||
      saveProblem ||
      !data.changeId ||
      user.saved === data.changeId ||
      user.revision == null
    )
      return;
    const timer = setTimeout(async () => {
      if (lock.current) {
        setRetry((n) => n + 1);
        return;
      }
      lock.current = true;
      try {
        await queue.current;
        const v = await api("push", { book: data, revision: user.revision });
        await remember({ ...user, saved: data.changeId, revision: v.revision });
        setSync("");
      } catch (e) {
        setSync("Envio pendente. " + e.message);
      } finally {
        lock.current = false;
      }
    }, 2500);
    const again = setInterval(() => setRetry((n) => n + 1), 60000);
    return () => {
      clearTimeout(timer);
      clearInterval(again);
    };
  }, [user, data, retry, saveProblem]);
  useEffect(() => {
    if (screen !== "family") setInside(false);
  }, [screen, user]);
  useEffect(() => {
    if (ticket) show((prev) => (prev === "add" ? prev : "family"));
  }, [ticket]);
  const logout = () =>
    confirm([
      "Sair neste aparelho? Seu livro pessoal ficará separado das outras contas.",
      () =>
        job(async () => {
          await queue.current;
          await api("account", { op: "logout" }).catch(() => {});
          await session.write(null);
          exit();
        }),
      "Sair",
    ]);
  async function job(fn) {
    if (lock.current) return;
    lock.current = true;
    workingSet(true);
    error("");
    try {
      await fn();
    } catch (e) {
      error(e.message);
      tell(e.message);
    } finally {
      workingSet(false);
      lock.current = false;
    }
  }
  async function remember(u) {
    await session.write(u);
    if (u?.token !== user?.token) {
      setVersions([]);
      setSync("");
    }
    login(u);
  }
  async function recover(n, account = user) {
    const { book, revision } = await call(
      "pull",
      { revision: n },
      account.token,
    );
    if (!book || !valid(book)) throw Error("Nenhuma cópia válida encontrada.");
    confirm([
      "Recuperar a versão " +
        revision +
        " com " +
        book.recipes.length +
        " receitas, incluindo a lixeira? Ela substituirá o livro local e pausará o envio automático.",
      () =>
        job(async () => {
          await queue.current;
          await remember({
            ...account,
            auto: false,
            revision: n == null ? revision : null,
            saved: book.changeId,
          });
          await save(book);
          initialReadFailed.current = false;
          setSaveProblem(false);
          set(book);
          setSync("");
          tell("Livro recuperado.");
        }),
      "Restaurar",
    ]);
  }
  function family() {
    if (screen !== "family") familyReturn.current = screen;
    setSharing(null);
    show("family");
    error("");
  }
  function publish(r) {
    say("");
    setSharing(r);
  }
  function history(r) {
    if (!r.origin) return null;
    return (
      <View style={{ ...card, backgroundColor: "#eef1e7", gap: 6 }}>
        <T bold color={sage}>
          Receita original de {r.origin.author}
        </T>
        <T size={15}>{r.origin.title}</T>
        <T size={14} color={muted}>
          Compartilhada por {r.origin.chain.map((c) => c.name).join(" → ")}
        </T>
        {!!r.clonedFrom && (
          <T size={13} color={sage}>
            Cópia local · Suas alterações ficam no seu livro.
          </T>
        )}
      </View>
    );
  }
  const launcher = useListChef(screen === "list");
  if (!data) return <T>Chez Nous…</T>;
  const all = data.recipes,
    recipes = all.filter((x) => !x.deleted),
    current = all.find((x) => x.id === id),
    hero = recipes[spot % recipes.length],
    sections = [...new Set(recipes.flatMap((r) => split(r.section)))],
    results = recipes.filter(
      (r) =>
        (filter === "Todas" ||
          (filter === "Favoritas"
            ? r.fav
            : split(r.section).includes(filter))) &&
        norm(q)
          .split(/\s+/)
          .every((word) =>
            norm(
              [r.title, r.author, r.ingredients, r.tags, r.section].join(" "),
            ).includes(word),
          ),
    );
  function change(r, patch) {
    update({
      ...data,
      recipes: all.map((x) => (x.id === r.id ? { ...x, ...patch } : x)),
    });
  }
  function open(r, inBook) {
    choose(r.id);
    origin(inBook ? "list" : screen);
    mark([]);
    show("detail");
  }
  function list(f = "Todas", search = "") {
    select(f);
    query(search);
    show("list");
  }
  function add(r, source = screen) {
    editSource.current = source;
    setExtras([]);
    setCaution("");
    setReading(null);
    edit(r || { ...blank });
    if (!r) origin(source);
    show("add");
  }
  function submit() {
    if (reading) return tell("Revise ou descarte a leitura antes de salvar.");
    if (extras.some((x) => !x.title.trim()))
      return tell("Dê um nome a cada receita.");
    if (!draft.title.trim()) return tell("Dê um nome à receita.");
    const r = {
      ...draft,
      title: draft.title.trim(),
      id: draft.id || String(Date.now()),
    };
    if (draft.origin) r.author = draft.origin.author;
    const added = extras.map(({ warning, ...x }, i) => ({
      ...x,
      title: x.title.trim(),
      id: r.id + "-" + Date.now() + "-" + i,
    }));
    update(
      {
        ...data,
        recipes: draft.id
          ? [...added, ...all.map((x) => (x.id === r.id ? r : x))]
          : [r, ...added, ...all],
      },
      added.length
        ? added.length + 1 + " receitas salvas no meu livro."
        : "Receita salva no meu livro.",
    );
    setExtras([]);
    choose(r.id);
    mark([]);
    if (added.length) list();
    else show("detail");
  }
  const patch = (p) => edit((d) => ({ ...d, ...p }));
  async function photo(camera, cover) {
    try {
      const uri = await pick(camera);
      if (uri) patch(cover ? { photo: uri } : { pages: [...draft.pages, uri] });
    } catch {
      tell("Não consegui abrir a foto. Tente escolher na galeria.");
    }
  }
  async function read() {
    setReading(null);
    wait(true);
    try {
      let text = "";
      for (const [i, uri] of draft.pages.entries()) {
        const pageText = await scan(uri);
        if (!pageText.trim())
          throw Error(
            "Página " +
              (i + 1) +
              " ilegível. O texto pode ser preenchido à mão.",
          );
        text += "\n" + pageText;
      }
      if (!text.trim()) throw Error();
      const t = transcribe(text);
      if (
        !t.steps &&
        !t.title &&
        !/ingredientes/i.test(text) &&
        (text.match(/\b\d+\s*(?:g\b|ml|kg|ovos?|colher|xícara|lata)/gi) || [])
          .length < 2
      ) {
        tell("Leitura incerta. Se foi escrita à mão, toque em Ler manuscrito.");
        return;
      }
      patch({
        title: draft.title || t.title,
        ingredients: [draft.ingredients, t.ingredients]
          .filter(Boolean)
          .join("\n"),
        steps: [draft.steps, t.steps].filter(Boolean).join("\n"),
      });
      tell("Revise as medidas e o preparo antes de salvar.");
    } catch (e) {
      tell(
        e.message?.startsWith("Página ")
          ? e.message
          : "Não consegui ler. A foto continua disponível.",
      );
    } finally {
      wait(false);
    }
  }
  function applyReading(selected, append) {
    if (!selected.length) return;
    const [first, ...others] = selected;
    const combine = (k) =>
      [append && draft[k], first[k]].filter(Boolean).join("\n");
    patch({
      title: draft.title || first.title,
      ingredients: combine("ingredients"),
      steps: combine("steps"),
    });
    setCaution(first.warning);
    setExtras(
      others.map(({ title, ingredients, steps, warning }) => ({
        ...blank,
        title,
        ingredients,
        steps,
        warning,
        pages: [reading.photo],
      })),
    );
    setReading(null);
  }
  async function manuscript(photo) {
    wait(true);
    setReading(null);
    try {
      const result = await api("manuscript", { photo });
      setReading({ recipes: result.recipes || [result.recipe], photo });
    } catch (e) {
      tell(e.message);
    } finally {
      wait(false);
    }
  }
  const fav = (r) => (
    <Circle
      icon="heart"
      on={r.fav}
      label={r.fav ? "Desfavoritar" : "Favoritar"}
      action={() => change(r, { fav: !r.fav })}
    />
  );
  function removeRecipe(r) {
    confirm([
      "Remover “" + r.title + "” do seu livro?",
      () => {
        change(r, { deleted: true });
        if (screen === "detail" && current?.id === r.id) show(from);
        tell("Receita movida para a lixeira.");
      },
      "Mover para a lixeira",
      "Você pode restaurá-la no Perfil. As cópias nas cozinhas serão mantidas.",
    ]);
  }
  const listItem = (r) => (
    <View
      style={{ borderBottomWidth: 1, borderColor: line, paddingBottom: 12 }}
    >
      {item(r, true)}
    </View>
  );
  const menuRecipe =
    expanded === null
      ? null
      : detailMenu.current && screen === "detail"
        ? current
        : results.find((r) => r.id === expanded);

  function recipeMenu(r) {
    const inDetail =
      detailMenu.current && screen === "detail" && current?.id === r.id;
    const actions = [
      [
        "Editar",
        "edit-2",
        () => {
          if (!inDetail) {
            choose(r.id);
            origin("list");
          }
          add(r, inDetail ? "detail" : "list");
        },
      ],
      ...(!r.origin && !r.clonedFrom
        ? [["Compartilhar", "share-2", () => publish(r)]]
        : []),
      ...(inDetail
        ? [
            [
              "Conversar sobre a receita",
              "message-circle",
              () => chat.open(r),
              !chat.ready,
            ],
          ]
        : []),
      ...(inDetail && downloadRecipe
        ? [["Baixar ficha offline", "download", () => downloadRecipe(r)]]
        : []),
      ["Remover", "trash-2", () => removeRecipe(r)],
    ];
    return (
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: "#21190d72",
          justifyContent: "flex-end",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fechar ações"
          onPress={() => expand(null)}
          style={{ flex: 1 }}
        />
        <View
          accessibilityViewIsModal
          style={{
            width: "100%",
            maxWidth: 520,
            maxHeight: "92%",
            alignSelf: "center",
            backgroundColor: paper,
            padding: 20,
            gap: 14,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
          }}
        >
          <View style={between}>
            <T book bold numberOfLines={2} size={22} style={{ flex: 1 }}>
              {r.title}
            </T>
            <Circle label="Fechar menu" icon="x" action={() => expand(null)} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{
              backgroundColor: "white",
              borderRadius: 17,
              borderColor: line,
              borderWidth: 1,
              overflow: "hidden",
            }}
          >
            {actions.map(([label, icon, action, disabled], index) => (
              <B
                key={label}
                label={label}
                disabled={disabled}
                action={() => {
                  expand(null);
                  action();
                }}
                style={{
                  ...row,
                  gap: 14,
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  minHeight: 56,
                  borderTopColor: line,
                  borderTopWidth: index ? 1 : 0,
                }}
              >
                <I n={icon} c={label === "Remover" ? rust : sage} />
                <T
                  bold
                  style={{ flex: 1 }}
                  color={label === "Remover" ? rust : ink}
                >
                  {label}
                </T>
              </B>
            ))}
          </ScrollView>
        </View>
      </View>
    );
  }
  const item = (r, inBook) => (
    <View key={r.id} style={{ ...row, gap: 12 }}>
      <B
        selected={inBook === true && splitBook && r.id === id}
        style={{
          ...row,
          flex: 1,
          gap: 13,
          borderRadius: 15,
          backgroundColor:
            inBook === true && splitBook && r.id === id
              ? "#e9efe5"
              : "transparent",
        }}
        action={() => open(r, inBook === true)}
      >
        <Photo r={r} style={{ width: 68, height: 68, borderRadius: 15 }} />
        <View style={{ flex: 1, gap: 5 }}>
          <T numberOfLines={1} color={sage} size={12}>
            Pessoal
            {r.author || split(r.section)[0]
              ? " · " + (r.author || split(r.section)[0])
              : ""}
          </T>
          <T book bold size={19} numberOfLines={2}>
            {r.title}
          </T>
          <T size={13} color={muted}>
            {meta(r)}
          </T>
        </View>
      </B>
      {inBook === true ? (
        <Pressable
          accessibilityRole="button"
          ref={(node) => {
            if (node) launcher.buttons.current.set(r.id, node);
            else launcher.buttons.current.delete(r.id);
          }}
          accessibilityLabel={"Ações de " + r.title}
          aria-expanded={expanded === r.id}
          accessibilityState={{ expanded: expanded === r.id }}
          onPress={() => {
            detailMenu.current = false;
            expand(r.id);
          }}
          style={({ pressed }) => ({
            width: 48,
            height: 48,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor:
              expanded === r.id ? sage : pressed ? cream : "transparent",
          })}
        >
          <I n="more-horizontal" c={expanded === r.id ? "white" : ink} s={23} />
        </Pressable>
      ) : (
        fav(r)
      )}
    </View>
  );
  const field = (k, label, placeholder, multi = false, props = {}) => (
    <Field
      key={k}
      label={label}
      value={draft[k]}
      onChangeText={(v) => patch({ [k]: v })}
      placeholder={placeholder}
      multi={multi}
      {...props}
    />
  );
  const pages = (r) => (
    <ScrollView horizontal contentContainerStyle={{ gap: 12 }}>
      {r.pages.map((p, i) => (
        <View key={i} style={{ gap: 6 }}>
          <B action={() => zoom(p)}>
            <Image
              source={{ uri: p }}
              style={{ width: 110, height: 130, borderRadius: 12 }}
            />
          </B>
          {screen === "add" && (
            <B
              disabled={busy}
              action={() => {
                if (reading?.photo === p) setReading(null);
                patch({ pages: r.pages.filter((_, j) => i !== j) });
              }}
            >
              <T color={rust}>Remover</T>
            </B>
          )}
        </View>
      ))}
    </ScrollView>
  );
  const steps = current ? lines(current.steps) : [];
  const splitBook = wide && from === "list" && screen === "detail";
  const visibleBook = screen === "list" || splitBook;
  const keepBook =
    visibleBook ||
    (from === "list" && ["detail", "cook", "add"].includes(screen));
  const selectedTab = splitBook ? "list" : screen;
  const main =
    tabs.some(([k]) => k === selectedTab) && !(screen === "family" && inside);
  const blocked = !!(menuRecipe || sharing || chat.overlay || ask || page);
  const fab =
    chat.ready && !blocked && ["list", "home", "detail"].includes(screen);
  const bookFab = screen === "list" && !wide && !msg;
  const chefButton = chat.ready ? (
    <Circle
      icon="message-circle"
      label="Abrir Chef da casa"
      action={() => chat.open()}
    />
  ) : null;
  const bar = (
    <View style={between}>
      <Circle icon="arrow-left" label="Voltar" action={back} />
      <T bold>
        {screen === "add"
          ? draft.id
            ? "Editar receita"
            : "Nova receita"
          : screen === "cook"
            ? "Modo de preparo"
            : "Receita"}
      </T>
      {screen === "detail" ? (
        <View style={{ ...row, gap: 0 }}>
          {fav(current)}
          <Circle
            icon="more-horizontal"
            label={
              splitBook ? "Mais ações da receita" : "Ações de " + current.title
            }
            action={() => {
              detailMenu.current = true;
              expand(current.id);
            }}
          />
        </View>
      ) : screen === "add" ? (
        chefButton
      ) : (
        <View style={{ width: 48 }} />
      )}
    </View>
  );
  const content = (view = screen) => {
    switch (view) {
      case "chef":
        return (
          <>
            {heading("Conversas")}
            <Btn
              icon="plus"
              disabled={!chat.ready}
              label="Nova conversa"
              action={() => {
                chat.start();
                show("thread");
              }}
            />
            {chat.threads
              .filter((t) => t.messages.length || t.draft || t.recipeId)
              .map((t) => (
                <View key={t.id} style={{ ...card, ...row, padding: 13 }}>
                  <B
                    style={{ flex: 1, gap: 5 }}
                    action={() => {
                      chat.select(t.id);
                      show("thread");
                    }}
                  >
                    <T bold>
                      {t.title || t.draft.slice(0, 64) || "Conversa sem título"}
                    </T>
                    <T size={14} color={muted}>
                      {t.messages.length
                        ? t.messages[t.messages.length - 1].text.slice(0, 72)
                        : "Rascunho"}
                    </T>
                  </B>
                  {chat.pending !== t.id && (
                    <Circle
                      label="Excluir conversa"
                      icon="trash-2"
                      action={() => chat.remove(t.id)}
                    />
                  )}
                </View>
              ))}
            <T color={muted} size={13}>
              As conversas ficam neste aparelho, na sua conta.
            </T>
            {recipes.length > 0 && (
              <>
                {heading("Buscar no meu livro")}
                <Field
                  label="O que você tem em casa?"
                  value={request}
                  onChangeText={askChef}
                  placeholder="Ex. tomate e arroz em 20 min"
                />
                <Chips
                  options={[
                    "Arroz e tomate",
                    "Sem forno em 20 min",
                    "Chocolate",
                    "Ovo e leite",
                  ]}
                  select={askChef}
                />
                <T size={14} color={muted}>
                  Busque por ingrediente ou tempo de preparo.
                </T>
                {!!request.trim() && !suggestions(recipes, request).length && (
                  <T>
                    Nenhuma combinação. Tente outro ingrediente ou aumente o
                    tempo.
                  </T>
                )}
                {suggestions(recipes, request).map(({ r, matched }) => (
                  <View key={r.id} style={card}>
                    {item(r)}
                    {!!matched.length && (
                      <T color={sage} size={14}>
                        Na receita · {matched.join(", ")}
                      </T>
                    )}
                  </View>
                ))}
              </>
            )}
          </>
        );
      case "family":
        return (
          <>
            <View style={row}>
              <Circle icon="arrow-left" label="Voltar" action={back} />
              <T book bold size={26}>
                Cozinhas
              </T>
              {chefButton}
            </View>
            {!!problem && <T color={rust}>{problem}</T>}
            {working && <T color={sage}>Conectando…</T>}
            {user && (
              <>
                <T color={sage} bold>
                  {user.name} · Perfil pessoal
                </T>
                <Kitchens
                  user={user}
                  ticket={ticket}
                  clearTicket={() => setTicket("")}
                  confirm={confirm}
                  tell={tell}
                  top={() =>
                    scroll.current?.scrollTo({ y: 0, animated: false })
                  }
                  rename={(name) => {
                    if (name !== user.name)
                      login((prev) => (prev ? { ...prev, name } : prev));
                  }}
                  isInside={setInside}
                  backRef={kitchenBack}
                />
              </>
            )}
          </>
        );
      case "home":
        return (
          <>
            <View style={between}>
              <View style={{ ...row, gap: 9 }}>
                <Image
                  source={require("./assets/chez-192.png")}
                  style={{ width: 40, height: 40, borderRadius: 13 }}
                />
                <T
                  book
                  bold
                  size={width < 360 ? 23 : 28}
                  style={{ letterSpacing: -1 }}
                >
                  Chez Nous
                </T>
              </View>
              <View style={row}>
                <Circle icon="search" action={() => list()} label="Buscar" />
                <B
                  label="Meu perfil"
                  action={() => show("profile")}
                  style={{
                    borderRadius: 23,
                    width: 48,
                    height: 48,
                    backgroundColor: "#e7eadc",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <T color={sage} bold>
                    {((user?.name || data.name).trim() || "M")[0].toUpperCase()}
                  </T>
                </B>
              </View>
            </View>
            {hero ? (
              <View
                style={{
                  height: 294,
                  borderRadius: 26,
                  overflow: "hidden",
                  backgroundColor: sage,
                }}
              >
                <B action={() => open(hero)} style={{ flex: 1 }}>
                  <Photo r={hero} style={{ width: "100%", height: "100%" }} />
                  <LinearGradient
                    colors={["#160c032b", "transparent", "#1e1009ed"]}
                    locations={[0, 0.22, 1]}
                    style={{
                      position: "absolute",
                      inset: 0,
                      padding: 21,
                      justifyContent: "space-between",
                    }}
                  >
                    <View
                      style={{
                        ...row,
                        backgroundColor: paper,
                        alignSelf: "flex-start",
                        paddingVertical: 8,
                        paddingHorizontal: 13,
                        borderRadius: 22,
                        gap: 6,
                      }}
                    >
                      <I n="sun" c={rust} s={16} />
                      <T bold color={rust} size={12}>
                        Sugestão de hoje
                      </T>
                    </View>
                    <View style={{ gap: 8, paddingRight: 32 }}>
                      <T color="white" size={15}>
                        {hero.author || "Meu livro"}
                      </T>
                      <T
                        book
                        color="white"
                        size={32}
                        bold
                        style={{ letterSpacing: -0.8 }}
                        numberOfLines={2}
                      >
                        {hero.title}
                      </T>
                      <View style={row}>
                        <I n="clock" c="white" s={15} />
                        <T size={14} color="white">
                          {meta(hero)}
                        </T>
                      </View>
                    </View>
                  </LinearGradient>
                </B>
                <View style={{ position: "absolute", right: 16, top: 16 }}>
                  {fav(hero)}
                </View>
                {recipes.length > 1 && (
                  <View style={{ position: "absolute", bottom: 18, right: 16 }}>
                    <Circle
                      icon="shuffle"
                      label="Outra sugestão"
                      action={() => feature(spot + 1)}
                    />
                  </View>
                )}
              </View>
            ) : (
              <Btn label="Adicionar a primeira receita" action={() => add()} />
            )}
            {!!hero && <Btn label="+ Receita" action={() => add()} />}

            {recipes.length > 0 && (
              <>
                {heading("Seu caderno", "Ver todas", () => list())}
                <Chips
                  options={["Favoritas", ...sections]}
                  select={(x) => list(x)}
                />
                {recipes
                  .filter((r) => r !== hero || recipes.length === 1)
                  .slice(0, 3)
                  .map(item)}
              </>
            )}
            {heading("Para experimentar")}
            {[
              [
                "Abobrinha grelhada com limão",
                "abobrinha-grelhada-semente-coentro-limao",
              ],
              ["Panquecas americanas", "panquecas-americanas-pancakes"],
              ["Chips de banana", "chips-de-banana-aperitivo"],
            ].map(([title, key]) => (
              <B
                key={key}
                style={{ ...card, ...between }}
                action={() =>
                  Linking.openURL("https://panelinha.com.br/receita/" + key)
                }
              >
                <View style={{ flex: 1, gap: 6 }}>
                  <T bold>{title}</T>
                  <T size={13} color={muted}>
                    Panelinha · Abrir site
                  </T>
                </View>
                <I n="external-link" c={rust} />
              </B>
            ))}
          </>
        );
      case "list":
        return (
          <>
            {heading(
              "Meu livro",
              recipes.length ? "+ Receita" : undefined,
              () => add(null, "list"),
            )}
            {!recipes.length ? (
              <View style={card}>
                <T book bold size={23}>
                  O que vamos cozinhar?
                </T>

                <Btn
                  icon="plus"
                  label="Adicionar receita"
                  action={() => add(null, "list")}
                />
              </View>
            ) : (
              <>
                <View style={{ ...card, ...row, padding: 13 }}>
                  <I n="search" c={muted} />
                  <TextInput
                    value={q}
                    onChangeText={query}
                    accessibilityLabel="Buscar receita"
                    placeholder="Buscar no livro"
                    placeholderTextColor={muted}
                    style={{ flex: 1, fontSize: 16, color: ink, minHeight: 26 }}
                  />
                  {!!q && (
                    <Circle icon="x" action={() => query("")} label="Limpar" />
                  )}
                </View>
                <Chips
                  options={["Todas", "Favoritas", ...sections]}
                  active={filter}
                  select={select}
                />
                <T color={muted} size={14}>
                  {results.length}{" "}
                  {results.length === 1 ? "receita" : "receitas"}
                </T>

                {!results.length && (
                  <Btn light label="Limpar filtros" action={() => list()} />
                )}
              </>
            )}
          </>
        );

      case "detail":
        return (
          <>
            {bar}
            {!!(
              current.photo ||
              covers[current.cover] ||
              current.pages.length
            ) && (
              <Photo
                r={current}
                style={{
                  width: "100%",
                  aspectRatio: 2.2,
                  maxHeight: 248,
                  borderRadius: 20,
                }}
              />
            )}
            <View style={{ gap: 9 }}>
              <T color={sage} size={14} bold>
                {["Receita pessoal", current.section]
                  .filter(Boolean)
                  .join(" · ")}
              </T>
              <T size={30} book bold accessibilityRole="header">
                {current.title}
              </T>
              {!!(current.origin?.author || current.author) && (
                <T color={rust} bold>
                  Receita de {current.origin?.author || current.author}
                </T>
              )}
              {!!(current.time || current.servings) && (
                <T color={muted}>{meta(current)}</T>
              )}
            </View>
            {!!steps.length && (
              <Btn
                icon="play"
                label="Começar a cozinhar"
                action={() => {
                  jump(0);
                  show("cook");
                }}
              />
            )}
            {!!current.ingredients && heading("Ingredientes")}
            {!!current.ingredients && (
              <View>
                {lines(current.ingredients).map((v, i) => (
                  <Pressable
                    key={i}
                    accessibilityRole="checkbox"
                    accessibilityLabel={v}
                    accessibilityState={{ checked: checked.includes(i) }}
                    aria-checked={checked.includes(i)}
                    style={{ ...row, minHeight: 48, paddingVertical: 6 }}
                    onPress={() =>
                      mark((used) =>
                        used.includes(i)
                          ? used.filter((x) => x !== i)
                          : [...used, i],
                      )
                    }
                  >
                    <I
                      n={checked.includes(i) ? "check-square" : "square"}
                      c={sage}
                    />
                    <T
                      style={{
                        flex: 1,
                        textDecorationLine: checked.includes(i)
                          ? "line-through"
                          : "none",
                      }}
                      size={data.large ? 22 : 17}
                    >
                      {v}
                    </T>
                  </Pressable>
                ))}
              </View>
            )}
            {!!steps.length && heading("Preparo")}
            {steps.map((v, i) => (
              <View style={{ ...row, alignItems: "flex-start" }} key={i}>
                <T color={rust} bold>
                  {i + 1}.
                </T>
                <T
                  size={data.large ? 22 : 17}
                  style={{ flex: 1, lineHeight: data.large ? 32 : 25 }}
                >
                  {v}
                </T>
              </View>
            ))}
            {!!current.note && (
              <>
                {heading("História e dicas")}
                <T size={17} style={{ lineHeight: 25 }}>
                  {current.note}
                </T>
              </>
            )}
            {history(current)}
            {!!current.tags && (
              <Chips
                options={[...new Set(split(current.tags))]}
                select={(t) => list("Todas", t)}
              />
            )}
            {!!current.pages.length && (
              <>
                {heading("Caderno original")}
                {pages(current)}
              </>
            )}
          </>
        );
      case "cook":
        return (
          <>
            {bar}
            <T book size={24} bold>
              {current.title}
            </T>
            <View
              style={{ backgroundColor: cream, height: 7, borderRadius: 6 }}
            >
              <View
                style={{
                  width: (100 * (step + 1)) / steps.length + "%",
                  backgroundColor: rust,
                  height: 7,
                  borderRadius: 6,
                }}
              />
            </View>
            <T color={rust} bold>
              ETAPA {step + 1} DE {steps.length}
            </T>
            <T
              size={data.large ? 34 : 27}
              book
              style={{ lineHeight: data.large ? 46 : 38 }}
            >
              {steps[step]}
            </T>
            <View style={row}>
              <Circle
                icon="chevron-left"
                label="Etapa anterior"
                action={() => jump(Math.max(0, step - 1))}
              />
              <Btn
                style={{ flex: 1 }}
                label={
                  step === steps.length - 1 ? "Finalizar" : "Próxima etapa"
                }
                action={() => {
                  if (step === steps.length - 1) {
                    show("detail");
                    tell("Bom apetite!");
                  } else {
                    jump(step + 1);
                    scroll.current?.scrollTo({ y: 0 });
                  }
                }}
              />
            </View>
            {!!current.ingredients && (
              <View style={card}>
                <T bold>Ingredientes</T>
                <T size={data.large ? 21 : 17} style={{ lineHeight: 28 }}>
                  {current.ingredients}
                </T>
              </View>
            )}
          </>
        );
      case "add":
        return (
          <>
            {bar}
            <View style={card}>
              <T bold book size={22}>
                Digitalização opcional
              </T>

              <View style={row}>
                <Btn
                  style={{ flex: 1, paddingHorizontal: 6 }}
                  icon="camera"
                  label="Câmera"
                  light
                  disabled={busy}
                  action={() => photo(true)}
                />
                <Btn
                  style={{ flex: 1, paddingHorizontal: 6 }}
                  icon="image"
                  label="Galeria"
                  light
                  disabled={busy}
                  action={() => photo(false)}
                />
              </View>
              {!!draft.pages.length && (
                <>
                  {pages(draft)}
                  {!reading &&
                    !extras.length &&
                    draft.pages.map((p, i) => (
                      <Btn
                        key={i}
                        disabled={busy}
                        icon="edit-3"
                        label={
                          (busy ? "Lendo…" : "Ler manuscrito") +
                          (draft.pages.length > 1 ? " · pág. " + (i + 1) : "")
                        }
                        action={() =>
                          consent.current
                            ? manuscript(p)
                            : confirm([
                                "Ler esta página?",
                                () => {
                                  consent.current = true;
                                  manuscript(p);
                                },
                                "Ler página",
                                "Nesta sessão, cada foto que você pedir para ler será enviada à OpenAI. Revise o texto antes de salvar.",
                              ])
                        }
                      />
                    ))}
                  {reading && (
                    <PageReview
                      reading={reading}
                      draft={draft}
                      apply={applyReading}
                      close={() => setReading(null)}
                    />
                  )}{" "}
                  {!reading &&
                    !extras.length &&
                    scan &&
                    globalThis.location?.protocol !== "file:" && (
                      <Btn
                        light
                        label={busy ? "Lendo…" : "Ler texto impresso"}
                        disabled={busy}
                        icon="file-text"
                        action={() =>
                          draft.ingredients || draft.steps
                            ? confirm([
                                "Acrescentar a leitura ao texto atual?",
                                read,
                                "Acrescentar",
                              ])
                            : read()
                        }
                      />
                    )}
                </>
              )}
            </View>
            {!!extras.length && heading("Receita 1")}
            {!!caution && <T color={rust}>{caution}</T>}
            {field("title", "Nome da receita", "Ex. Bolo de fubá")}
            {draft.photo && (
              <Photo r={draft} style={{ height: 170, borderRadius: 14 }} />
            )}
            <Btn
              light
              icon="image"
              label={draft.photo ? "Trocar foto do prato" : "Foto do prato"}
              action={() => photo(false, true)}
            />
            {draft.origin
              ? history(draft)
              : field("author", "Receita de", "Ex. Vó Maria")}
            {field(
              "section",
              "Seções, separadas por vírgula",
              "Ex. Doces, Natal",
            )}
            {!!sections.length && (
              <Chips
                options={sections}
                select={(s) => {
                  const old = split(draft.section);
                  patch({
                    section: (old.includes(s)
                      ? old.filter((x) => x !== s)
                      : [...old, s]
                    ).join(", "),
                  });
                }}
              />
            )}
            {field(
              "tags",
              "Tags, separadas por vírgula",
              "Ex. fácil, sem forno",
            )}
            <View style={row}>
              {field("time", "Tempo em minutos", "30", false, {
                compact: true,
                keyboardType: "number-pad",
              })}
              {field("servings", "Porções", "4", false, {
                compact: true,
                keyboardType: "number-pad",
              })}
            </View>
            {field(
              "ingredients",
              "Ingredientes",
              "Um ingrediente por linha",
              true,
            )}
            {field("steps", "Modo de preparo", "Uma etapa por linha", true)}
            {field("note", "História e dicas", "O segredo da família…", true)}
            {extras.map((r, index) => (
              <ExtraRecipe
                key={index}
                r={r}
                index={index}
                change={(key, value) =>
                  setExtras((old) =>
                    old.map((x, i) =>
                      i === index ? { ...x, [key]: value } : x,
                    ),
                  )
                }
                remove={() =>
                  confirm([
                    "Retirar esta ficha da seleção?",
                    () => setExtras((old) => old.filter((_, i) => i !== index)),
                    "Retirar",
                  ])
                }
              />
            ))}
            <Btn
              label={
                extras.length
                  ? "Salvar " + (extras.length + 1) + " receitas"
                  : "Salvar no meu livro"
              }
              icon="check"
              disabled={busy}
              action={submit}
            />
          </>
        );
      case "profile":
        return (
          <>
            {heading("Meu perfil")}
            <Usage {...{ quota, setQuota, api, confirm }} />
            {!!problem && <T color={rust}>{problem}</T>}
            <View style={card}>
              <T bold color={sage}>
                Meu livro · {recipes.length}{" "}
                {recipes.length === 1 ? "receita" : "receitas"}
              </T>
              <T color={muted}>
                Você escolhe o que compartilhar com cada cozinha.
              </T>
              <T bold>{user?.name || data.name}</T>
              <View style={between}>
                <T bold>Letra grande ao cozinhar</T>
                <Switch
                  accessibilityLabel="Letra grande ao cozinhar"
                  value={data.large}
                  onValueChange={(large) => update({ ...data, large })}
                  trackColor={{ true: sage, false: "#b8afa5" }}
                />
              </View>
              <View
                style={{
                  backgroundColor: cream,
                  borderRadius: 12,
                  padding: 14,
                  gap: 8,
                }}
              >
                <T size={13} color={sage}>
                  {data.large ? "Ativada" : "Desativada"} · Prévia do modo de
                  preparo
                </T>
                <T
                  size={data.large ? 26 : 17}
                  style={{ lineHeight: data.large ? 36 : 24 }}
                >
                  Misture até ficar cremoso.
                </T>
              </View>
            </View>
            <Access
              api={api}
              user={user}
              confirm={confirm}
              logout={logout}
              tell={tell}
            />

            {user && (
              <>
                {" "}
                {heading("Cópia privada")}
                {versions[0]?.revision > (user.revision || 0) && (
                  <View style={card}>
                    <T bold>Há uma versão mais recente na nuvem</T>
                    <T>
                      Confira se você tem alterações locais antes de baixar. A
                      recuperação substitui o livro deste aparelho.
                    </T>
                    <Btn
                      label="Recuperar versão mais recente"
                      action={() => job(() => recover())}
                    />
                  </View>
                )}
                <T color={muted} size={14}>
                  A cópia inclui fotos, notas e lixeira. Só você e o
                  administrador do serviço têm acesso às versões salvas.
                </T>
                <View style={card}>
                  <T bold color={sage}>
                    {user.auto
                      ? "Envio automático ativo"
                      : "Envio automático desligado"}
                  </T>
                  <T size={14}>
                    {versions.length
                      ? "Última cópia · versão " +
                        versions[0].revision +
                        (versions[0].created
                          ? " · " +
                            new Date(versions[0].created).toLocaleString(
                              "pt-BR",
                            )
                          : "")
                      : "Nenhuma cópia confirmada nesta tela."}
                  </T>
                  {!!user.auto && (
                    <T size={14}>
                      {sync ||
                        (user.saved === data.changeId
                          ? versions[0]?.revision > user.revision
                            ? "Há uma versão mais recente. Confira antes de editar."
                            : "Último envio confirmado"
                          : "Aguardando envio com o aplicativo aberto.")}
                    </T>
                  )}
                  {user.auto ? (
                    <Btn
                      light
                      label="Pausar envio automático"
                      action={() =>
                        job(() => remember({ ...user, auto: false }))
                      }
                    />
                  ) : user.revision != null ? (
                    <Btn
                      disabled={working || saveProblem}
                      label="Ativar cópia automática"
                      action={() =>
                        confirm([
                          "Enviar o livro completo agora e a cada mudança com o app aberto? Inclui fotos, notas e lixeira.",
                          () =>
                            job(async () => {
                              await queue.current;
                              const v = await api("push", {
                                book: data,
                                revision: user.revision,
                              });
                              await remember({
                                ...user,
                                auto: true,
                                saved: data.changeId,
                                revision: v.revision,
                              });
                              setSync("");
                            }),
                          "Ativar envio automático",
                        ])
                      }
                    />
                  ) : (
                    <T size={14}>
                      Baixe a última versão ou consulte o servidor antes de
                      ativar o envio.
                    </T>
                  )}
                </View>
                <Btn
                  light
                  label={
                    user.auto ? "Pausar e ver cópia" : "Ver cópia na nuvem"
                  }
                  action={() =>
                    job(async () => {
                      const me = await api("me");
                      await remember({
                        ...user,
                        auto: false,
                        revision: me.revision,
                      });
                      setSync("");
                      tell(
                        me.revision
                          ? "Versão " + me.revision + " disponível."
                          : "Nenhuma cópia enviada.",
                      );
                    })
                  }
                />
                {user.revision != null && !user.auto && (
                  <Btn
                    light
                    disabled={saveProblem}
                    label="Enviar meu livro"
                    action={() =>
                      confirm([
                        "Enviar o livro completo como nova versão privada? Versões anteriores permanecem disponíveis.",
                        () =>
                          job(async () => {
                            const v = await api("push", {
                              book: data,
                              revision: user.revision,
                            });
                            await remember({
                              ...user,
                              revision: v.revision,
                              saved: data.changeId,
                            });
                            tell("Cópia privada atualizada.");
                          }),
                        "Enviar cópia",
                      ])
                    }
                  />
                )}
                <Btn
                  light
                  label="Baixar meu livro"
                  action={() => job(() => recover())}
                />
                {versions.length > 1 && (
                  <>
                    <T bold>Recuperar versão anterior</T>
                    <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                      {versions.slice(1).map((v) => (
                        <Btn
                          key={v.revision}
                          light
                          label={
                            "v" +
                            v.revision +
                            (v.created
                              ? " · " +
                                new Date(v.created).toLocaleString("pt-BR")
                              : "")
                          }
                          action={() => job(() => recover(v.revision))}
                        />
                      ))}
                    </ScrollView>
                  </>
                )}{" "}
              </>
            )}
            {heading("Cópia do livro")}
            <Btn
              light
              label="Restaurar versão anterior"
              action={() =>
                job(async () => {
                  await queue.current;
                  const before = await previous();
                  if (!before || !valid(before))
                    throw Error("Não há uma versão anterior neste aparelho.");
                  confirm([
                    "Restaurar a versão anterior deste aparelho e pausar a sincronização?",
                    () =>
                      job(async () => {
                        if (user?.auto)
                          await remember({ ...user, auto: false });
                        await save(before);
                        initialReadFailed.current = false;
                        setSaveProblem(false);
                        set(before);
                        tell("Versão restaurada.");
                      }),
                    "Restaurar",
                  ]);
                })
              }
            />
            <T color={muted}>
              Guarde uma cópia das receitas, fotos e lixeira antes de trocar de
              aparelho.
            </T>
            <Btn
              icon="download"
              label="Exportar cópia"
              action={async () => {
                try {
                  await backup(data);
                } catch {
                  tell("Não foi possível exportar.");
                }
              }}
            />
            <Btn
              light
              label="Restaurar arquivo"
              icon="upload"
              action={async () => {
                try {
                  const x = await restore();
                  if (!x) return;
                  if (!valid(x)) throw Error();
                  confirm([
                    "Substituir o livro atual pela cópia?",
                    () =>
                      job(async () => {
                        await queue.current;
                        if (user?.auto)
                          await remember({ ...user, auto: false });
                        await save(x);
                        initialReadFailed.current = false;
                        setSaveProblem(false);
                        set(x);
                        tell("Cópia restaurada.");
                      }),
                    "Restaurar",
                  ]);
                } catch {
                  tell("Arquivo inválido. Escolha uma cópia do Chez Nous.");
                }
              }}
            />
            {heading("Lixeira")}
            {all.every((x) => !x.deleted) && (
              <T color={muted}>Nenhuma receita na lixeira.</T>
            )}
            {all
              .filter((x) => x.deleted)
              .map((r) => (
                <View style={between} key={r.id}>
                  <T style={{ flex: 1 }}>{r.title}</T>
                  <Btn
                    label="Restaurar"
                    light
                    action={() => {
                      change(r, { deleted: false });
                      tell("Receita restaurada.");
                    }}
                  />
                </View>
              ))}
          </>
        );
    }
  };
  const navigation = main && (
    <View
      style={{
        flexDirection: rail ? "column" : "row",
        width: rail ? 98 : "100%",
        paddingVertical: short ? 3 : 9,
        borderTopWidth: rail ? 0 : 1,
        borderRightWidth: rail ? 1 : 0,
        borderColor: line,
        backgroundColor: "#fffdf8",
        justifyContent: "center",
      }}
    >
      {tabs.map(([k, icon, label]) => {
        const active = k === selectedTab;
        return (
          <B
            key={k}
            selected={active}
            label={label}
            action={() => {
              if (k === "family") family();
              else show(k);
            }}
            style={{
              justifyContent: "center",
              alignItems: "center",
              gap: 3,
              flex: 1,
              minHeight: 48,
              maxHeight: rail ? 88 : undefined,
            }}
          >
            <View
              style={{
                backgroundColor: active ? "#fae6d7" : "transparent",
                paddingVertical: 5,
                paddingHorizontal: 15,
                borderRadius: 18,
              }}
            >
              <I n={icon} c={active ? rust : muted} s={22} />
            </View>
            <T
              size={width < 360 ? 11 : 12}
              bold={active}
              color={active ? rust : muted}
            >
              {label}
            </T>
          </B>
        );
      })}
    </View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={{ flex: 1, flexDirection: rail ? "row" : "column" }}
          pointerEvents={blocked ? "none" : "auto"}
          accessibilityElementsHidden={blocked}
          importantForAccessibility={blocked ? "no-hide-descendants" : "auto"}
          aria-hidden={blocked}
        >
          {rail && navigation}
          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              style={{
                flex: 1,
                flexDirection: "row",
                justifyContent: "center",
              }}
            >
              {keepBook && (
                <View
                  key="book"
                  onLayout={
                    visibleBook
                      ? ({
                          nativeEvent: {
                            layout: { width, height },
                          },
                        }) =>
                          rememberBookSize((old) =>
                            old?.width === width && old?.height === height
                              ? old
                              : { width, height },
                          )
                      : undefined
                  }
                  pointerEvents={visibleBook ? "auto" : "none"}
                  aria-hidden={!visibleBook}
                  accessibilityElementsHidden={!visibleBook}
                  importantForAccessibility={
                    !visibleBook ? "no-hide-descendants" : "auto"
                  }
                  style={[
                    wide
                      ? {
                          width: "43%",
                          maxWidth: 510,
                          borderRightWidth: 1,
                          borderColor: line,
                        }
                      : { flex: 1 },
                    !visibleBook && {
                      position: "absolute",
                      top: 0,
                      left: 0,
                      flex: 0,
                      ...bookSize,
                      opacity: 0,
                    },
                  ]}
                >
                  <FlatList
                    onScrollBeginDrag={launcher.schedule}
                    onScroll={launcher.schedule}
                    onMomentumScrollEnd={launcher.schedule}
                    scrollEventThrottle={32}
                    onLayout={launcher.schedule}
                    onContentSizeChange={launcher.schedule}
                    pointerEvents={menuRecipe || sharing ? "none" : "auto"}
                    accessibilityElementsHidden={!!(menuRecipe || sharing)}
                    importantForAccessibility={
                      menuRecipe || sharing ? "no-hide-descendants" : "auto"
                    }
                    data={results}
                    extraData={expanded}
                    renderItem={({ item: r }) => listItem(r)}
                    keyExtractor={(r) => String(r.id)}
                    initialNumToRender={9}
                    windowSize={5}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ padding: 19, paddingBottom: 94 }}
                    ItemSeparatorComponent={RecipeGap}
                    ListHeaderComponent={
                      <View style={{ gap: 16, paddingBottom: 14 }}>
                        {saveProblem && (
                          <T bold color={rust}>
                            Falha ao salvar. Confira seu livro em Perfil.
                          </T>
                        )}
                        {content("list")}
                      </View>
                    }
                  />
                </View>
              )}
              {(!visibleBook || wide) && (
                <View
                  key="scene"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    maxWidth: 780,
                    marginBottom: fab && !bookFab ? 60 : 0,
                  }}
                >
                  {screen === "list" ? (
                    <View
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 14,
                        padding: 20,
                      }}
                    >
                      <I n="book-open" c={sage} s={42} />
                      <T book bold size={23}>
                        Meu livro
                      </T>
                      <T color={muted}>
                        {results.length
                          ? "Escolha uma receita para ler aqui."
                          : "Nenhuma receita para exibir."}
                      </T>
                    </View>
                  ) : screen === "thread" ? (
                    <Conversation
                      chat={chat}
                      recipes={recipes}
                      quota={quota}
                      close={() => show("chef")}
                    />
                  ) : (
                    <ScrollView
                      ref={scroll}
                      keyboardShouldPersistTaps="handled"
                      showsVerticalScrollIndicator={false}
                      contentContainerStyle={{
                        padding: 19,
                        paddingBottom: 28,
                        gap: 18,
                      }}
                    >
                      {saveProblem && (
                        <T bold color={rust}>
                          Falha no armazenamento local. Cópia automática
                          pausada. Verifique o livro em Perfil antes de sair.
                        </T>
                      )}
                      {content()}
                    </ScrollView>
                  )}
                </View>
              )}
            </View>
            {!!msg && !blocked && (
              <View
                pointerEvents="none"
                accessibilityLiveRegion="polite"
                style={{
                  backgroundColor: sage,
                  padding: 11,
                  borderRadius: 14,
                  marginLeft: 12,
                  marginRight: fab ? 78 : 12,
                  marginBottom: 5,
                }}
              >
                <T color="white">{msg}</T>
              </View>
            )}
            <View
              ref={launcher.nav}
              collapsable={false}
              onLayout={launcher.schedule}
              style={{ height: 1 }}
            />
            {fab && (!bookFab || launcher.bottom !== null) && (
              <B
                label="Abrir Chef da casa"
                action={() => chat.open()}
                style={{
                  position: "absolute",
                  bottom: bookFab ? launcher.bottom : 6,
                  right: 18,
                  width: 48,
                  height: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 24,
                  backgroundColor: sage,
                  borderWidth: 2,
                  borderColor: paper,
                  boxShadow: "0 3px 8px #312c2433",
                }}
              >
                <I n="message-circle" c="white" s={25} />
              </B>
            )}
          </View>
          {!rail && navigation}
        </View>
        {menuRecipe && recipeMenu(menuRecipe)}

        {!!sharing && (
          <Destinations
            lock={shareLock}
            recipe={sharing}
            api={api}
            close={() => setSharing(null)}
            tell={tell}
          />
        )}
        {chat.overlay && (
          <View
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#24190f66",
              justifyContent: "flex-end",
            }}
          >
            <Pressable
              accessibilityLabel="Voltar à tela anterior"
              style={{ flex: 1 }}
              onPress={() => chat.popup(false)}
            />
            <View
              accessibilityViewIsModal
              style={{ height: short ? "100%" : "82%" }}
            >
              <Conversation
                chat={chat}
                recipes={recipes}
                quota={quota}
                close={() => chat.popup(false)}
              />
            </View>
          </View>
        )}

        {ask && (
          <View
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#21190d82",
              justifyContent: "center",
              padding: 26,
            }}
          >
            <ScrollView
              style={{
                flexGrow: 0,
                width: "100%",
                alignSelf: "center",
                maxWidth: 520,
              }}
              contentContainerStyle={card}
            >
              <T size={21} book bold>
                {ask[0]}
              </T>
              {ask[3] && <T color={muted}>{ask[3]}</T>}
              <Btn
                label={ask[2] || "Confirmar"}
                action={() => {
                  confirm(null);
                  ask[1]();
                }}
              />
              <Btn label="Cancelar" light action={() => confirm(null)} />
            </ScrollView>
          </View>
        )}
        {!!page && (
          <View
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#241e18",
              padding: 12,
            }}
          >
            <Circle icon="x" label="Fechar" action={() => zoom("")} />
            <ScrollView
              maximumZoomScale={4}
              contentContainerStyle={{ flexGrow: 1 }}
            >
              <Image
                source={{ uri: page }}
                resizeMode="contain"
                style={{ width: "100%", minHeight: 500, flex: 1 }}
              />
            </ScrollView>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function valid(x) {
  const image = (s) =>
    typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(s);
  return (
    typeof x.name === "string" &&
    typeof x.large === "boolean" &&
    Array.isArray(x.recipes) &&
    new Set(x.recipes.map((r) => r.id)).size === x.recipes.length &&
    x.recipes.every(
      (r) =>
        typeof r.id === "string" &&
        (!r.origin ||
          (typeof r.origin.author === "string" &&
            r.author === r.origin.author &&
            typeof r.origin.root === "string" &&
            typeof r.origin.title === "string" &&
            Array.isArray(r.origin.chain) &&
            r.origin.chain.length > 0 &&
            r.origin.chain.every(
              (c) => typeof c.id === "string" && typeof c.name === "string",
            ))) &&
        Object.keys(blank).every((k) =>
          k === "pages"
            ? Array.isArray(r.pages) && r.pages.every(image)
            : typeof r[k] === "string",
        ) &&
        (!r.photo || image(r.photo)) &&
        (r.cover == null || (Number.isInteger(r.cover) && covers[r.cover])),
    )
  );
}
function Kitchens({
  user,
  ticket,
  clearTicket,

  confirm,
  tell,
  top,
  rename,
  isInside,
  backRef,
}) {
  const [account, setAccount] = useState(null),
    [room, setRoom] = useState(null),
    [dish, setDish] = useState(null),
    [edit, setEdit] = useState(null);
  const [panel, setPanel] = useState("Receitas"),
    [form, setForm] = useState(""),
    [value, setValue] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [favorites, setFavorites] = useState(false);
  const lock = useRef(false),
    generation = useRef(0);
  const api = (op, params = {}) =>
    call("kitchen", { op, k: room?.c.id, ...params }, user.token);
  function clear() {
    generation.current++;
    setRoom(null);
    setDish(null);
    setEdit(null);
    setForm("");
    setValue("");
    setPanel("Receitas");
    setFavorites(false);
    isInside(false);
  }
  function run(fn) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    Promise.resolve()
      .then(fn)
      .catch((e) => {
        if (!e.known || e.status === 403) {
          clear();
          setAccount(null);
        }
        setError(e.message);
      })
      .finally(() => {
        lock.current = false;
        setBusy(false);
      });
  }
  async function list() {
    clear();
    const a = await api("list");
    setAccount(a);
    rename(a.name);
    top();
  }
  async function open(id, tab = "Receitas") {
    const g = generation.current;
    const next = await api("room", { k: id });
    if (g !== generation.current) return;
    setRoom(next);
    isInside(true);
    setDish(null);
    setEdit(null);
    setValue("");
    setPanel(tab);
    top();
  }
  async function details(d) {
    const g = generation.current;
    const data = await api("read", { id: d.id });
    if (g !== generation.current) return;
    setDish({ ...d, ...data, rev: data.versions[0].rev });
    setEdit(null);
    setValue("");
    top();
  }
  function goBack() {
    if (lock.current) return true;
    let leave, dirty;
    if (edit) {
      dirty = JSON.stringify(edit) !== JSON.stringify(dish.recipe);
      leave = () => setEdit(null);
    } else if (dish) {
      dirty = value.trim();
      leave = () => run(() => open(room.c.id, panel));
    } else if (form) {
      dirty = value.trim();
      leave = () => {
        setForm("");
        setValue("");
      };
    } else if (room) {
      leave = () => run(list);
    } else return false;
    if (dirty) confirm(["Descartar alterações?", leave, "Descartar"]);
    else leave();
    return true;
  }
  React.useLayoutEffect(() => {
    backRef.current = goBack;
    return () => {
      backRef.current = null;
    };
  });
  React.useLayoutEffect(() => {
    isInside(!!(form || room));
  }, [form, room]);
  useEffect(() => {
    run(list);
    return () => {
      generation.current++;
    };
  }, []);
  useEffect(() => {
    if (!room) return;
    let alive = true;
    const close = () => {
      if (alive) {
        clear();
        setAccount(null);
        setError("Cozinha fechada. Reconecte para consultar as receitas.");
        confirm(null);
      }
    };
    const check = async () => {
      try {
        const x = await api("check");
        if (x.chef !== room.c.chef || x.assistant !== room.c.assistant) close();
      } catch {
        close();
      }
    };
    const timer = setInterval(check, 15000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") close();
    });
    if (Platform.OS === "web") window.addEventListener("offline", close);
    return () => {
      alive = false;
      clearInterval(timer);
      sub.remove();
      if (Platform.OS === "web") window.removeEventListener("offline", close);
    };
  }, [room]);
  const me = account?.me,
    chef = room?.c.chef === me,
    admin = chef || !!room?.c.assistant;
  const role = (c, id, assistant) =>
    c.chef === id ? "Chef" : assistant ? "Sous-chef" : "Commis · Ajudante";
  const button = (label, action, light = true, disabled = false) => (
    <Btn {...{ label, light, action }} disabled={busy || disabled} />
  );
  const head = (t) => (
    <T size={23} book bold>
      {t}
    </T>
  );
  const warn = (msg, fn) => confirm([msg, () => run(fn), msg.split("?")[0]]);
  const manage = (title, op, person) =>
    button(title, () =>
      warn(title + "?", async () => {
        await api(op, { person });
        await open(room.c.id, "Brigade");
      }),
    );
  const status = (
    <>
      {!!error && <T color={rust}>{error}</T>}
      {busy && <T color={sage}>Conectando…</T>}
    </>
  );
  if (!account)
    return (
      <View style={card}>
        {status}
        {!busy && button("Reconectar", () => run(list))}
      </View>
    );
  if (!room)
    return (
      <>
        {status}
        {!!ticket && (
          <View style={card}>
            <T bold>Você recebeu um convite</T>
            {button(
              "Participar com meu perfil",
              () =>
                run(async () => {
                  const { id } = await api("join", { ticket });
                  clearTicket();
                  await list();
                  await open(id);
                }),
              false,
            )}
            {button("Agora não", clearTicket)}
          </View>
        )}
        {head("Minhas cozinhas")}
        {account.items.map((c) => (
          <B
            key={c.id}
            disabled={busy}
            style={{ ...card, ...between }}
            action={() => run(() => open(c.id))}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <T bold size={19}>
                {c.name}
              </T>
              <T color={sage}>{role(c, me, c.assistant)}</T>
              {c.successor === me && <T color={rust}>Convite para Chef</T>}
            </View>
            <I n="chevron-right" c={rust} />
          </B>
        ))}
        {!account.items.length && (
          <T>Crie sua cozinha ou entre usando um convite.</T>
        )}
        {account.items.length >= 5 ? (
          <T color={muted}>
            Você já participa de cinco cozinhas. Para entrar em outra, saia de
            uma delas.
          </T>
        ) : !form ? (
          <>
            {button("Criar cozinha", () => setForm("create"), false)}
            {button("Entrar com link ou código", () => setForm("join"))}
          </>
        ) : (
          <View style={card}>
            <Field
              label={
                form === "join"
                  ? "Link ou código da cozinha"
                  : "Nome da cozinha"
              }
              value={value}
              onChangeText={setValue}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {button(
              form === "join"
                ? "Entrar na cozinha"
                : "Criar e assumir como Chef",
              () =>
                run(async () => {
                  const { id } = await api(
                    form,
                    form === "join" ? { invite: value } : { name: value },
                  );
                  await list();
                  await open(id);
                }),
              false,
              !value.trim(),
            )}
            {button("Cancelar", goBack)}
          </View>
        )}
      </>
    );
  if (dish) {
    const r = dish.recipe;
    return (
      <>
        {!edit && button("Voltar à cozinha", goBack)}
        {status}
        <T bold color={sage}>
          Cozinha {room.c.name} · Receita compartilhada
        </T>
        {head(r.title)}
        <T color={sage}>
          Receita de {r.author} · Compartilhada por {dish.shared} · Revisão de{" "}
          {dish.versions[0].name}
        </T>
        {edit ? (
          <View style={card}>
            {[
              "title",
              "ingredients",
              "steps",
              "section",
              "tags",
              "time",
              "servings",
            ].map((key, i) => (
              <Field
                key={key}
                label={
                  [
                    "Nome",
                    "Ingredientes",
                    "Preparo",
                    "Seções",
                    "Tags",
                    "Minutos",
                    "Porções",
                  ][i]
                }
                value={edit[key]}
                multi={i === 1 || i === 2}
                onChangeText={(v) => setEdit({ ...edit, [key]: v })}
              />
            ))}
            {button(
              "Salvar na cozinha",
              () =>
                run(async () => {
                  await api("edit", {
                    id: dish.id,
                    rev: dish.rev,
                    recipe: edit,
                  });
                  await details(dish);
                }),
              false,
            )}
            {button("Cancelar edição", goBack)}
          </View>
        ) : (
          <>
            {(r.photo || r.cover != null) && (
              <Photo r={r} style={{ height: 170, borderRadius: 16 }} />
            )}
            <T color={muted}>
              {[
                r.section,
                r.tags,
                r.time && r.time + " min",
                r.servings && r.servings + " porções",
              ]
                .filter(Boolean)
                .join(" · ")}
            </T>
            {button(
              dish.star ? "Remover dos favoritos" : "Favoritar na cozinha",
              () =>
                run(async () => {
                  await api("star", { id: dish.id, value: !dish.star });
                  setDish({ ...dish, star: !dish.star });
                }),
            )}
            {head("Ingredientes")}
            <T style={{ lineHeight: 25 }}>
              {r.ingredients || "Sem ingredientes"}
            </T>
            {head("Preparo")}
            <T style={{ lineHeight: 25 }}>{r.steps || "Sem etapas"}</T>
            {admin &&
              button(
                "Editar na cozinha",
                () => {
                  setEdit({ ...r });
                  top();
                },
                false,
              )}
            <Field
              label="Sugerir uma alteração"
              value={value}
              onChangeText={setValue}
              multi
            />
            {button(
              "Enviar sugestão",
              () =>
                run(async () => {
                  await api("suggest", { id: dish.id, body: value });
                  await details(dish);
                }),
              true,
              !value.trim(),
            )}
            {dish.suggestions.map((s, i) => (
              <T key={i}>
                {s.name} · {s.body}
              </T>
            ))}
            {head("Histórico da cozinha")}
            {dish.versions.map((v) => (
              <View key={v.rev} style={card}>
                <T>
                  v{v.rev} · {v.name} ·{" "}
                  {new Date(v.created).toLocaleDateString("pt-BR")}
                </T>
                {admin &&
                  v.rev !== dish.rev &&
                  button("Restaurar versão " + v.rev, () =>
                    warn("Restaurar como nova revisão?", async () => {
                      await api("restore", {
                        id: dish.id,
                        rev: dish.rev,
                        version: v.rev,
                      });
                      await details(dish);
                    }),
                  )}
              </View>
            ))}
          </>
        )}
      </>
    );
  }
  const c = room.c;
  return (
    <>
      {button("Minhas cozinhas", () => run(list))}
      {head("Cozinha " + c.name)}
      <T color={sage}>{role(c, me, c.assistant)} · Acesso online</T>
      {status}
      {c.successor === me && (
        <View style={card}>
          <T bold>Você foi convidado para assumir a chefia.</T>
          {manage("Aceitar a chefia", "accept")}
          {manage("Recusar transferência", "cancel")}
        </View>
      )}
      {chef &&
        c.successor &&
        manage("Cancelar transferência de chefia", "cancel")}
      <Chips
        options={
          admin ? ["Receitas", "Brigade", "Convites"] : ["Receitas", "Brigade"]
        }
        active={panel}
        select={setPanel}
      />
      {panel === "Receitas" ? (
        <>
          {button(favorites ? "Mostrar todas" : "Meus favoritos", () =>
            setFavorites(!favorites),
          )}
          {!room.dishes.length && (
            <T>As receitas compartilhadas aparecem aqui.</T>
          )}
          {room.dishes
            .filter((d) => !favorites || d.star)
            .map((d) => (
              <B key={d.id} style={card} action={() => run(() => details(d))}>
                <T bold size={19}>
                  {d.star ? "♥ " : ""}
                  {d.title}
                </T>
                <T color={muted}>
                  Receita de {d.author} · v{d.rev}
                </T>
              </B>
            ))}
        </>
      ) : panel === "Brigade" ? (
        <>
          {head("Equipe")}
          {room.team.map((p) => (
            <View key={p.id} style={card}>
              <T bold>
                {p.name}
                {p.id === me ? " · Você" : ""}
              </T>
              <T color={sage}>
                {p.blocked ? "Acesso removido" : role(c, p.id, p.assistant)}
              </T>
              {p.id !== me &&
                p.id !== c.chef &&
                admin &&
                (p.blocked ? (
                  manage("Permitir novo convite", "allow", p.id)
                ) : (
                  <>
                    {chef &&
                      manage(
                        p.assistant ? "Tornar Commis" : "Nomear Sous-chef",
                        p.assistant ? "demote" : "promote",
                        p.id,
                      )}
                    {chef &&
                      !c.successor &&
                      manage("Oferecer chefia a " + p.name, "offer", p.id)}
                    {(chef || !p.assistant) &&
                      manage("Remover " + p.name, "remove", p.id)}
                  </>
                ))}
            </View>
          ))}
          {chef ? (
            <T color={muted}>Para sair, ofereça a chefia e aguarde o aceite.</T>
          ) : (
            button("Sair desta cozinha", () =>
              warn(
                "Sair? Suas publicações permanecem aqui e você perde o acesso à cozinha.",
                async () => {
                  await api("leave");
                  await list();
                },
              ),
            )
          )}
        </>
      ) : (
        admin && (
          <>
            <T>
              Exige uma conta existente e dá acesso como Commis. Compartilhe
              apenas com quem deve entrar.
            </T>
            {button(
              "Gerar convite",
              () =>
                run(async () => {
                  await api("invite");
                  await open(c.id, "Convites");
                }),
              false,
            )}
            {room.codes.map((item, i) => (
              <View key={item.digest} style={card}>
                <T>
                  {item.digest.startsWith("4ed79b8e")
                    ? "Código original"
                    : item.digest.startsWith("d247ac69")
                      ? "Link original"
                      : "Convite " + (room.codes.length - i)}{" "}
                  · {new Date(item.created).toLocaleString("pt-BR")}
                </T>
                {item.code ? (
                  <InviteActions
                    kind="kitchen"
                    id={item.digest}
                    url={shareOrigin + "/convite#" + item.code}
                    code={item.code}
                    busy={busy}
                    api={(action, data) => call(action, data, user.token)}
                  />
                ) : (
                  <T size={14} color={muted}>
                    Para enviar por e-mail, gere um novo convite.
                  </T>
                )}
                {button("Revogar convite", () =>
                  warn("Impedir novos acessos por este convite?", async () => {
                    await api("revoke", { digest: item.digest });
                    await open(c.id, "Convites");
                  }),
                )}
              </View>
            ))}
          </>
        )
      )}
      {button("Atualizar cozinha", () => run(() => open(c.id, panel)))}
    </>
  );
}
const accessKey = "chez:quick-access:" + accountOrigin;
async function preferences() {
  try {
    return JSON.parse(await AsyncStorage.getItem(accessKey)) || {};
  } catch {
    return {};
  }
}
async function rememberKey(person, id, remove = false) {
  const prefs = await preferences();
  const ids = new Set(prefs[person] || []);
  if (remove) ids.delete(id);
  else if (id) ids.add(id);
  prefs[person] = [...ids];
  await AsyncStorage.setItem(accessKey, JSON.stringify(prefs)).catch(() => {});
}
async function biometric(token, person) {
  const register = !!token;
  const options = await call("account", { op: "options", register }, token);
  let response;
  try {
    response = await passkey(register, options);
  } catch {
    throw Error(
      "Não foi possível usar a chave de acesso neste aparelho. Confira o desbloqueio por rosto, digital ou PIN, ou use a senha.",
    );
  }
  const result = await call(
    "account",
    { op: "verify", challenge: options.challenge, response },
    token,
  );
  await rememberKey(person || result.id, response.id);
  return result;
}
function Gate() {
  const [reset, setReset] = useState(null),
    [again, repeat] = useState(""),
    [notice, inform] = useState("");
  const [recoveryStep, setRecoveryStep] = useState("request");
  const [mailReady, setMailReady] = useState(null);
  useEffect(() => {
    if (reset !== "") return;
    let active = true;
    call("account", { op: "recoveryOptions" })
      .then((r) => {
        if (active) setMailReady(!!r.email);
      })
      .catch(() => {
        if (active) setMailReady(false);
      });
    return () => {
      active = false;
    };
  }, [reset]);
  const [identity, setIdentity] = useState(null);
  const [quick, setQuick] = useState(false),
    [offer, setOffer] = useState(null);
  useEffect(() => {
    let live = true;
    if (!identity)
      Promise.all([supportsPasskey(), preferences()])
        .then(([ok, prefs]) => {
          if (live)
            setQuick(ok && Object.values(prefs).some((ids) => ids?.length));
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [identity]);
  const [loading, setLoading] = useState(true),
    [ticket, setTicket] = useState("");
  const [registration, invite] = useState("");
  const [create, toggle] = useState(false),
    [identifier, identify] = useState(""),
    [password, type] = useState(""),
    [name, setName] = useState("");
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [show, see] = useState(false);
  function enter(u) {
    selectBook(u.id);
    invite("");
    setIdentity(u);
    type("");
    see(false);
    toggle(false);
    fail("");
  }
  useEffect(() => {
    let mounted = true;
    const accept = (url) => {
      const code = /^amesafamilia:\/\/cadastro\/([A-Za-z0-9_-]{43})$/.exec(
        url || "",
      );
      if (code) {
        invite(code[1]);
        toggle(true);
        return;
      }
      const match = /^amesafamilia:\/\/familia\/([a-f0-9]{32})$/.exec(
        url || "",
      );
      if (match) setTicket(match[1]);
    };
    if (Platform.OS === "web") {
      const recovery = /^#redefinir\/([A-Za-z0-9_-]{43})$/.exec(location.hash);
      if (recovery) {
        window.history.replaceState(null, "", "/inicio");
        setReset(recovery[1]);
        setLoading(false);
        return;
      }
      if (
        /^#(familia\/[a-f0-9]{32}|cadastro\/[A-Za-z0-9_-]{43})$/.test(
          location.hash,
        )
      ) {
        accept("amesafamilia://" + location.hash.slice(1));
        window.history.replaceState(null, "", "/");
      }
    } else
      Linking.getInitialURL()
        .then(accept)
        .catch(() => {});
    const sub =
      Platform.OS !== "web" &&
      Linking.addEventListener("url", (e) => accept(e.url));
    session
      .read()
      .then(async (u) => {
        if (!u?.id || !u.login || u.expires <= Date.now()) return;
        try {
          const me = await call("me", {}, u.token);
          if (mounted) enter({ ...u, name: me.name, remote: me.revision });
        } catch (e) {
          if (e.status === 401) await session.write(null);
          else if (mounted && !e.known) enter(u);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);
  async function submit(bio) {
    if (busy) return;
    if (!bio && !identifier.trim()) return fail("Informe seu e-mail ou login.");
    if (!bio && !password) return fail("Informe sua senha.");
    inform("");
    wait(true);
    fail("");
    try {
      const u = bio
        ? await biometric()
        : await call("account", {
            op: create ? "register" : "login",
            name,
            login: identifier,
            password,
            ...(create
              ? { registration: registration.trim().split("#cadastro/").pop() }
              : {}),
          });
      invite("");
      const current = {
        ...u,
        remote: u.revision,
        revision: u.revision ? null : 0,
      };
      await session.write(current);
      if (
        !bio &&
        (await supportsPasskey().catch(() => false)) &&
        !(await preferences())[u.id]
      ) {
        await rememberKey(u.id);
        type("");
        see(false);
        inform("");
        setOffer(current);
        return;
      }
      enter(current);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  if (loading)
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: paper,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <T book size={30}>
          Chez Nous
        </T>
      </SafeAreaView>
    );
  if (offer)
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: 22,
            maxWidth: 460,
            width: "100%",
            alignSelf: "center",
          }}
        >
          <View style={{ ...card, gap: 16 }}>
            <Feather name="unlock" size={30} color={sage} />
            <T book bold size={26}>
              Ativar biometria?
            </T>
            <T>
              Da próxima vez, entre com o rosto, a digital ou o PIN deste
              aparelho. Você também pode ativar essa opção no Perfil.
            </T>
            {!!error && <T color={rust}>{error}</T>}
            <Btn
              label={busy ? "Aguarde…" : "Ativar biometria"}
              disabled={busy}
              action={async () => {
                wait(true);
                fail("");
                try {
                  await biometric(offer.token, offer.id);
                  enter(offer);
                  setOffer(null);
                } catch {
                  fail(
                    "A ativação não foi concluída. Você pode continuar com sua senha.",
                  );
                } finally {
                  wait(false);
                }
              }}
            />
            <Btn
              light
              label="Agora não"
              disabled={busy}
              action={() => {
                enter(offer);
                setOffer(null);
              }}
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  if (identity)
    return (
      <Main
        key={identity.id}
        identity={identity}
        ticket={ticket}
        setTicket={setTicket}
        exit={() => {
          setIdentity(null);
          setTicket("");
          identify("");
          setName("");
        }}
      />
    );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: paper }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            width: "100%",
            maxWidth: 460,
            alignSelf: "center",
            padding: 20,
            paddingTop: 28,
            gap: 17,
          }}
        >
          <View style={row}>
            <Image
              source={require("./assets/chez-192.png")}
              style={{ width: 46, height: 46, borderRadius: 14 }}
            />
            <T book bold size={31} style={{ flexShrink: 1 }}>
              Chez Nous
            </T>
          </View>
          {!!ticket && (
            <T color={muted}>Entre com sua conta para participar da cozinha.</T>
          )}
          {reset !== null ? (
            <View style={card}>
              <T book bold size={25}>
                {reset
                  ? "Definir nova senha"
                  : recoveryStep === "link"
                    ? "Usar link recebido"
                    : "Recuperar acesso"}
              </T>
              {!reset && recoveryStep !== "link" ? (
                <>
                  {mailReady === null ? (
                    <T>Aguarde…</T>
                  ) : !mailReady ? (
                    <>
                      <T>
                        Fale com o administrador do Chez Nous para solicitar um
                        link privado. O aplicativo não envia e-mails
                        automaticamente.
                      </T>
                      <T color={muted}>
                        Quando receber o link, abra-o para criar sua nova senha.
                      </T>
                    </>
                  ) : recoveryStep === "sent" ? (
                    <T>
                      Se houver uma conta com esse e-mail, procure o link na
                      caixa de entrada e no spam. O link vale por uma hora.
                    </T>
                  ) : (
                    <>
                      <Field
                        label="E-mail da conta"
                        keyboardType="email-address"
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect={false}
                        value={identifier}
                        onChangeText={identify}
                      />
                      <Btn
                        label={busy ? "Aguarde…" : "Enviar link por e-mail"}
                        disabled={busy}
                        action={async () => {
                          if (
                            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                              identifier.trim(),
                            )
                          )
                            return fail("Informe o e-mail cadastrado.");
                          wait(true);
                          fail("");
                          try {
                            await call("account", {
                              op: "requestReset",
                              login: identifier.trim(),
                            });
                            setRecoveryStep("sent");
                          } catch (e) {
                            fail(e.message);
                          } finally {
                            wait(false);
                          }
                        }}
                      />
                      <T color={muted} size={14}>
                        Se sua conta só tem um nome de usuário, peça o link ao
                        administrador.
                      </T>
                    </>
                  )}
                  <Btn
                    label="Já tenho um link"
                    disabled={busy}
                    light
                    action={() => {
                      setRecoveryStep("link");
                      fail("");
                      repeat("");
                    }}
                  />
                </>
              ) : !reset ? (
                <>
                  <Field
                    label="Cole o link de recuperação"
                    placeholder="https://…/inicio#redefinir/…"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={again}
                    onChangeText={(v) => {
                      repeat(v);
                      fail("");
                    }}
                  />
                  <Btn
                    label="Usar link"
                    disabled={!again.trim()}
                    action={() => {
                      const m = /#redefinir\/([A-Za-z0-9_-]{43})$/.exec(
                        again.trim(),
                      );
                      if (!m)
                        return fail(
                          "Cole o link completo que começa com https://. O e-mail sozinho não funciona aqui.",
                        );
                      setReset(m[1]);
                      repeat("");
                      fail("");
                    }}
                  />
                  <Btn
                    light
                    label="Como obter o link"
                    action={() => {
                      repeat("");
                      fail("");
                      setRecoveryStep("request");
                    }}
                  />
                </>
              ) : (
                <>
                  <T>
                    Use pelo menos 12 caracteres. Ao salvar, suas sessões serão
                    encerradas. Seu livro e suas cozinhas serão mantidos.
                  </T>
                  <Field
                    label="Nova senha"
                    autoComplete="new-password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={password}
                    onChangeText={type}
                  />
                  <Field
                    label="Confirmar nova senha"
                    autoComplete="new-password"
                    secureTextEntry
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={again}
                    onChangeText={repeat}
                  />
                  <Btn
                    label={busy ? "Salvando…" : "Salvar nova senha"}
                    disabled={busy}
                    action={async () => {
                      if (password.length < 12 || password.length > 200)
                        return fail("Use de 12 a 200 caracteres.");
                      if (password !== again)
                        return fail("As senhas precisam ser iguais.");
                      wait(true);
                      fail("");
                      try {
                        await call("account", {
                          op: "reset",
                          code: reset,
                          password,
                        });
                        type("");
                        repeat("");
                        setReset(null);
                        inform("Senha alterada. Entre com a nova senha.");
                      } catch (e) {
                        fail(e.message);
                      } finally {
                        wait(false);
                      }
                    }}
                  />
                </>
              )}
              {!!error && <T color={rust}>{error}</T>}
              <Btn
                label="Voltar para entrar"
                light
                disabled={busy}
                action={() => {
                  setReset(null);
                  type("");
                  repeat("");
                  fail("");
                }}
              />
            </View>
          ) : (
            <View style={card}>
              <T book bold size={25}>
                {create ? "Criar conta" : "Entrar"}
              </T>
              {!!notice && !create && <T color={sage}>{notice}</T>}
              {create && (
                <Field
                  label="Convite de cadastro"
                  placeholder="Link ou código"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={registration}
                  onChangeText={invite}
                />
              )}
              {create && (
                <Field
                  label="Seu nome"
                  value={name}
                  onChangeText={setName}
                  autoComplete="name"
                />
              )}
              <Field
                label="E-mail ou login"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                value={identifier}
                onChangeText={identify}
              />
              <Field
                label="Senha"
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry={!show}
                autoComplete={create ? "new-password" : "current-password"}
                value={password}
                onChangeText={type}
                placeholder={create ? "Pelo menos 12 caracteres" : ""}
                returnKeyType="go"
                onSubmitEditing={() => {
                  if (
                    !busy &&
                    password &&
                    identifier.trim() &&
                    (!create || (name.trim() && registration.trim()))
                  )
                    submit(false);
                }}
                trailing={
                  <B
                    action={() => see(!show)}
                    label={show ? "Ocultar senha" : "Mostrar senha"}
                    style={{
                      position: "absolute",
                      right: 1,
                      bottom: 1,
                      width: 47,
                      height: 47,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Feather
                      name={show ? "eye-off" : "eye"}
                      size={21}
                      color={sage}
                    />
                  </B>
                }
              />
              {!!error && <T color={rust}>{error}</T>}
              <Btn
                label={
                  busy ? "Aguarde…" : create ? "Cadastrar" : "Entrar na conta"
                }
                disabled={
                  busy ||
                  (create &&
                    (!registration.trim() ||
                      !name.trim() ||
                      !identifier.trim() ||
                      !password))
                }
                action={() => submit(false)}
              />
              {!create && quick && (
                <Btn
                  label="Entrar com biometria"
                  icon="unlock"
                  light
                  disabled={busy}
                  action={() => submit(true)}
                />
              )}
              {!create && (
                <B
                  style={{
                    minHeight: 44,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                  disabled={busy}
                  label="Esqueci minha senha"
                  action={() => {
                    setReset("");
                    setMailReady(null);
                    setRecoveryStep("request");
                    type("");
                    fail("");
                    inform("");
                    see(false);
                  }}
                >
                  <T color={rust}>Esqueci minha senha</T>
                </B>
              )}
            </View>
          )}
          {reset === null && (
            <B
              style={{
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
              }}
              label={create ? "Já tenho conta" : "Criar minha conta"}
              disabled={busy}
              action={() => {
                toggle(!create);
                type("");
                see(false);
                fail("");
              }}
            >
              <T color={rust} bold>
                {create ? "Já tenho conta" : "Criar minha conta"}
              </T>
            </B>
          )}
          {reset !== null ? null : ticket ? (
            <Btn
              label="Ignorar convite de cozinha"
              light
              action={() => setTicket("")}
            />
          ) : create && !registration ? (
            <T size={14} color={muted}>
              Peça um convite de cadastro ao administrador.
            </T>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function Access({ api, user, confirm, logout, tell }) {
  const [keys, show] = useState([]),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function update(fn) {
    wait(true);
    fail("");
    try {
      if (fn) await fn();
      show(await api("account", { op: "keys" }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    update();
  }, []);
  return (
    <View style={card}>
      <T bold>{user.login}</T>
      <T color={muted}>
        Use o rosto, a digital ou o desbloqueio do aparelho para entrar com uma
        chave de acesso.
      </T>
      {!!error && <T color={rust}>{error}</T>}
      <Btn
        icon="unlock"
        label={keys.length ? "Adicionar chave de acesso" : "Ativar biometria"}
        disabled={busy}
        action={() =>
          update(async () => {
            await biometric(user.token, user.id);
            tell("Chave de acesso ativada.");
          })
        }
      />
      {keys.map((k, i) => (
        <Btn
          key={k.id}
          label={
            "Remover chave " +
            (i + 1) +
            " · " +
            new Date(k.created).toLocaleDateString("pt-BR")
          }
          light
          disabled={busy}
          action={() =>
            confirm([
              "Desativar esta chave de acesso?",
              () =>
                update(async () => {
                  await api("account", { op: "forget", id: k.id });
                  await rememberKey(user.id, k.id, true);
                }),
              "Desativar",
            ])
          }
        />
      ))}
      <Btn label="Sair da conta" light action={logout} />
    </View>
  );
}
function useChef(identity, api, setQuota, tell, confirm) {
  const key = "chez:threads:" + identity.id;
  const [threads, setThreads] = useState([]),
    [ready, setReady] = useState(false),
    [selected, select] = useState(""),
    [overlay, popup] = useState(false),
    [pending, wait] = useState(""),
    [error, fail] = useState(null);
  const consent = useRef(false),
    writes = useRef(Promise.resolve()),
    locked = useRef(false);
  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!live) return;
        const rows = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(rows)) throw Error();
        setThreads(rows);
        select(rows[0]?.id || "");
        setReady(true);
      })
      .catch(() => tell("Não foi possível abrir as conversas neste aparelho."));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const saved = threads.filter(
      (t) => t.messages.length || t.draft || t.recipeId,
    );
    writes.current = writes.current
      .then(() => AsyncStorage.setItem(key, JSON.stringify(saved)))
      .catch(() => tell("Sem espaço para salvar a conversa."));
  }, [threads, ready]);
  const active = threads.find((t) => t.id === selected);
  function start(recipe) {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    const thread = {
      id,
      recipeId: recipe?.id,
      title: recipe?.title || "",
      messages: [],
      draft: "",
    };
    setThreads((old) => [
      thread,
      ...old.filter(
        (t) => t.messages.length || t.draft || t.recipeId || t.id === pending,
      ),
    ]);
    select(id);
    fail(null);
  }
  function change(id, fn) {
    setThreads((old) => old.map((t) => (t.id === id ? fn(t) : t)));
  }
  async function submit(recipe) {
    if (locked.current || !active?.draft.trim()) return;
    locked.current = true;
    const { id, messages } = active,
      request = active.draft.trim();
    wait(id);
    fail(null);
    change(id, (t) => ({
      ...t,
      draft: "",
      title: t.title || request.slice(0, 64),
      messages: [...messages, { from: "you", text: request }],
    }));
    try {
      const result = await api("openai", {
        request,
        options: [],
        history: messages.slice(-6),
        recipe: recipe
          ? {
              title: recipe.title,
              ingredients: recipe.ingredients,
              steps: recipe.steps,
            }
          : null,
      });
      change(id, (t) => ({
        ...t,
        messages: [...t.messages, { from: "chef", text: result.text }],
      }));
      setQuota(result.quota);
    } catch (e) {
      change(id, (t) => ({ ...t, messages, draft: request }));
      fail({ id, message: e.message });
      api("quota", {})
        .then(setQuota)
        .catch(() => {});
    } finally {
      locked.current = false;
      wait("");
    }
  }
  return {
    threads,
    active,
    ready,
    overlay,
    popup,
    pending,
    error,
    select: (id) => {
      select(id);
      setThreads((old) => [
        ...old.filter((t) => t.id === id),
        ...old.filter((t) => t.id !== id),
      ]);
    },
    start,
    write: (draft) => change(selected, (t) => ({ ...t, draft })),
    open: (recipe) => {
      if (recipe || !active) start(recipe);
      popup(true);
    },
    remove: (id) =>
      confirm([
        "Excluir esta conversa deste aparelho?",
        () => {
          const keep = threads.filter((t) => t.id !== id);
          setThreads((old) => old.filter((t) => t.id !== id));
          if (selected === id) select(keep[0]?.id || "");
        },
        "Excluir",
      ]),
    send: (recipe) => {
      if (consent.current && (!recipe || active.messages.length))
        return submit(recipe);
      confirm([
        "Conversar com o Chef?",
        () => {
          consent.current = true;
          submit(recipe);
        },
        "Enviar",
        recipe
          ? "A OpenAI receberá as mensagens recentes e a receita selecionada."
          : "A OpenAI receberá suas mensagens recentes para responder.",
      ]);
    },
  };
}
function Conversation({ chat, recipes, quota, close }) {
  const ref = useRef(null);
  const t = chat.active;
  const recipe = recipes.find((r) => r.id === t?.recipeId);
  const loading = !!t && chat.pending === t.id;
  return (
    <View
      style={{
        flex: 1,
        gap: 12,
        padding: 16,
        backgroundColor: paper,
        borderTopLeftRadius: 25,
        borderTopRightRadius: 25,
      }}
    >
      <View style={between}>
        <View style={{ ...row, flex: 1 }}>
          <I n="coffee" c={sage} />
          <T book bold size={22}>
            Chef da casa
          </T>
        </View>
        <Circle icon="plus" label="Nova conversa" action={() => chat.start()} />
        <Circle
          icon={chat.overlay ? "x" : "arrow-left"}
          label={chat.overlay ? "Fechar conversa" : "Voltar às conversas"}
          action={close}
        />
      </View>
      {recipe && (
        <T size={14} bold color={sage}>
          {recipe.title}
        </T>
      )}
      <ScrollView
        key={t?.id}
        ref={ref}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          ref.current?.scrollToEnd({ animated: false })
        }
        style={{ flex: 1 }}
        contentContainerStyle={{ gap: 12, paddingVertical: 6 }}
      >
        {!t?.messages.length && (
          <View style={{ gap: 10, paddingVertical: 14 }}>
            <T book bold size={24}>
              {recipe ? "O que quer mudar na receita?" : "Como posso ajudar?"}
            </T>
            {(recipe
              ? ["Como faço meia receita?", "O que posso preparar antes?"]
              : ["Ideias para o jantar", "Como aproveitar sobras de arroz?"]
            ).map((x) => (
              <B
                key={x}
                action={() => chat.write(x)}
                style={{ ...card, padding: 13 }}
              >
                <T color={sage}>{x}</T>
              </B>
            ))}
          </View>
        )}
        {t?.messages.map((m, i) => (
          <View
            key={i}
            style={{
              padding: 14,
              gap: 6,
              borderRadius: 18,
              alignSelf: m.from === "chef" ? "flex-start" : "flex-end",
              maxWidth: "94%",
              backgroundColor: m.from === "chef" ? "#eaf1e8" : cream,
            }}
          >
            <T size={13} bold color={sage}>
              {m.from === "chef" ? "Chef" : "Você"}
            </T>
            <T selectable style={{ lineHeight: 23 }}>
              {m.text}
            </T>
          </View>
        ))}
        {loading && <T color={sage}>Preparando resposta…</T>}
      </ScrollView>
      {chat.error && chat.error.id === t?.id && (
        <T color={rust}>{chat.error.message}</T>
      )}
      {quota?.percent === 0 ? (
        <T>Seu acesso ao Chef será renovado no próximo mês.</T>
      ) : null}
      <View
        style={{
          ...row,
          backgroundColor: "white",
          padding: 7,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: line,
        }}
      >
        <TextInput
          accessibilityLabel="Mensagem"
          placeholder="Escreva uma mensagem"
          placeholderTextColor={muted}
          style={{
            flex: 1,
            minHeight: 44,
            maxHeight: 116,
            padding: 8,
            color: ink,
            fontSize: 16,
          }}
          multiline
          maxLength={900}
          value={t?.draft || ""}
          editable={!loading}
          onChangeText={chat.write}
        />
        <B
          label="Enviar ao Chef"
          disabled={!t?.draft.trim() || !!chat.pending || quota?.percent === 0}
          action={() => chat.send(recipe)}
          style={{
            width: 48,
            height: 48,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: rust,
          }}
        >
          <I n="arrow-up" c="white" />
        </B>
      </View>
    </View>
  );
}
function Usage({ quota, setQuota, api, confirm }) {
  const [mode, open] = useState(""),
    [code, type] = useState(""),
    [report, set] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function run(body = {}) {
    wait(true);
    fail("");
    try {
      const q = await api("quota", {});
      setQuota(q);
      if (body.op) {
        const r = await api("usage", body);
        set(r);
        open("report");
        type("");
        setQuota(await api("quota", {}));
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    const id = setInterval(() => {
      if (!busy)
        run(
          mode === "report" && report
            ? { op: "view", month: report.month }
            : {},
        );
    }, 60000);
    return () => clearInterval(id);
  }, [busy, mode, report]);
  const pct = quota?.percent;
  const month = (d) => {
    let t = new Date(report.month + "-01T00:00Z");
    t.setUTCMonth(t.getUTCMonth() + d);
    run({ op: "view", month: t.toISOString().slice(0, 7) });
  };
  return (
    <View style={card}>
      <View style={between}>
        <T bold book size={21}>
          Chef da casa
        </T>
        <B
          label="Atualizar disponibilidade"
          action={() =>
            run(mode === "report" ? { op: "view", month: report.month } : {})
          }
        >
          <I n="refresh-cw" c={sage} />
        </B>
      </View>
      {typeof pct === "number" ? (
        <>
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Chef disponível neste mês"
            accessibilityValue={{ min: 0, max: 100, now: pct }}
            style={{
              backgroundColor: cream,
              height: 12,
              borderRadius: 6,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: pct + "%",
                height: 12,
                backgroundColor: pct > 15 ? sage : rust,
                borderRadius: 6,
              }}
            />
          </View>
          <T bold color={sage}>
            {pct}% disponível para você neste mês
          </T>
        </>
      ) : (
        <T color={muted}>Sem conexão com o Chef.</T>
      )}
      {!!quota?.alert && (
        <T bold color={rust}>
          {quota.alert}
        </T>
      )}
      {quota?.admin ? (
        <Btn
          light
          disabled={busy}
          label={mode === "report" ? "Fechar painel" : "Painel administrativo"}
          action={() => (mode === "report" ? open("") : run({ op: "view" }))}
        />
      ) : quota?.claimable ? (
        <B action={() => open(mode ? "" : "claim")}>
          <T size={13} color={muted}>
            {mode ? "Cancelar" : "Ativar acesso administrativo"}
          </T>
        </B>
      ) : null}
      {mode === "claim" && (
        <>
          <Field
            label="Código de ativação"
            value={code}
            onChangeText={type}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Btn
            label="Ativar painel"
            disabled={busy || !code.trim()}
            action={() => run({ op: "claim", code: code.trim() })}
          />
        </>
      )}
      {!!error && <T color={rust}>{error}</T>}
      {mode === "report" && report && (
        <>
          <AccountLinks {...{ report, run, busy, confirm, api }} />
          <T book bold size={22}>
            Uso por pessoa
          </T>
          <View style={between}>
            <B disabled={busy} action={() => month(-1)}>
              <T color={rust}>Anterior</T>
            </B>
            <T bold>{report.month.split("-").reverse().join("/")}</T>
            <B
              disabled={busy || report.month >= report.current}
              action={() => month(1)}
            >
              <T color={report.month >= report.current ? muted : rust}>
                Próximo
              </T>
            </B>
          </View>
          {report.rows.map((r, i) => (
            <View
              key={i}
              style={{
                gap: 4,
                borderTopWidth: 1,
                borderColor: cream,
                paddingTop: 10,
              }}
            >
              <T bold>
                {r.name} · {r.login}
              </T>
              <T color={sage}>
                {r.kind === "chef"
                  ? "Chef disponível"
                  : "Participação nas digitalizações"}{" "}
                · {r.percent}%
              </T>
            </View>
          ))}
          {!report.rows.length && <T>Sem atividade neste mês.</T>}
        </>
      )}
    </View>
  );
}
function Destinations({ recipe, api, close, tell, lock }) {
  const short = useWindowDimensions().height < 480;
  const [items, set] = useState(null),
    [selected, choose] = useState([]),
    [done, mark] = useState([]),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function load() {
    fail("");
    try {
      const r = await api("kitchen", {
        op: "destinations",
        localId: recipe.id,
      });
      set(r.items);
      mark(r.items.filter((x) => x.sent).map((x) => x.id));
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const available = (items || []).filter((c) => !done.includes(c.id));
  async function publish() {
    if (!selected.length || lock.current) return;
    lock.current = true;

    wait(true);
    fail("");
    const failed = [],
      errors = [];
    try {
      for (const k of selected) {
        try {
          await api("kitchen", { op: "publish", k, ...payload(recipe) });
          mark((old) => [...old, k]);
        } catch (e) {
          if (e.status === 409) mark((old) => [...old, k]);
          else {
            failed.push(k);
            errors.push(items.find((i) => i.id === k).name + ": " + e.message);
          }
        }
      }
      if (!failed.length) {
        close();
        tell("Receita compartilhada.");
      } else {
        choose(failed);
        fail(errors.join("\n"));
      }
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <View
      style={{
        position: "absolute",
        inset: 0,
        justifyContent: "flex-end",
        backgroundColor: "#25190966",
      }}
    >
      <Pressable
        accessibilityLabel="Fechar seleção"
        disabled={busy}
        style={{ flex: 1 }}
        onPress={close}
      />
      <View
        accessibilityViewIsModal
        style={{
          ...card,
          width: "100%",
          maxWidth: 550,
          alignSelf: "center",
          padding: short ? 10 : 20,
          gap: short ? 4 : 12,
          maxHeight: short ? "100%" : "90%",
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
        }}
      >
        <T book bold size={24}>
          Compartilhar receita
        </T>
        <ScrollView contentContainerStyle={{ gap: 10 }}>
          {!short && <T bold>{recipe.title}</T>}
          {!short && !!items?.length && (
            <T color={muted} size={14}>
              Cada cozinha recebe uma cópia com a autoria e a foto do prato.
              Suas notas e páginas ficam privadas.
            </T>
          )}
          {!items && !error && <T>Buscando cozinhas…</T>}
          {items?.length === 0 && (
            <T>Você ainda não participa de uma cozinha.</T>
          )}
          {!!items?.length && (
            <View style={{ gap: 10 }}>
              <View style={between}>
                <T bold>Cozinhas</T>
                {available.length > 1 && (
                  <B
                    action={() =>
                      choose(
                        selected.length === available.length
                          ? []
                          : available.map((c) => c.id),
                      )
                    }
                    disabled={busy}
                    style={{ minHeight: 48, justifyContent: "center" }}
                  >
                    <T bold color={rust} size={14}>
                      {selected.length === available.length
                        ? "Limpar seleção"
                        : "Selecionar todas"}
                    </T>
                  </B>
                )}
              </View>
              {items.map((c) => {
                const sent = done.includes(c.id),
                  on = selected.includes(c.id);
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="checkbox"
                    accessibilityLabel={c.name}
                    aria-checked={sent || on}
                    aria-disabled={busy || sent}
                    accessibilityState={{
                      checked: sent || on,
                      disabled: busy || sent,
                    }}
                    disabled={busy || sent}
                    onPress={() =>
                      choose((old) =>
                        on ? old.filter((id) => id !== c.id) : [...old, c.id],
                      )
                    }
                    style={{
                      ...row,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      minHeight: 54,
                      borderRadius: 14,
                      borderWidth: 1,
                      borderColor: on ? sage : line,
                      backgroundColor: sent ? cream : on ? "#e9f0e7" : "white",
                    }}
                  >
                    <T bold color={sent ? muted : ink} style={{ flex: 1 }}>
                      {c.name}
                    </T>
                    {sent ? (
                      <T size={13} color={sage}>
                        Já compartilhada
                      </T>
                    ) : (
                      <View
                        style={{
                          borderWidth: 1.5,
                          borderRadius: 6,
                          width: 23,
                          height: 23,
                          alignItems: "center",
                          justifyContent: "center",
                          borderColor: on ? sage : "#b6ad9e",
                          backgroundColor: on ? sage : "white",
                        }}
                      >
                        {on && <I n="check" s={17} c="white" />}
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          )}
          {!!error && <T color={rust}>{error}</T>}
        </ScrollView>
        <View style={short ? { ...row, gap: 8 } : { gap: 12 }}>
          {" "}
          {!items && error ? (
            <Btn label="Tentar novamente" action={load} />
          ) : (
            !!available.length && (
              <Btn
                style={short ? { flex: 1 } : null}
                icon="share-2"
                label={
                  busy
                    ? "Compartilhando…"
                    : selected.length
                      ? "Compartilhar (" + selected.length + ")"
                      : "Compartilhar"
                }
                disabled={busy || !selected.length}
                action={publish}
              />
            )
          )}
          <Btn light label="Fechar" disabled={busy} action={close} />
        </View>
      </View>
    </View>
  );
}
function InviteActions({ kind, id, url, code, api, busy }) {
  const [mode, setMode] = useState(""),
    [to, setTo] = useState(""),
    [note, setNote] = useState(""),
    [sending, setSending] = useState(false);
  const lock = useRef(false);
  const disabled = busy || sending;
  async function send() {
    if (lock.current || disabled) return;
    const address = to.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return setNote("Confira o e-mail do destinatário.");
    lock.current = true;
    setSending(true);
    setNote("");
    try {
      await api("inviteEmail", { kind, id, to: address });
      setTo("");
      setMode("");
      setNote("Convite enviado para " + address + ".");
    } catch (e) {
      setNote(
        e.known
          ? e.message
          : "Não foi possível confirmar o envio. Confira antes de repetir.",
      );
    } finally {
      lock.current = false;
      setSending(false);
    }
  }
  async function share() {
    setNote("");
    try {
      if (Platform.OS !== "web") await Share.share({ message: url });
      else if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        setNote("Link copiado.");
      }
    } catch (e) {
      if (e.name !== "AbortError") setMode("link");
    }
  }
  return (
    <View style={{ gap: 9 }}>
      {mode === "email" ? (
        <>
          <Field
            label="E-mail do destinatário"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            editable={!disabled}
            value={to}
            onChangeText={(v) => {
              setTo(v);
              setNote("");
            }}
          />
          <Btn
            icon="mail"
            label={sending ? "Enviando…" : "Enviar convite"}
            action={send}
            disabled={disabled || !to.trim()}
          />
          <Btn
            light
            label="Cancelar"
            disabled={disabled}
            action={() => {
              setMode("");
              setTo("");
              setNote("");
            }}
          />
        </>
      ) : (
        <>
          <Btn
            light
            icon="mail"
            label="Convidar por e-mail"
            disabled={disabled}
            action={() => {
              setMode("email");
              setNote("");
            }}
          />
          <Btn
            light
            icon="share-2"
            label="Compartilhar link"
            disabled={disabled}
            action={share}
          />
          <B
            style={{ minHeight: 44, justifyContent: "center" }}
            action={() => setMode(mode === "link" ? "" : "link")}
          >
            <T color={sage}>
              {mode === "link"
                ? "Ocultar"
                : code
                  ? "Ver link e código"
                  : "Ver link"}
            </T>
          </B>
          {mode === "link" && (
            <>
              <T selectable size={13}>
                {url}
              </T>
              {!!code && (
                <T selectable size={13}>
                  {code}
                </T>
              )}
            </>
          )}
        </>
      )}
      {!!note && (
        <T
          color={mode === "email" ? rust : sage}
          accessibilityLiveRegion="polite"
        >
          {note}
        </T>
      )}
    </View>
  );
}
function AccountLinks({ report, run, busy, confirm, api }) {
  const [login, identify] = useState(""),
    [link, show] = useState(""),
    [sending, wait] = useState(false);
  const [msg, say] = useState("");
  const send = async (url) => {
    try {
      if (Platform.OS !== "web") await Share.share({ message: url });
      else if (navigator.share) await navigator.share({ url });
      else {
        await navigator.clipboard.writeText(url);
        say("Link copiado.");
      }
    } catch (e) {
      if (e.name !== "AbortError") say("Selecione o link para copiá-lo.");
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <T book bold size={21}>
        Recuperação de senha
      </T>
      <T color={muted} size={14}>
        Confirme a identidade da pessoa antes de enviar. Cada link vale por uma
        hora e substitui o anterior.
      </T>
      <Field
        label="Login da conta"
        editable={!sending}
        autoCapitalize="none"
        autoCorrect={false}
        value={login}
        onChangeText={(v) => {
          identify(v);
          show("");
          say("");
        }}
      />
      <Btn
        light
        label="Gerar link de recuperação"
        disabled={busy || sending || !login.trim()}
        action={async () => {
          wait(true);
          show("");
          say("");
          try {
            show((await api("account", { op: "issueReset", login })).link);
          } catch (e) {
            say(e.message);
          } finally {
            wait(false);
          }
        }}
      />
      {!!link && (
        <>
          <T selectable size={14}>
            {link}
          </T>
          <Btn label="Compartilhar link privado" action={() => send(link)} />
        </>
      )}
      <T book bold size={21}>
        Convites de cadastro
      </T>
      <T color={muted} size={14}>
        Cada convite cria uma conta, vale por sete dias e não inclui acesso a
        cozinhas.
      </T>
      <Btn
        label="Gerar convite de cadastro"
        icon="user-plus"
        disabled={busy}
        action={() => {
          say("");
          run({ op: "issue", month: report.month });
        }}
      />
      {!!msg && <T color={sage}>{msg}</T>}
      {report.invites?.map((i) => (
        <View
          key={i.id}
          style={{
            gap: 10,
            padding: 12,
            backgroundColor: paper,
            borderRadius: 14,
          }}
        >
          <T bold>Convite · {i.id.slice(0, 6)}</T>
          <T size={14} color={muted}>
            Válido até {new Date(i.expires).toLocaleDateString("pt-BR")}
          </T>
          <InviteActions
            kind="registration"
            id={i.id}
            url={i.link}
            api={api}
            busy={busy}
          />
          <B
            disabled={busy}
            action={() =>
              confirm([
                "Revogar este convite de cadastro?",
                () => run({ op: "revoke", id: i.id, month: report.month }),
                "Revogar",
              ])
            }
          >
            <T color={rust} bold>
              Revogar convite
            </T>
          </B>
        </View>
      ))}
    </View>
  );
}
