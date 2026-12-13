// Capas "fofas": desenhadas em pixels, funcionam na capa 3:4 e no banner largo.
const heart = (x: number, y: number, s: number, c: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 5C-9-1-9-9-4-9C-2-9 0-7 0-5C0-7 2-9 4-9C9-9 9-1 0 5Z" fill="${c}"/>`;
const bow = (x: number, y: number, c: string) =>
  `<g transform="translate(${x} ${y})" fill="${c}"><path d="M0 0C-6-9-16-8-14 0C-16 8-6 9 0 0C6-9 16-8 14 0C16 8 6 9 0 0ZM-2 2L-10 17L-5 15L-2 19L1 3ZM2 2L10 17L5 15L2 19L-1 3Z"/><circle r="3.5"/></g>`;
const cherry = (x: number, y: number, c: string) =>
  `<g transform="translate(${x} ${y})"><path d="M-7 4Q-3-9 4-13Q4-4 8 5" fill="none" stroke="#6f8a5a" stroke-width="1.6"/><ellipse cx="9" cy="-12" rx="6" ry="3" fill="#8faa76" transform="rotate(20 9 -12)"/><circle cx="-7" cy="7" r="6.5" fill="${c}"/><circle cx="8" cy="8" r="6.5" fill="${c}"/></g>`;
const daisy = (x: number, y: number, c: string) => {
  let p = "";
  for (let a = 0; a < 360; a += 45) p += `<ellipse cy="-8" rx="3.6" ry="7" transform="rotate(${a})"/>`;
  return `<g transform="translate(${x} ${y})" fill="#fff">${p}<circle r="4.5" fill="${c}"/></g>`;
};
const star = (x: number, y: number, s: number, c: string) =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0-9Q1.5-1.5 9 0Q1.5 1.5 0 9Q-1.5 1.5-9 0Q-1.5-1.5 0-9Z" fill="${c}"/>`;
const matcha = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><path d="M-9-8H9L7 13Q0 16-7 13Z" fill="#fffaf2"/><path d="M-8-1H8L7 13Q0 16-7 13Z" fill="#a9c08a"/><rect x="-11" y="-12" width="22" height="5" rx="2" fill="#f2b8c6"/><path d="M2-12L8-22" stroke="#d98ba0" stroke-width="2.5"/>${heart(0, 7, 0.55, "#fff")}</g>`;
const pill = (x: number, y: number, a: number, c: string) =>
  `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-12" y="-5.5" width="24" height="11" rx="5.5" fill="#fff"/><path d="M0-5.5H6.5a5.5 5.5 0 0 1 0 11H0Z" fill="${c}"/></g>`;

type Art = { id: string; label: string; v: string[][]; tile: (c: string) => string };
// v: [fundo, cor dos desenhos, cor do texto]
export const CUTE: Art[] = [
  { id: "vichy", label: "Vichy com laço", v: [["#fdf0f3", "#e58ba4", "#8a3f55"], ["#eef4fc", "#8fb0dc", "#365070"], ["#fbf7ee", "#b5485d", "#7a2b3b"]],
    tile: (c) => `<path d="M0 0H64V16H0ZM0 32H64V48H0ZM0 0H16V64H0ZM32 0H48V64H32Z" fill="${c}" opacity=".22"/>${bow(40, 34, c)}` },
  { id: "cereja", label: "Cerejinhas", v: [["#fff8ef", "#c93f52", "#8c2f3f"], ["#fbe3ea", "#b9364f", "#7d2a3c"], ["#e6efdd", "#c4465a", "#45603f"]],
    tile: (c) => cherry(17, 20, c) + cherry(49, 50, c) + heart(49, 16, 0.5, "#f2a9bb") + heart(16, 52, 0.5, "#f2a9bb") },
  { id: "margarida", label: "Margaridas", v: [["#fbe9a9", "#efb23c", "#6f5320"], ["#cfe0f5", "#f3c24f", "#35507a"], ["#f6cbd8", "#f0b840", "#7a3b50"]],
    tile: (c) => daisy(18, 18, c) + daisy(50, 48, c) },
  { id: "matcha", label: "Matcha club", v: [["#e9f0dc", "#d3dfbf", "#4c6138"], ["#fcebef", "#f6d5de", "#8a4a5c"], ["#fbf4e6", "#f0e3c8", "#6b5836"]],
    tile: (c) => `<path d="M0 0H10V64H0ZM32 0H42V64H32Z" fill="${c}" opacity=".8"/>${matcha(21, 32)}${heart(53, 32, 0.8, "#eb9db1")}` },
  { id: "coracoes", label: "Corações", v: [["#f9d3de", "#fff", "#8a3f55"], ["#fff6f1", "#e98aa2", "#8a3f55"], ["#d9d2f0", "#fff", "#4c417a"]],
    tile: (c) => heart(16, 18, 1.2, c) + heart(48, 50, 1.2, c) + heart(48, 16, 0.55, c) + heart(16, 48, 0.55, c) },
  { id: "estrelinhas", label: "Estrelinhas", v: [["#d6e6f8", "#fff", "#355078"], ["#2b3358", "#f6e2a4", "#2b3358"], ["#efe3f6", "#fff", "#5b447a"]],
    tile: (c) => star(17, 16, 1.2, c) + star(50, 46, 0.9, c) + star(46, 12, 0.45, c) + star(14, 50, 0.5, c) },
  { id: "medcute", label: "Med fofa", v: [["#fde8ee", "#e8809a", "#8a3f55"], ["#e5f1ea", "#6fae93", "#2f5c4a"], ["#ece8fa", "#9d8ad2", "#4c417a"]],
    tile: (c) => pill(18, 32, -35, c) + heart(48, 32, 1.1, c) },
  { id: "poa", label: "Poá", v: [["#fbf5ea", "#3b3032", "#3b3032"], ["#f7d7e0", "#fff", "#8a3f55"], ["#5a2b39", "#f3c9d4", "#5a2b39"]],
    tile: (c) => `<g fill="${c}"><circle cx="16" cy="16" r="3.5"/><circle cx="48" cy="32" r="3.5"/><circle cx="16" cy="48" r="3.5"/><circle cx="48" cy="64" r="3.5"/><circle cx="48" cy="0" r="3.5"/></g>` },
  { id: "linho", label: "Linho liso", v: [["#f4d7df", "#c98a9c", "#7a3b50"], ["#d5e2d4", "#94ad93", "#3f5a45"], ["#592e38", "#8a5661", "#592e38"]],
    tile: (c) => `<path d="M0 8H64M0 24H64M0 40H64M0 56H64M12 0V64M44 0V64" stroke="${c}" opacity=".18"/>` },
  { id: "renda", label: "Renda", v: [["#f6d5de", "#fff", "#8a3f55"], ["#dfd5e5", "#fff", "#55476b"], ["#4a3b36", "#f4e9df", "#4a3b36"]],
    tile: (c) => `<g fill="${c}"><path d="M22 0H42V64H22Z" opacity=".55"/><circle cx="22" cy="8" r="5"/><circle cx="22" cy="24" r="5"/><circle cx="22" cy="40" r="5"/><circle cx="22" cy="56" r="5"/><circle cx="42" cy="8" r="5"/><circle cx="42" cy="24" r="5"/><circle cx="42" cy="40" r="5"/><circle cx="42" cy="56" r="5"/></g>` },
  { id: "ondas", label: "Ondinhas", v: [["#f9f5eb", "#d9a7b4", "#7a3b50"], ["#e3ecf5", "#8fa9c9", "#365070"], ["#592e38", "#c58b98", "#592e38"]],
    tile: (c) => `<path d="M0 16Q16 0 32 16T64 16M0 48Q16 32 32 48T64 48" fill="none" stroke="${c}" stroke-width="3"/>` },
];

// variant = cor (0-2) + 3 * layout (0 estampa, 1 faixa central, 2 elástico)
export const CUTE_LAYOUTS = ["Estampa", "Faixa clean", "Elástico"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function cuteSvg(id: string, variant: number, title: string, year: string, uid: string): string {
  const st = CUTE.find((a) => a.id === id) ?? CUTE[0];
  const [bg, fg, ink] = st.v[variant % 3];
  const layout = Math.floor(variant / 3);
  const name = title.length > 16 ? title.slice(0, 15).trim() + "…" : title;
  const fill = `url(#q${uid})`;
  let art = `<rect width="100%" height="100%" fill="${fill}"/>`;
  if (layout === 1) {
    art = `<svg y="50%" width="100%" height="1" overflow="visible"><rect y="-32" width="100%" height="64" fill="#fff" opacity=".35"/><rect y="0" width="100%" height="64" transform="translate(0 -32)" fill="${fill}" opacity=".75"/></svg>`;
  } else if (layout === 2) {
    art = `<g opacity=".6">${art}</g><svg x="50%" y="50%" width="1" height="1" overflow="visible"><path d="M-2000-1H2000" stroke="#4a3436" stroke-width="2.5"/><path d="M0 6V20" stroke="#c9a45c" stroke-width="2"/><g fill="#fffaf4" stroke="#d9c7b0"><circle cx="-30" r="6"/><circle cx="30" r="6"/></g>${heart(0, 1, 2, "#e9a3b5")}${star(0, 29, 1, "#c9a45c")}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" style="display:block"><style>.subject-banner-art .cc-label,.nbc-thumb .cc-label{display:none}</style><defs><pattern id="q${uid}" width="64" height="64" patternUnits="userSpaceOnUse">${st.tile(fg)}</pattern></defs>`
    + `<rect width="100%" height="100%" fill="${bg}"/>${art}`
    + `<g class="cc-label"><rect x="8%" y="68%" width="84%" height="24%" rx="14" fill="#fffdf9"/><rect x="36%" y="65%" width="28%" height="6%" fill="#f3d9a8" opacity=".85"/>`
    + `<text x="50%" y="80%" text-anchor="middle" font-family="'Dancing Script',cursive" font-size="14" font-weight="700" fill="${ink}">${esc(name)}</text>`
    + `<text x="50%" y="88%" text-anchor="middle" font-family="Georgia,serif" font-size="10" letter-spacing="3" fill="#9a8a86">${esc(year)}</text></g></svg>`;
}
