import { norm } from "./book";
export function suggestions(list, request) {
  const s = norm(request);
  const max = s.match(/(\d+)\s*min/)?.[1];
  const oven = /sem forno|sem usar o forno/.test(s);
  const stop = new Set(
    "para fazer tenho quero hoje receita com casa minutos min sem usar forno algo que uma meu ate disponivel de nao".split(
      " ",
    ),
  );
  const tokens = (t) => [
    ...new Set(
      norm(t)
        .match(/[a-z]{3,}/g)
        ?.filter((w) => !stop.has(w))
        .map((w) => w.replace(/s$/, "")) || [],
    ),
  ];
  const terms = tokens(s);
  const docs = list.map((r) => ({
    r,
    words: new Set(
      tokens([r.title, r.ingredients, r.tags, r.section].join(" ")),
    ),
  }));
  const weights = terms.map((w) =>
    Math.log(1 + docs.length / (1 + docs.filter((d) => d.words.has(w)).length)),
  );
  return docs
    .filter(
      ({ r }) =>
        (!max || (Number(r.time) > 0 && Number(r.time) <= Number(max))) &&
        (!oven ||
          (!/forno|asse |assar|assadeira/.test(norm(r.steps)) &&
            r.steps.trim())),
    )
    .map(({ r, words }) => {
      const matched = terms.filter((w) => words.has(w));
      return {
        r,
        matched,
        score: terms.reduce(
          (n, w, i) => n + (words.has(w) ? weights[i] : 0),
          0,
        ),
      };
    })
    .filter((d) => !terms.length || d.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);
}
