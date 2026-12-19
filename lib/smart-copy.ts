// Copiar e selecionar texto no toque: sem o teclado subindo à toa, sem a tela pulando para o topo
// e com a formatação indo junto para a área de transferência.

export type RichPayload = { html: string; text: string };

let armedUntil = 0;

/** Liga, pelos próximos instantes, a proteção contra o "pulo" da tela (usada ao selecionar e ao copiar). */
export function armScrollGuard(ms = 1500) {
  armedUntil = Math.max(armedUntil, performance.now() + ms);
}

// Primeiro elemento com rolagem própria acima do editor (ou null quando quem rola é a janela).
function findScroller(from: HTMLElement): HTMLElement | null {
  let el: HTMLElement | null = from.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const oy = getComputedStyle(el).overflowY;
    if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) return el;
    el = el.parentElement;
  }
  return null;
}

// Copia interceptando o evento "copy": não cria campo editável, não mexe no foco (logo, não sobe teclado)
// e não muda a rolagem. Precisa de uma seleção na tela, o que o editor já tem.
function interceptCopy(html: string, text: string): boolean {
  let done = false;
  const handler = (event: ClipboardEvent) => {
    if (!event.clipboardData) return;
    event.clipboardData.setData("text/html", html);
    event.clipboardData.setData("text/plain", text);
    event.preventDefault();
    event.stopImmediatePropagation();
    done = true;
  };
  document.addEventListener("copy", handler, true);
  let ran = false;
  try {
    ran = document.execCommand("copy");
  } catch {
    ran = false;
  }
  document.removeEventListener("copy", handler, true);
  return ran && done;
}

// Último recurso com formatação: seleciona uma cópia invisível que NÃO é editável (assim o teclado não sobe),
// copia e devolve a seleção e a rolagem exatamente como estavam.
function holderCopy(html: string): boolean {
  const sel = window.getSelection();
  const saved: Range[] = [];
  if (sel) for (let i = 0; i < sel.rangeCount; i += 1) saved.push(sel.getRangeAt(i).cloneRange());
  const x = window.scrollX;
  const y = window.scrollY;
  const holder = document.createElement("div");
  holder.setAttribute("aria-hidden", "true");
  holder.style.cssText =
    "position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;user-select:text;-webkit-user-select:text";
  holder.innerHTML = html;
  document.body.append(holder);
  let ok = false;
  try {
    const range = document.createRange();
    range.selectNodeContents(holder);
    sel?.removeAllRanges();
    sel?.addRange(range);
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  sel?.removeAllRanges();
  for (const r of saved) sel?.addRange(r);
  holder.remove();
  window.scrollTo(x, y);
  return ok;
}

/**
 * Copia com a formatação (HTML) e o texto puro juntos.
 * "rich" = foi com formatação; "plain" = só o texto (último recurso); null = não foi possível copiar.
 */
export async function copyRich(payload: RichPayload): Promise<"rich" | "plain" | null> {
  const { html, text } = payload;
  armScrollGuard();
  const full = `<meta charset="utf-8">${html}`;
  try {
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([full], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return "rich";
    }
  } catch {
    // segue para as alternativas abaixo
  }
  if (interceptCopy(full, text)) return "rich";
  if (holderCopy(html)) return "rich";
  try {
    await navigator.clipboard?.writeText(text);
    return "plain";
  } catch {
    return null;
  }
}

/**
 * Deixa selecionar e copiar no tablet/celular sem atrapalho:
 * - com texto selecionado, o teclado virtual fica escondido (inputmode=none) e volta quando a seleção some;
 * - se a tela der um salto grande sem você ter rolado (efeito do teclado subindo), ela volta para onde estava.
 * Devolve a função que desfaz tudo.
 */
export function installSelectionGuard(dom: HTMLElement): () => void {
  const coarse = !!window.matchMedia?.("(pointer: coarse)").matches;
  const last = new WeakMap<object, number>();
  let touching = false;
  let lastUser = 0;
  let hid = false;

  const markUser = () => {
    lastUser = performance.now();
  };
  const onDown = () => {
    touching = true;
    markUser();
  };
  const onUp = () => {
    touching = false;
    markUser();
  };

  const snapshot = () => {
    last.set(window, window.scrollY);
    const sc = findScroller(dom);
    if (sc) last.set(sc, sc.scrollTop);
  };

  const onScroll = (event: Event) => {
    const target = event.target;
    const isDoc = target === document || target === window || !target;
    const key: object = isDoc ? window : (target as object);
    const top = isDoc ? window.scrollY : (target as HTMLElement).scrollTop;
    const prev = last.get(key);
    const now = performance.now();
    const user = touching || now - lastUser < 120;
    if (prev !== undefined && !user && now < armedUntil && Math.abs(top - prev) > 200) {
      if (isDoc) window.scrollTo(window.scrollX, prev);
      else (target as HTMLElement).scrollTop = prev;
      return;
    }
    last.set(key, top);
  };

  const onSelection = () => {
    const sel = document.getSelection();
    const inside = !!sel && sel.rangeCount > 0 && !sel.isCollapsed && !!sel.anchorNode && dom.contains(sel.anchorNode);
    if (inside) {
      if (performance.now() > armedUntil) snapshot();
      armScrollGuard(1500);
      if (coarse && dom.getAttribute("inputmode") !== "none") {
        dom.setAttribute("inputmode", "none");
        hid = true;
      }
    } else if (hid) {
      dom.removeAttribute("inputmode");
      hid = false;
    }
  };

  const onCopy = () => {
    if (performance.now() > armedUntil) snapshot();
    armScrollGuard(1500);
  };

  document.addEventListener("pointerdown", onDown, { capture: true, passive: true });
  document.addEventListener("pointerup", onUp, { capture: true, passive: true });
  document.addEventListener("pointercancel", onUp, { capture: true, passive: true });
  document.addEventListener("touchmove", markUser, { capture: true, passive: true });
  document.addEventListener("wheel", markUser, { capture: true, passive: true });
  document.addEventListener("keydown", markUser, { capture: true, passive: true });
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("selectionchange", onSelection);
  document.addEventListener("copy", onCopy, true);

  return () => {
    document.removeEventListener("pointerdown", onDown, true);
    document.removeEventListener("pointerup", onUp, true);
    document.removeEventListener("pointercancel", onUp, true);
    document.removeEventListener("touchmove", markUser, true);
    document.removeEventListener("wheel", markUser, true);
    document.removeEventListener("keydown", markUser, true);
    document.removeEventListener("scroll", onScroll, true);
    document.removeEventListener("selectionchange", onSelection);
    document.removeEventListener("copy", onCopy, true);
    if (hid) dom.removeAttribute("inputmode");
  };
}
