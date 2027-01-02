// Organiza a barra da seleção sem mexer no InkOverlay: ações principais à vista, o resto em "Mais".
// Só a barra do caderno (.ink-bar): a do PDF tem o mesmo aria-label, mas já nasce organizada;
// mexer nela duplicava rótulos (via CSS) e injetava um "Mais" que não escondia nada.
const ROW = '.ink-bar [aria-label="Ações da seleção"]';
const KEYS: [string, string][] = [["Corrigir texto", "edit"], ["Duplicar", "copy"], ["Excluir", "del"]];
const DONE: Record<string, string> = { copy: "Duplicado", del: "Excluído · ↶ desfaz" };

function extra(key: string, label: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.mn = key;
  b.textContent = label;
  return b;
}

function organize() {
  const row = document.querySelector<HTMLElement>(ROW);
  if (!row) return;
  if (!row.querySelector('[data-mn="more"]')) {
    const more = extra("more", "Mais");
    more.setAttribute("aria-expanded", "false");
    row.append(more);
    // No PDF não há painel "Aperfeiçoar escrita": lá o botão real fica na barra da seleção.
    if (document.querySelector('.ink-bar [aria-label="Aperfeiçoar escrita"]')) row.append(extra("tune", "Suavizar e organizar"));
  }
  row.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
    if (b.dataset.mn === "more" || b.dataset.mn === "tune") return;
    b.dataset.mn = KEYS.find(([t]) => b.textContent?.includes(t))?.[1] ?? "sec";
  });
}

function toast(text: string) {
  const el = document.createElement("div");
  el.className = "mn-toast";
  el.setAttribute("role", "status");
  el.textContent = text;
  document.body.append(el);
  window.setTimeout(() => el.remove(), 1600);
}

if (typeof window !== "undefined" && document.body) {
  let frame = 0;
  new MutationObserver(() => {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        organize();
      });
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener(
    "click",
    (e) => {
      const b = (e.target as Element).closest?.<HTMLButtonElement>(`${ROW} button`);
      const key = b?.dataset.mn;
      if (!b || !key) return;
      if (key === "more") {
        const open = b.parentElement!.toggleAttribute("data-open");
        b.setAttribute("aria-expanded", String(open));
      } else if (key === "tune") {
        document.querySelector<HTMLButtonElement>('.ink-bar [aria-label="Aperfeiçoar escrita"]')?.click();
      } else if (DONE[key]) {
        toast(DONE[key]);
        navigator.vibrate?.(8);
      }
    },
    true
  );
}
