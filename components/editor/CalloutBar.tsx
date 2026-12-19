"use client";

import type { Editor as TipEditor } from "@tiptap/core";

// Barrinha de cor do bloco de destaque: aparece sozinha, em cima do destaque, quando o cursor está dentro dele.
// Um toque troca fundo e cor do texto juntos; a bolinha colorida abre o seletor de qualquer cor.
const PRESETS: { name: string; bg: string | null; fg: string | null }[] = [
  { name: "Padrão", bg: null, fg: null },
  { name: "Amarelo", bg: "#fef3c7", fg: "#78350f" },
  { name: "Verde", bg: "#dcfce7", fg: "#14532d" },
  { name: "Azul", bg: "#dbeafe", fg: "#1e3a8a" },
  { name: "Rosa", bg: "#fce7f3", fg: "#831843" },
  { name: "Roxo", bg: "#ede9fe", fg: "#4c1d95" },
  { name: "Vermelho", bg: "#fee2e2", fg: "#7f1d1d" },
  { name: "Cinza", bg: "#f3f4f6", fg: "#1f2937" },
];

// Aceita #rrggbb, #rgb e rgb(...) (o que vem de um destaque colado) e devolve #rrggbb, ou "" se não entender.
function toHex(value: string | null | undefined): string {
  const v = (value ?? "").trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  if (/^#[0-9a-f]{3}$/.test(v)) return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  const m = v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
  if (!m) return "";
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`;
}

// Texto escuro em fundo claro e branco em fundo escuro.
function readable(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#1b2430" : "#ffffff";
}

function findCallout(editor: TipEditor): HTMLElement | null {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === "callout") {
      const dom = editor.view.nodeDOM($from.before(depth));
      return dom instanceof HTMLElement ? dom : null;
    }
  }
  return null;
}

// Onde a barrinha se ancora: o quadro do destaque inteiro.
export function calloutRect(editor: TipEditor): DOMRect {
  const el = findCallout(editor) ?? (editor.view.dom as HTMLElement);
  return el.getBoundingClientRect();
}

export default function CalloutBar({ editor }: { editor: TipEditor }) {
  const attrs = editor.getAttributes("callout") as { backgroundColor?: string | null };
  const current = toHex(attrs.backgroundColor);

  const apply = (backgroundColor: string | null, textColor: string | null) =>
    editor.chain().focus().updateAttributes("callout", { backgroundColor, textColor }).run();

  return (
    <div className="callout-bar" role="toolbar" aria-label="Cor do destaque" onMouseDown={(e) => e.preventDefault()}>
      {PRESETS.map((p) => {
        const active = p.bg === null ? !current : current === p.bg;
        return (
          <button
            key={p.name}
            type="button"
            title={p.name}
            aria-label={`Destaque ${p.name}`}
            aria-pressed={active}
            className={`cb-swatch${p.bg === null ? " none" : ""}${active ? " on" : ""}`}
            style={p.bg ? { background: p.bg } : undefined}
            onClick={() => apply(p.bg, p.fg)}
          />
        );
      })}
      <span className="cb-divider" aria-hidden="true" />
      <label className="cb-custom" title="Outra cor" onMouseDown={(e) => e.stopPropagation()}>
        <input
          type="color"
          aria-label="Escolher outra cor para o destaque"
          value={current || "#e8f1ef"}
          onChange={(e) => apply(e.target.value, readable(e.target.value))}
        />
      </label>
    </div>
  );
}
