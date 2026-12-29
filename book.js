export const covers = [
  require("./assets/1473093295043-cdd812d0e601.jpg"),
  require("./assets/1512621776951-a57141f2eefd.jpg"),
  require("./assets/1528207776546-365bb710ee93.jpg"),
  require("./assets/1547592180-85f173990554.jpg"),
  require("./assets/1578985545062-69928b1d9587.jpg"),
  require("./assets/1604382355076-af4b0eb60143.jpg"),
];
export const norm = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const split = (s) =>
  s
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
export const lines = (s) =>
  s
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
export const blank = {
  title: "",
  author: "",
  section: "",
  tags: "",
  time: "",
  servings: "",
  ingredients: "",
  steps: "",
  note: "",
  pages: [],
};
const items = [
  [
    0,
    "Gravatinha ao pesto",
    "Tia Clara",
    "Massas",
    "rápida, vegetariana",
    "25",
    "4",
    "400 g de macarrão gravatinha|2 xícaras de manjericão|1 dente de alho|½ xícara de azeite|½ xícara de parmesão ralado|1 xícara de tomates-cereja|Sal a gosto",
    "Cozinhe o macarrão em água salgada pelo tempo da embalagem. Reserve uma concha da água.|Triture o manjericão com o alho, o azeite e o parmesão até obter um molho cremoso.|Escorra a massa. Fora do fogo, misture o pesto e um pouco da água reservada. Finalize com os tomates cortados ao meio.",
    "Na casa da tia Clara, o manjericão vinha direto da horta da varanda.",
  ],
  [
    4,
    "Bolo de chocolate",
    "Vó Lúcia",
    "Doces",
    "festa, café da tarde",
    "55",
    "10",
    "3 ovos|1 xícara de açúcar|½ xícara de óleo|1 xícara de leite|2 xícaras de farinha de trigo|½ xícara de cacau|1 colher de sopa de fermento|200 g de chocolate|100 g de creme de leite",
    "Aqueça o forno a 180 °C e unte uma forma média.|Bata ovos, açúcar, óleo e leite. Incorpore farinha, cacau e fermento.|Asse por cerca de 35 minutos, até que o palito saia limpo. Espere esfriar.|Derreta o chocolate em banho-maria, misture o creme de leite e cubra o bolo.",
    "O bolo dos nossos aniversários.",
  ],
  [
    2,
    "Panquecas com frutas",
    "Rafa",
    "Café da manhã",
    "rápida, doce",
    "20",
    "2",
    "1 ovo|1 xícara de leite|1 xícara de farinha de trigo|1 colher de sopa de açúcar|1 colher de chá de fermento|1 colher de sopa de manteiga|Frutas a gosto",
    "Misture o ovo e o leite com farinha, açúcar e fermento.|Unte a frigideira com manteiga e despeje pequenas conchas da massa. Vire quando surgirem bolhas e doure o outro lado.|Sirva com as frutas.",
    "",
  ],
  [
    5,
    "Pizza de domingo",
    "Pai",
    "Massas",
    "forno, jantar",
    "90",
    "4",
    "300 g de farinha|180 ml de água morna|5 g de fermento biológico seco|1 colher de chá de sal|1 colher de sopa de azeite|½ xícara de molho de tomate|200 g de muçarela|Orégano a gosto",
    "Misture farinha, água, fermento, sal e azeite. Sove por 10 minutos.|Cubra e deixe crescer até dobrar de tamanho, cerca de uma hora. Preaqueça o forno a 250 °C.|Abra a massa numa assadeira. Cubra com molho, queijo e orégano. Asse até dourar, cerca de 15 minutos.",
    "",
  ],
  [
    1,
    "Salada da horta",
    "Bia",
    "Saladas",
    "rápida, sem forno",
    "10",
    "2",
    "1 xícara de grão-de-bico cozido|2 xícaras de folhas lavadas|1 pepino|1 tomate|1 limão|2 colheres de azeite|Sal a gosto",
    "Fatie o pepino e o tomate. Junte às folhas com o grão-de-bico.|Misture o suco do limão com azeite e sal. Tempere na hora de servir.",
    "",
  ],
  [
    3,
    "Bowl de legumes",
    "Bia",
    "Almoço",
    "vegetariana, sobras",
    "15",
    "2",
    "2 xícaras de arroz cozido|1 cenoura|1 abobrinha|1 xícara de tomate-cereja|1 colher de azeite|Sal a gosto",
    "Corte os legumes em cubos pequenos.|Refogue a cenoura em azeite por 5 minutos. Adicione a abobrinha e o tomate e cozinhe até ficarem macios.|Junte o arroz, aqueça bem e ajuste o sal.",
    "",
  ],
];
export const initial = {
  name: "Minha família",
  large: false,
  recipes: items.map(
    ([
      cover,
      title,
      author,
      section,
      tags,
      time,
      servings,
      ingredients,
      steps,
      note,
    ]) => ({
      ...blank,
      id: String(cover),
      cover,
      title,
      author,
      section,
      tags,
      time,
      servings,
      ingredients: ingredients.replaceAll("|", "\n"),
      steps: steps.replaceAll("|", "\n"),
      note,
      fav: cover === 4 || cover === 0,
    }),
  ),
};
export function transcribe(text) {
  const rows = lines(text),
    head = rows.findIndex((x) => /^ingredientes/i.test(x)),
    prep = rows.findIndex((x) =>
      /^(modo de (preparo|fazer)|preparo|como fazer)/i.test(x),
    );
  return {
    title: head > 0 ? rows[0] : "",
    ingredients: rows.slice(head + 1, prep < 0 ? undefined : prep).join("\n"),
    steps: prep < 0 ? "" : rows.slice(prep + 1).join("\n"),
  };
}
