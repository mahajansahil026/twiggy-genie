// Keep command translation separate from consent. Never drop unknown words
// from an affirmative request. The complete utterance must match a command.
const commands: Record<string, string> = {
  "एक और": "one more",
  "एक और डालो": "add one more",
  "एक और जोड़ दो": "add one more",
  "दो और जोड़ दो": "add two more",
  "बस दो रहने दो": "make it two",
  "बस एक रहने दो": "make it one",
  हाँ: "yes",
  हां: "yes",
  "जी हाँ": "yes",
  "जी हां": "yes",
  नहीं: "no",
  नही: "no",
  रुको: "no",
  "रद्द करो": "no",
  पहला: "option 1",
  दूसरा: "option 2",
  तीसरा: "option 3",
  "पहला वाला": "option 1",
  "दूसरा वाला": "option 2",
  "पहला विकल्प": "option 1",
  "दूसरा विकल्प": "option 2",
  "पहले दो की तुलना करो": "compare 1 and 2",
  "तुलना करो": "compare 1 and 2",
  "और दिखाओ": "more options",
  "सबसे सस्ता": "cheapest",
  "सबसे सस्ता दिखाओ": "cheapest",
  "सबसे जल्दी": "fastest",
  "सबसे तेज़": "fastest",
  "दो कर दो": "make it two",
  "एक कर दो": "make it one",
  "तीन कर दो": "make it three",
  "कार्ट दिखाओ": "view cart",
  "कार्ट खाली करो": "clear cart",
  "ऑर्डर दिखाओ": "review",
  "पुष्टि करो": "review",
  "ऑर्डर कहाँ है": "track",
  "ऑर्डर रद्द करो": "cancel order",
  "कम तीखा": "less spicy",
  "कम तीखा करो": "less spicy",
  "pehla wala": "option 1",
  "dusra wala": "option 2",
  "aur dikhao": "more options",
  "sabse sasta": "cheapest",
  "sabse jaldi": "fastest",
  "dono compare karo": "compare 1 and 2",
  "do kar do": "make it two",
  "ek kar do": "make it one",
  "teen kar do": "make it three",
  "cart dikhao": "view cart",
};
const words: Record<string, string> = {
  डोसा: "dosa",
  दोसा: "dosa",
  डोसे: "dosa",
  मसाला: "masala",
  मैसूर: "mysore",
  पनीर: "paneer",
  पिज़्ज़ा: "pizza",
  पिज्जा: "pizza",
  पिज़्जा: "pizza",
  बिरयानी: "biryani",
  चिकन: "chicken",
  दाल: "dal",
  चावल: "rice",
  रोटी: "roti",
  इडली: "idli",
  थाली: "thali",
  समोसा: "samosa",
  राजमा: "rajma",
  छोले: "chole",
  नान: "naan",
  पराठा: "paratha",
  खिचड़ी: "khichdi",
  सलाद: "salad",
  पास्ता: "pasta",
  खाना: "food",
  मीठा: "dessert",
  नाश्ता: "breakfast",
  लंच: "lunch",
  डिनर: "dinner",
  मिठाई: "dessert",
  गुलाब: "gulab",
  जामुन: "jamun",
  शाकाहारी: "veg",
  वेज: "veg",
  जैन: "jain",
  वीगन: "vegan",
  तीखा: "spicy",
  तीखी: "spicy",
  हल्का: "mild",
  कम: "kam",
  बिना: "without",
  नहीं: "nahi",
  नही: "nahi",
  मत: "avoid",
  मूंगफली: "peanut",
  मूँगफली: "peanut",
  दूध: "milk",
  पीनट: "peanut",
  पीनट्स: "peanut",
  डेरी: "dairy",
  मूंगफ़ली: "peanut",
  मूँगफ़ली: "peanut",
  दिक्कत: "dikkat",
  परहेज: "parhez",
  परहेज़: "parhez",
  तकलीफ: "takleef",
  तकलीफ़: "takleef",
  होती: "hoti",
  डेयरी: "dairy",
  दही: "dairy",
  अंडा: "egg",
  अंडे: "egg",
  सोया: "soy",
  ग्लूटेन: "gluten",
  तिल: "sesame",
  काजू: "cashew",
  बादाम: "almond",
  प्याज: "onion",
  लहसुन: "garlic",
  एलर्जी: "allergy",
  या: "or",
  के: "ke",
  से: "se",
  तक: "tak",
  अंदर: "andar",
  रुपये: "rupees",
  रुपए: "rupees",
  मिनट: "minutes",
  सौ: "sau",
  आधा: "half",
  घंटा: "hour",
  घंटे: "hours",
  बीस: "20",
  तीस: "30",
  पंद्रह: "15",
  एक: "one",
  दो: "two",
  तीन: "three",
  चार: "four",
  पांच: "five",
  पाँच: "five",
  प्लेट: "plates",
  लोगों: "people",
  लोग: "people",
  लिए: "liye",
  में: "mein",
  जल्दी: "fastest",
  सस्ता: "cheapest",
  कितने: "how many",
  मुझे: "mujhe",
  कुछ: "kuch",
  चाहिए: "chahiye",
  दिखाओ: "dikhao",
  ऑर्डर: "order",
  करो: "karo",
  करना: "karna",
  और: "and",
  साथ: "with",
  है: "hai",
  का: "ka",
  की: "ki",
  वाला: "wala",
  वाली: "wali",
  कृपया: "please",
  भी: "also",
  इसमें: "isme",
  बिल्कुल: "bilkul",
  बिलकुल: "bilkul",
  होना: "hona",
  डालना: "dalna",
  डालो: "dalo",
  लेना: "lena",
  मेरा: "my",
  बजट: "budget",
  सिर्फ: "only",
  अभी: "now",
  ज़्यादा: "zyada",
  ज्यादा: "zyada",
  पैसा: "paisa",
  खर्च: "spend",
  मेरे: "mere",
  दोस्त: "friend",
  को: "ko",
  कृप्या: "please",
  गंभीर: "severe",
  सख्त: "strict",
  महंगा: "expensive",
  चाहिएगा: "chahiye",
  मुझको: "mujhe",
};
const hundreds: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  chaar: 4,
  four: 4,
  paanch: 5,
  five: 5,
};
export function normalizeTurn(message: string) {
  const raw = message
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.!?।]+$/, "");
  const hindi = /[\u0900-\u097f]/.test(raw);
  if (Object.hasOwn(commands, raw))
    return { hindi, t: commands[raw], unknown: false };
  const t = raw
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 2406))
    .replace(/[\u0900-\u0963\u0970-\u097f]+/g, (w) => words[w] ?? w)
    .replace(/[’]/g, "'")
    .replace(
      /\b(ek|one|do|two|teen|three|chaar|four|paanch|five) (?:sau|hundred)\b/g,
      (_, n) => String(100 * hundreds[n]),
    )
    .replace(
      /\b([1-9]00) (?:and )?(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](one|two|three|four|five|six|seven|eight|nine))?\b/g,
      (_, n, tens, unit) =>
        String(
          Number(n) +
            10 *
              "zero ten twenty thirty forty fifty sixty seventy eighty ninety"
                .split(" ")
                .indexOf(tens) +
            Math.max(
              0,
              "zero one two three four five six seven eight nine"
                .split(" ")
                .indexOf(unit),
            ),
        ),
    )
    .replace(/\b(?:a )?quarter (?:of )?an hour\b/g, "15 minutes")
    .replace(/\bhalf (?:an )?hour\b/g, "30 minutes")
    .replace(
      /\b(\d+(?:\.\d+)?)(m|mins?|minutes?|h|hrs?|hours?|rs|inr)\b/g,
      "$1 $2",
    )
    .replace(/\b(\d+)\s*rupees\s+(se kam|tak|ke andar)\b/g, "$1 $2")
    .replace(
      /\b(\d+)\s*(?:hours?|hrs?|h)\s+(?:and\s+)?(\d+)\s*(?:minutes?|mins?|m)\b/g,
      (_, hours, minutes) => 60 * Number(hours) + Number(minutes) + " minutes",
    )
    .replace(/\b(?:budget hai|budget mera|mera budget(?: hai)?)\b/g, "budget")
    .replace(/\b(?:doodh|dudh)\b/g, "milk")
    .replace(/\bno later than\b/g, "within")
    .replace(/\bkam spicy\b/g, "mild")
    .replace(/\bspicy nahi\b/g, "not spicy")
    .replace(/\b(?:mujhe|please)\s+(?=(?:one|two|three|four|five|\d+) )/g, "")
    .replace(/\b(?:pehla|pehli) option\b/g, "option 1")
    .replace(/\bdusra option\b/g, "option 2")
    .replace(/\bnew delhi\b/g, "delhi")
    .replace(
      /\bfor (?:the )?(two|three|four|five|six|\d+) of us\b/g,
      "for $1 people",
    )
    .replace(/\b(?:dho?sa|dosai)\b/g, "dosa")
    .replace(/\b(?:panir|paneeer)\b/g, "paneer")
    .replace(/\bbir[iy]y?ani(s?)\b/g, "biryani$1")
    .replace(
      /^(?:actually,? )?(?:(?:please |(?:could|can|would) you (?:please )?))?(?:change (?:it|that) to|make (?:it|that)) (?:just )?(one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: portions?| plates?)?(?: please)?(?=$|,? (?:under|below|within|without|avoid|no|up to|at most) )/,
      (_, n) => "make it " + n,
    )
    .replace(
      /^((?:the )?(?:first|second|third|option [1-6])(?: one)?) please$/,
      "$1",
    );
  return { t, hindi, unknown: /[\u0900-\u097f]/.test(t) };
}
export function orderBy(t: string) {
  if (/\b(?:quickest|soonest|fastest|sabse jaldi)\b/.test(t)) return "fastest";
  if (/\b(?:cheapest|lowest price|least expensive|sabse sasta)\b/.test(t))
    return "cheapest";
  if (/\b(?:best rated|highest rated|top rated)\b/.test(t)) return "rating";
}
export function refine(previous: any, delta: any) {
  const next = { ...previous, ...delta, quantity: previous.quantity };
  // A refinement narrows eligibility. Broadening a failed search is a
  // separate explicit recovery step, still capped by the profile.
  for (const k of ["max_price", "max_eta_minutes", "max_spice"]) {
    if (previous[k] != null && delta[k] != null)
      next[k] = Math.min(previous[k], delta[k]);
  }
  next.allergens = [
    ...new Set([...(previous.allergens ?? []), ...(delta.allergens ?? [])]),
  ];
  if (previous.diet || delta.diet)
    next.diet = ["jain", "veg", "eggetarian", "nonveg"].find(
      (d) => d === previous.diet || d === delta.diet,
    );
  if (delta.max_spice != null) delete next.min_spice;
  if (delta.min_spice != null) delete next.max_spice;
  delete next.clarification;
  return next;
}
export function comparison(
  dishes: any[],
  one: number,
  two: number,
  hi: boolean,
) {
  const a = dishes[one - 1],
    b = dishes[two - 1];
  if (!a || !b || one === two)
    return hi
      ? "कौन से दो विकल्पों की तुलना करूँ?"
      : "Which two different option numbers should I compare?";
  const line = (d: any, i: number) =>
    i +
    ". " +
    d.name +
    " · ₹" +
    d.total +
    " · " +
    d.eta +
    (hi ? " मिनट" : " min");
  const money = Math.abs(a.total - b.total),
    time = Math.abs(a.eta - b.eta);
  const cheaper = a.total < b.total ? one : two,
    faster = a.eta < b.eta ? one : two;
  const price = hi
    ? money
      ? "विकल्प " + cheaper + " ₹" + money + " सस्ता है।"
      : "दोनों की कीमत बराबर है।"
    : money
      ? "Option " + cheaper + " saves ₹" + money + "."
      : "Both cost the same.";
  const eta = hi
    ? time
      ? "विकल्प " + faster + " " + time + " मिनट पहले आएगा।"
      : "समय बराबर है।"
    : time
      ? "Option " + faster + " arrives " + time + " min sooner."
      : "Same estimated arrival.";
  return [
    line(a, one),
    line(b, two),
    price,
    eta,
    hi ? "किसे चुनें?" : "Which would you like to review?",
  ].join("  •  ");
}
