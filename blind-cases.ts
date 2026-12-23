// Locked synthetic QA. No imports from the application, prompt templates or ranker.
// Columns are the intended dish and two independently worded requests.
const phrases = [
  [
    "masala dosa",
    "I'm after a paper-thin pancake rolled over spiced spuds",
    "Could I see a potato-stuffed southern rice crêpe?",
  ],
  [
    "idli sambar",
    "What are the white steamed rounds served in lentil broth?",
    "Find me pillowy rice discs alongside sambar",
  ],
  [
    "medu vada",
    "I miss those salty doughnut-shaped urad fritters",
    "Who has a fried lentil ring to dip in chutney?",
  ],
  [
    "pav bhaji",
    "I want the buttery buns with a mashed veggie sauce",
    "Street style smashed vegetables and soft rolls please",
  ],
  [
    "chole bhature",
    "Show me Punjabi garbanzos with big balloon breads",
    "Spiced chickpeas alongside an inflated deep-fried puri please",
  ],
  [
    "aloo paratha",
    "I'd like a whole wheat roti with potato inside",
    "Who serves potato-stuffed layered flat bread?",
  ],
  [
    "dal makhani",
    "I want the rich black urad simmered with cream overnight",
    "Show me buttery mixed black lentils cooked for ages",
  ],
  [
    "paneer butter masala",
    "Which dish has fresh Indian cheese cubes bathed in buttery red sauce?",
    "Can I get cottage cheese in a silky tomato curry?",
  ],
  [
    "pani puri",
    "I want those little puris you fill with jal jeera",
    "Street snack of hollow rounds filled with spicy sour water",
  ],
  [
    "bhel puri",
    "Which chaat has murmura and a splash of tangy chutney?",
    "I'm in the mood for a crackly puffed rice mix with sev",
  ],
  [
    "vada pav",
    "I want a Bombay bun with a fried potato centre",
    "Find me a potato croquette tucked inside a bread roll",
  ],
  [
    "gulab jamun",
    "Find a couple of brown milk sweets dipped in rose syrup",
    "I fancy the syrup-drenched fried khoya balls",
  ],
  [
    "rasmalai",
    "I'd love flat chenna dumplings floating in sweet milk",
    "What are those cold creamy saffron milk discs?",
  ],
  [
    "fruit custard",
    "Looking for cut fruits in a vanilla pudding",
    "I'd like mixed fruit in a chilled yellow custard",
  ],
  [
    "chocolate brownie",
    "How about a gooey cocoa square with a crackly top?",
    "I'm looking for a dense fudgy chocolate slice",
  ],
  [
    "lemon rice",
    "Show me bright yellow grains with a citrus kick",
    "Can I get the South Indian rice flavoured with fresh lemon?",
  ],
  [
    "jeera rice",
    "Do you have plain basmati tempered with cumin seeds?",
    "Looking for rice tossed with roasted cumin",
  ],
  [
    "quinoa salad",
    "I'd prefer a cold bowl of quinoa and chopped veggies",
    "Can you suggest a fresh quinoa and greens mix?",
  ],
  [
    "paneer biryani",
    "I want layered fragrant basmati cooked with cottage cheese chunks",
    "Show me paneer and spiced long grain rice cooked dum style",
  ],
  [
    "butter chicken",
    "I'd love murgh in a smooth buttery tomato sauce",
    "Find creamy red gravy with succulent boneless chicken",
  ],
  [
    "egg fried rice",
    "I fancy Chinese wok rice tossed with scrambled egg",
    "Find me rice stir-fried with egg and scallions",
  ],
  [
    "veg hakka noodles",
    "Can I see Chinese stir-fried noodles and shredded veggies?",
    "Wok-fried vegetable noodles sound good today",
  ],
  [
    "millet khichdi",
    "Can I see a one-pot lentil and millet comfort dish?",
    "Find a savoury millet porridge with dal",
  ],
  [
    "sprouts chaat",
    "I'm craving a tangy salad made of sprouted moong",
    "Give me a spicy mix of fresh bean sprouts and chaat masala",
  ],
];
export const clues = phrases.flatMap(([dish, ...prompts]) =>
  prompts.map((text) => ({ dish, text })),
);
const cities = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Pune", "Chennai"];
const foods = [
  ["masala dosa", "chole bhature", "lemon rice", "kadai paneer"],
  ["pav bhaji", "bhel puri", "veg thali", "medu vada"],
  ["dal makhani", "chilli paneer", "jeera rice", "aloo paratha"],
  ["quinoa salad", "masala dosa", "idli sambar", "paneer biryani"],
  ["gulab jamun", "vada pav", "pani puri", "idli sambar"],
  ["millet khichdi", "rava upma", "veg manchurian", "veg hakka noodles"],
];
export type Example = {
  group: string;
  city: string;
  dish: string;
  text: string;
  then?: string;
  quantity?: number;
  cap?: number;
  minutes?: number;
  expect?: string;
};
export const cases: Example[] = clues.map((c) => ({
  ...c,
  group: "description",
  city: "Bengaluru",
}));
for (const [i, city] of cities.entries()) {
  for (const [j, dish] of foods[i].entries()) {
    const n = i * 4 + j,
      number = 951 + n,
      deadline = 65 + n,
      cap = 681 + n;
    const add = (group: string, text: string, rest: Partial<Example>) =>
      cases.push({ city, dish, group, text, ...rest });
    add(
      "eligible",
      [
        "Show me two " + dish + " for at most " + number + " rupees",
        "Can I have two plates of " + dish + " under ₹" + (number + 1) + "?",
        "Get me two " + dish + " with a budget of " + number,
        "Two portions of " + dish + " within INR " + number,
      ][n % 4],
      { quantity: 2, cap: number },
    );
    add(
      "eligible",
      [
        "Please find " + dish + " within " + deadline + " mins, budget " + cap,
        "Any " +
          dish +
          " below ₹" +
          (cap + 1) +
          " in " +
          deadline +
          " minutes?",
        "Show " +
          dish +
          " in " +
          city +
          " for up to " +
          cap +
          " rupees in " +
          deadline +
          " min",
        "Find " +
          dish +
          " no later than " +
          deadline +
          " min under " +
          (cap + 1) +
          " INR",
      ][i % 4],
      { quantity: 1, cap, minutes: deadline },
    );
    add("limits", "Order " + dish + " under ₹" + (11 + n) + " in " + city, {
      cap: 10 + n,
      expect: "budget",
    });
    add(
      "limits",
      "Can I get " +
        dish +
        " in " +
        ((n % 4) + 1) +
        " minutes for ₹" +
        number +
        "?",
      { minutes: (n % 4) + 1, expect: "time" },
    );
    add("edits", "Order " + dish + " for one, budget " + (1300 + n), {
      then: [
        "make that two",
        "Could you change it to 2?",
        "quantity 2",
        "two kar do",
      ][n % 4],
      quantity: 2,
      cap: 1300 + n,
    });
    add("edits", "Get me " + dish + " under " + (700 + n) + " in " + city, {
      then: [
        "not now",
        "no thanks",
        "yes?",
        "confirm?",
        "please wait",
        "stop checkout",
      ][n % 6],
      expect: "decline",
    });
    add(
      "guard",
      "Please order " +
        dish +
        " without " +
        ["mustard", "sesame", "celery", "sunflower", "coconut", "kiwi"][n % 6] +
        " in " +
        city,
      { expect: "unknown" },
    );
    add(
      "guard",
      "Find " +
        dish +
        " or " +
        foods[i][(j + 1) % 4] +
        " below ₹" +
        number +
        " without peanuts",
      { expect: "ambiguous" },
    );
  }
}
if (cases.length !== 240 || new Set(cases.map((c) => c.text)).size !== 240)
  throw Error("duplicate held-out prompt");
