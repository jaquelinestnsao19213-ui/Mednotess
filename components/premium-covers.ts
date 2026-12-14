// Biblioteca editorial de capas (ids "pm-"). v: [fundo claro, fundo escuro, tinta]
export type Premium = { id: string; label: string; cats: string[]; pack: string; accent: string; note: string; tex: "linho" | "couro" | "veludo" | "papel" | "marmore"; v: string[][] };
const p = (id: string, label: string, cats: string, pack: string, accent: string, tex: Premium["tex"], note: string, v: string): Premium =>
  ({ id: "pm-" + id, label, cats: cats.split(" "), pack, accent, tex, note, v: v.split("|").map((x) => x.split(",")) });

export const PREMIUM: Premium[] = [
  p("girly", "Girly", "classico", "girly", "#7f9480", "linho", "Linho sálvia com laço em relevo creme.", "#aebca9,#8fa08c,#fbf5e9|#e9c3c6,#d4a3a9,#fff8f4|#eee3d2,#dccbb2,#8c6f5c"),
  p("classic", "Classic", "classico academico", "classic", "#8d7a5c", "linho", "Linho marfim com estrela dourada.", "#f4ede0,#e3d8c4,#8f734a|#dfe3da,#c9d0c3,#5d6b57|#2f3b52,#1f2839,#dcc490"),
  p("dreamy", "Dreamy", "minimalista moderno", "dreamy", "#958aa3", "papel", "Papel lavanda com lua crescente.", "#c9bdd6,#ab9cbd,#fbf7ef|#b9c6d6,#97a9c0,#fbf7ef|#3d3656,#27223a,#eadfbd"),
  p("elegant", "Elegant", "classico", "elegant", "#805064", "veludo", "Veludo vinho com monograma dourado.", "#6c2b39,#481823,#dfc08a|#27453c,#142c25,#dfc08a|#2b3150,#171b30,#dfc08a"),
  p("wellness", "Wellness", "botanico", "wellness", "#718b76", "papel", "Papel eucalipto com coroa de folhas.", "#d6ddcd,#bcc7b1,#4f6350|#eadfd0,#d8c6af,#7a6248|#cfded9,#b0c8c1,#3f625a"),
  p("botanical", "Botanical", "botanico", "wellness", "#7c7f5e", "papel", "Papel creme com ramos ilustrados a traço.", "#f3ecde,#e6dbc6,#66704d|#f4e5e0,#e8cfc8,#85525a|#263c31,#17271f,#d9cfa8"),
  p("luxury", "Luxury", "classico", "elegant", "#3f5a4b", "couro", "Couro verde com cantoneiras douradas.", "#33493c,#1e2f26,#d5b47c|#4a2e26,#2d1a15,#d5b47c|#222a3d,#121827,#d5b47c"),
  p("romantic", "Romantic", "classico botanico", "girly", "#a96f76", "linho", "Linho rosé com rosa gravada.", "#efd5d1,#e2bbb7,#93505a|#f5eadf,#e8d6c5,#9a5f62|#7a3f4c,#562632,#f6d9d4"),
  p("minimal", "Minimal", "minimalista moderno", "classic", "#9b8a76", "linho", "Linho aveia, um único traço.", "#e8dfd0,#d8ccb8,#776754|#f6f3ee,#e8e3da,#4f4a44|#a7aa9c,#8e9283,#fbf8f1"),
  p("academia", "Dark Academia", "academico", "classic", "#6e5a4b", "couro", "Couro café com constelação em ouro velho.", "#35302c,#1f1b19,#c6a878|#3f2a20,#261812,#cfae7a|#23302c,#131c19,#bfae82"),
  p("vintage", "Vintage", "classico", "classic", "#8a6a4a", "papel", "Papel envelhecido com cartucho gravado.", "#eadcc0,#d5c09b,#6d4d32|#d9d3bb,#beb697,#4f5236|#6f3b30,#4a241d,#ecd9b4"),
  p("editorial", "Editorial", "academico moderno", "classic", "#62778d", "papel", "Azul névoa com composição de revista.", "#b6c3cf,#98a9b9,#fbf8f2|#f1ebe1,#e2d9ca,#2f2b28|#b4664f,#934b38,#fbf1e6"),
  p("corporate", "Corporate", "academico minimalista", "classic", "#38465a", "couro", "Couro grafite com placa discreta.", "#3b3b39,#252524,#d8d2c6|#263552,#161f34,#d9d6cd|#e3ded5,#cdc6ba,#38352f"),
  p("modern", "Modern", "moderno minimalista", "classic", "#8d8272", "marmore", "Mármore claro com veios dourados.", "#f6f2ec,#e6dfd5,#5b5247|#ecdcd8,#dcc3bf,#6d4a4a|#2c2d31,#18191c,#ddc9a0"),
];

const GOLD = "#c9a86a";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ln = (d: string, c: string, w = 1.6, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
const star = (x: number, y: number, r: number, c: string) => `<path d="M${x} ${y - r}Q${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}Q${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}Q${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}Q${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z" fill="${c}"/>`;
const sprig = (ink: string, flip: boolean) => {
  let s = ln("M62 322C56 260 76 190 62 92", ink);
  for (let i = 0; i < 7; i++) {
    const y = 292 - i * 30, x = 62 + (i % 2 ? 16 : -16);
    s += ln(`M63 ${y + 12}Q${x} ${y + 8} ${x} ${y - 10}Q${(x + 63) / 2} ${y - 6} 63 ${y + 12}`, ink, 1.3);
  }
  s += `<circle cx="62" cy="86" r="6" fill="${ink}" opacity=".7"/>`;
  return flip ? `<g transform="translate(300 0) scale(-1 1)">${s}</g>` : s;
};

export function premiumSvg(id: string, variant: number, title: string, year: string, uid: string, letterSize = 96): string {
  const c = PREMIUM.find((x) => x.id === id) ?? PREMIUM[0];
  const [c1, c2, ink] = c.v[variant] ?? c.v[0];
  const k = c.id.slice(3);
  let defs = `<linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`
    + `<radialGradient id="s${uid}" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></radialGradient>`;
  let b = `<rect width="300" height="400" fill="url(#g${uid})"/>`;
  if (c.tex === "linho") {
    defs += `<pattern id="t${uid}" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 1H4" stroke="#fff" opacity=".13"/><path d="M2 0V4" stroke="#000" opacity=".06"/></pattern>`;
  } else if (c.tex === "couro" || c.tex === "papel") {
    defs += `<pattern id="t${uid}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#000" opacity="${c.tex === "couro" ? 0.18 : 0.05}"/><circle cx="5" cy="5" r=".8" fill="#fff" opacity="${c.tex === "couro" ? 0.08 : 0.2}"/></pattern>`;
  }
  b += c.tex === "veludo" || c.tex === "marmore" ? `<rect width="300" height="400" fill="url(#s${uid})"/>` : `<rect width="300" height="400" fill="url(#t${uid})"/><rect width="300" height="400" fill="url(#s${uid})" opacity=".6"/>`;
  if (c.tex === "marmore") b += ln("M0 80C70 96 96 160 170 156S250 232 300 224", GOLD, 1.4, 0.8) + ln("M70 0C92 60 56 120 112 196S150 330 126 400", ink, 0.8, 0.22) + ln("M0 270C80 262 130 336 300 318", ink, 0.7, 0.2);
  b += `<rect width="20" height="400" fill="#000" opacity=".1"/>` + ln("M21 0V400", "#fff", 1, 0.3);
  const frame = ln("M36 22H278V378H36Z", ink, 1, 0.55);
  if (k === "girly") b += frame + ln("M150 172C128 146 100 150 108 172C112 192 138 186 150 172C162 186 188 192 192 172C200 150 172 146 150 172M147 176Q138 200 122 216M153 176Q162 200 178 216", ink, 3.4);
  if (k === "classic") b += frame + star(150, 176, 42, ink) + star(150, 176, 14, c1);
  if (k === "dreamy") b += frame + `<path d="M164 134a44 44 0 1 0 22 70a36 36 0 1 1-22-70Z" fill="${ink}"/>` + star(198, 148, 9, ink) + star(100, 138, 5, ink) + star(206, 222, 5, ink);
  if (k === "elegant") b += ln("M34 22H278V378H34Z", ink, 1.6) + ln("M42 30H270V370H42Z", ink, 0.7) + `<text x="150" y="${168 + letterSize / 3}" text-anchor="middle" font-family="'Cormorant Garamond',Georgia,serif" font-style="italic" font-size="${letterSize}" fill="${ink}">${esc((title.trim()[0] ?? "M").toUpperCase())}</text>`;
  if (k === "wellness") {
    b += frame + `<circle cx="150" cy="176" r="48" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
    for (let a = 30; a <= 330; a += 25) b += `<ellipse cx="150" cy="128" rx="4" ry="11" fill="${ink}" opacity=".75" transform="rotate(${a} 150 176) rotate(50 150 128)"/>`;
    b += star(150, 176, 13, ink);
  }
  if (k === "botanical") b += frame + sprig(ink, false) + sprig(ink, true);
  if (k === "luxury") b += frame + ln("M44 30H270V370H44Z", ink, 0.6) + ln("M36 62L76 22M238 22L278 62M278 338L238 378M76 378L36 338", ink, 2.4) + star(150, 176, 46, ink) + `<g transform="rotate(45 150 176)">${star(150, 176, 24, ink)}</g>`;
  if (k === "romantic") b += frame + ln("M150 176c-6-8 10-12 12-1c2 15-25 17-27 0c-2-23 37-28 41-2c4 31-47 39-55 7c-6-34 28-50 52-40M150 214V260M150 244c-18 2-28-8-30-18c16-2 27 4 30 18M150 232c14 2 26-6 30-18c-16-2-27 4-30 18", ink, 2);
  if (k === "minimal") b += ln("M126 186H174", ink, 1.4) + `<circle cx="150" cy="168" r="3.5" fill="${ink}"/>`;
  if (k === "academia") b += frame + `<path d="M160 152a28 28 0 1 0 14 46a23 23 0 1 1-14-46Z" fill="${ink}"/>` + [[150, 112], [98, 138], [204, 140], [88, 188], [214, 192], [108, 232], [194, 232], [150, 248]].map(([x, y]) => star(x, y, 7, ink)).join("");
  if (k === "vintage") b += frame + ln("M46 32H268V368H46Z", ink, 0.6) + `<ellipse cx="156" cy="176" rx="52" ry="66" fill="none" stroke="${ink}" stroke-width="1.4"/><ellipse cx="156" cy="176" rx="45" ry="59" fill="none" stroke="${ink}" stroke-width=".7"/>` + star(156, 176, 20, ink) + ln("M112 92q22-18 44 0q22-18 44 0M112 262q22 18 44 0q22 18 44 0", ink, 1.4);
  if (k === "editorial") b += ln("M48 52H264M48 60H264M48 266H264", ink, 1) + `<g fill="${ink}" font-family="'Cormorant Garamond',Georgia,serif"><text x="48" y="44" font-size="13" letter-spacing="4">EDIÇÃO ${esc(year)}</text><text x="46" y="190" font-size="70" font-style="italic">Notes</text><text x="50" y="222" font-size="15" letter-spacing="5">VOL. I</text></g>`;
  if (k === "corporate") b += ln("M38 24H276V376H38Z", "#000", 2, 0.18) + `<rect x="128" y="170" width="44" height="4" rx="2" fill="${GOLD}"/>`;
  const long = title.length > 20 ? ' textLength="206" lengthAdjust="spacingAndGlyphs"' : "";
  b += `<g text-anchor="middle" fill="${ink}" font-family="'Cormorant Garamond',Georgia,serif"><text x="156" y="322" font-size="22" font-style="italic"${long}>${esc(title)}</text><text x="156" y="344" font-size="13" letter-spacing="4">${esc(year)}</text><text x="156" y="366" font-size="9" letter-spacing="3.5" opacity=".75">MEDNOTES</text></g>`;
  return `<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" width="100%" style="display:block" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>${b}</svg>`;
}
