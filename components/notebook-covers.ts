const G = "#d8b46a";
type V = string[];
export const ART: { id: string; label: string; v: V[] }[] = [
  { id: "renda", label: "Renda", v: [["#f6cfdc","#e7aebf","#5a3e48"],["#e8e0f2","#c9bcdf","#4e4560"],["#fbf1e4","#ecd9c2","#5a4a44"]] },
  { id: "laco", label: "Laço rendado", v: [["#f9dbe4","#eeb6c6","#6a3f4d"],["#fbf6ee","#eaddca","#6a5648"],["#7d3a4e","#53202f","#fbe9ee"]] },
  { id: "floral", label: "Floral", v: [["#fbf1ec","#f3dcd5","#6a4650"],["#dfe7da","#c2d0bc","#40533f"],["#27324d","#141b31","#f6e6e9"]] },
  { id: "esteto", label: "Estetoscópio", v: [["#f6d5de","#e9b4c3","#5a3e48"],["#24344a","#121d2e","#f1e3b8"],["#2f4a3d","#1b3127","#f1e9d0"]] },
  { id: "anatomia", label: "Anatomia", v: [["#5e2436","#34101d","#ecd49a"],["#1e2942","#0d1426","#ecd49a"],["#f8f0e6","#eaddcb","#5a4638"]] },
  { id: "botanico", label: "Botânico", v: [["#c3cfba","#9bae92","#fff"],["#2f4a3d","#1f352b","#f1e9d0"],["#efe9dc","#d9cfb8","#4a5a45"]] },
  { id: "aquarela", label: "Aquarela", v: [["#f4b6c8","#b7c9e8","#4a3d45"],["#f6d6a8","#f2a9a0","#4a3d45"],["#bfdcc8","#a9c4e6","#3a4d48"]] },
  { id: "veludo", label: "Veludo", v: [["#7d3a4e","#4f2030","#e6c98a"],["#2f5a4f","#173a31","#e6c98a"],["#3a3f6b","#1f2347","#e6c98a"]] },
  { id: "xadrez", label: "Xadrez", v: [["#f3b7c8","#e394ae","#5a3e48"],["#bcd4ee","#8fb2d8","#34475e"],["#c8dfc3","#9fc497","#3a4d38"]] },
  { id: "noturno", label: "Noturno", v: [["#25304d","#121830","#f1e3b8"],["#3a2d5c","#1c1636","#f1e3b8"],["#1f3a45","#0e222b","#f1e3b8"]] },
  { id: "marmore", label: "Mármore", v: [["#f4f1ee","#ddd6d0","#4a3d45"],["#f2d8de","#e0b5c0","#5a3e48"],["#d9e6df","#b6cdc2","#34483f"]] },
  { id: "linho", label: "Linho", v: [["#d7cfc1","#bfb5a3","#4a403a"],["#b9a9d3","#9484b6","#fff"],["#4b4548","#2f2a2d","#f3eaed"]] },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const line = (d: string, c = G, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const frame = line("M24 24H276V376H24Z", G, 1.2);
function flower(x: number, y: number, r: number, c: string) {
  let s = "";
  for (let a = 0; a < 360; a += 72) s += `<ellipse cx="${x}" cy="${y - r * 0.6}" rx="${r * 0.45}" ry="${r * 0.65}" fill="${c}" opacity=".9" transform="rotate(${a} ${x} ${y})"/>`;
  return s + `<circle cx="${x}" cy="${y}" r="${r * 0.25}" fill="${G}"/>`;
}
const leaf = (x: number, y: number, a: number, c: string) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="5.5" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`;

export function coverSvg(id: string, variant: number, title: string, year: string, uid: string, letterSize = 96): string {
  const st = ART.find((a) => a.id === id) ?? ART[0];
  const [c1, c2, ink] = st.v[variant] ?? st.v[0];
  const k = st.id;
  let d = `<linearGradient id="g${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient><clipPath id="c${uid}"><rect width="300" height="400" rx="16"/></clipPath>`;
  let b = `<rect width="300" height="400" fill="${k === "aquarela" ? "#fbf6f1" : `url(#g${uid})`}"/>`;
  if (k === "renda" || k === "laco") {
    d += `<pattern id="l${uid}" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="3" fill="none" stroke="#fff" stroke-width="1.2"/><circle cx="4.5" cy="4.5" r="1" fill="#fff"/></pattern>`;
    if (k === "renda") {
      b += `<rect x="118" width="64" height="400" fill="url(#l${uid})"/><rect y="211" width="300" height="3" fill="#3a2a2c"/><circle cx="150" cy="212" r="7" fill="${G}"/>`;
    } else {
      b += `<rect y="104" width="300" height="56" fill="url(#l${uid})"/>`;
      for (let x = 6; x < 300; x += 16) b += `<circle cx="${x}" cy="104" r="8" fill="#fff" opacity=".7"/><circle cx="${x}" cy="160" r="8" fill="#fff" opacity=".7"/>`;
      b += `<g fill="#d9849c" stroke="#b5607a" stroke-width="1.5" stroke-linejoin="round"><path d="M144 138L112 214L130 206L138 222L156 140Z"/><path d="M156 138L188 214L170 206L162 222L144 140Z"/><path d="M150 132C110 82 66 98 78 134C88 168 126 156 150 132Z"/><path d="M150 132C190 82 234 98 222 134C212 168 174 156 150 132Z"/><rect x="138" y="119" width="24" height="27" rx="9"/></g>`;
    }
  }
  if (k === "floral") {
    b += frame;
    ([[62,66,-30],[112,44,10],[44,122,70],[238,250,-35],[196,276,15],[258,198,65]]).forEach(([x, y, a]) => { b += leaf(x, y, a, "#8fa386"); });
    b += flower(66, 90, 38, "#e79bb0") + flower(110, 62, 22, "#f4c3cf") + flower(40, 48, 18, "#d97f98") + flower(232, 228, 40, "#e79bb0") + flower(196, 256, 22, "#f4c3cf") + flower(254, 272, 18, "#d97f98");
  }
  if (k === "esteto") {
    b += frame + line("M100 62C78 70 74 110 82 140C90 176 118 188 134 188C150 188 178 176 186 140C194 110 190 70 168 62", G, 5) + line("M100 62L114 58M168 62L154 58", G, 7) + line("M134 188V222C134 280 224 282 224 214V190", G, 5) + `<circle cx="224" cy="166" r="24" fill="none" stroke="${G}" stroke-width="5"/><circle cx="224" cy="166" r="11" fill="${G}"/>`;
  }
  if (k === "anatomia") {
    const au = k === "anatomia" && variant === 2 ? "#a8823c" : G;
    b += frame + line("M126 124C94 124 78 158 90 196C102 232 146 262 178 278C204 250 226 210 218 170C212 140 188 126 166 138C156 124 142 118 126 124Z", au) + line("M136 122V84C136 48 196 48 196 88V134M156 118V88C157 74 176 74 176 90V132M148 62L144 44M163 57V40M179 62L186 46M112 128V58M132 122V94M168 146C190 144 214 126 232 130M172 160C192 158 212 150 236 156", au) + line("M166 138C150 166 156 214 178 278M155 180L132 198L128 220M158 212L186 204L202 182M92 168C120 150 144 156 154 172", au, 1.2);
  }
  if (k === "botanico") {
    b += frame + line("M62 300C72 250 80 200 100 130");
    for (let j = 0; j < 6; j++) b += leaf(54 + j * 6.5, 290 - j * 28, -35, G) + leaf(76 + j * 6.5, 278 - j * 28, 35, G);
  }
  if (k === "aquarela") {
    d += `<filter id="b${uid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="24"/></filter>`;
    b += `<g filter="url(#b${uid})" opacity=".8"><circle cx="70" cy="90" r="80" fill="${c1}"/><circle cx="240" cy="160" r="85" fill="${c2}"/><circle cx="130" cy="320" r="90" fill="${c1}" opacity=".6"/></g>`;
  }
  if (k === "veludo") b += line("M20 20H280V380H20Z", ink, 1.6) + line("M28 28H272V372H28Z", ink, 0.8) + `<text x="150" y="${168 + letterSize / 3}" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="${letterSize}" fill="${ink}">${esc((title.trim()[0] ?? "M").toUpperCase())}</text>`;
  if (k === "xadrez") {
    d += `<pattern id="x${uid}" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="20" fill="#fff" opacity=".38"/><rect width="20" height="40" fill="#fff" opacity=".38"/></pattern>`;
    b += `<rect width="300" height="400" fill="url(#x${uid})"/><rect x="36" y="292" width="228" height="86" rx="8" fill="#fbf6f1"/>`;
  }
  if (k === "noturno") {
    b += `<path d="M190 80a44 44 0 1 0 34 78a36 36 0 1 1-34-78z" fill="${ink}"/>`;
    ([[60,70],[250,60],[90,170],[230,230],[50,260],[160,40]]).forEach(([x, y]) => { b += `<path d="M${x} ${y - 8}l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="${G}"/>`; });
  }
  if (k === "marmore") b += line("M0 90C80 100 110 180 190 170S270 230 300 220M40 0C60 70 30 130 90 200S130 330 110 400", "#fff", 5) + line("M0 250C90 240 150 330 300 300", G, 1.2) + line("M3 3H297V397H3Z", G, 5);
  if (k === "linho") {
    for (let y = 4; y < 400; y += 7) b += `<rect y="${y}" width="300" height="1" fill="#fff" opacity=".18"/>`;
    b += `<path d="M236 0H260V400L248 386L236 400Z" fill="#e9b3c6"/>`;
  }
  const text = k === "xadrez" ? "#4a3d45" : ink;
  const t = title.length > 22 ? ' textLength="210" lengthAdjust="spacingAndGlyphs"' : "";
  b += `<text x="150" y="326" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="18" fill="${text}"${t}>${esc(title)}</text><text x="150" y="360" text-anchor="middle" font-family="Georgia,serif" font-size="18" letter-spacing="4" fill="${text}">${esc(year)}</text>`;
  return `<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" width="100%" style="display:block" xmlns="http://www.w3.org/2000/svg"><defs>${d}</defs><g clip-path="url(#c${uid})">${b}</g></svg>`;
}
