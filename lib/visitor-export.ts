import type { Note } from "@/components/pdf/types";

// Comentários do visitante: ordem, cópia e versão para impressão (PDF).

// Do topo da página para baixo (e da esquerda para a direita): é a numeração dos emblemas e da lista.
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => a.y - b.y || a.x - b.x);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const BAD_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "FORM", "INPUT", "BUTTON", "TEXTAREA", "SELECT", "SVG", "VIDEO", "AUDIO"]);

// O comentário vem do armazenamento do aparelho: antes de mostrar como HTML, tira scripts e atributos perigosos.
export function safeHtml(html: string): string {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const walk = (parent: ParentNode) => {
    Array.from(parent.children).forEach((el) => {
      if (BAD_TAGS.has(el.tagName.toUpperCase())) {
        el.remove();
        return;
      }
      Array.from(el.attributes).forEach((a) => {
        const name = a.name.toLowerCase();
        const value = a.value.trim().toLowerCase();
        if (name.startsWith("on") || ((name === "href" || name === "src") && /^(javascript:|data:text)/.test(value))) el.removeAttribute(a.name);
      });
      walk(el);
    });
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

// Conteúdo do comentário como HTML (com a formatação que ele tem) ou, se for texto simples, com as quebras de linha.
export function noteHtml(n: Note): string {
  return n.html != null ? safeHtml(n.html) : esc(n.text).replace(/\n/g, "<br>");
}

// Copia todos os comentários (numerados, com formatação e imagens) para a área de transferência. Devolve false se não conseguir.
export async function copyNotes(notes: Note[], title: string): Promise<boolean> {
  const list = sortNotes(notes);
  if (!list.length) return false;
  const head = title.trim() || "Comentários";
  const html = `<h3>${esc(head)}</h3><ol>${list.map((n) => `<li>${noteHtml(n)}</li>`).join("")}</ol>`;
  const text = `${head}\n\n${list.map((n, i) => `${i + 1}. ${n.text.trim()}`).join("\n\n")}`;
  try {
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("sem suporte");
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      }),
    ]);
    return true;
  } catch {
    // Plano B: copia só o texto.
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
