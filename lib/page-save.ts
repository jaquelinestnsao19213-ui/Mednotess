// Rascunho local das alterações de uma página que ainda não foram confirmadas pelo banco.
// Fica no aparelho (localStorage) e só é apagado depois que o salvamento é confirmado.

export type Patch = Record<string, unknown>;
export type Draft = { patch: Patch; savedAt: number };

const key = (pageId: string) => `mednotes-draft:${pageId}`;

/** Junta duas alterações parciais da página (título, conteúdo, props...): o que é mais novo vence, o resto continua. */
export const mergePatch = (older: Patch, newer: Patch): Patch => ({ ...older, ...newer });

export function writeDraft(pageId: string, patch: Patch) {
  try {
    const draft: Draft = { patch, savedAt: Date.now() };
    window.localStorage.setItem(key(pageId), JSON.stringify(draft));
  } catch {
    // armazenamento cheio ou indisponível: segue só com a fila em memória
  }
}

export function readDraft(pageId: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(key(pageId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { patch?: unknown; savedAt?: unknown };
    if (!parsed || typeof parsed.savedAt !== "number" || !parsed.patch || typeof parsed.patch !== "object" || Array.isArray(parsed.patch)) return null;
    return { patch: parsed.patch as Patch, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearDraft(pageId: string) {
  try {
    window.localStorage.removeItem(key(pageId));
  } catch {
    // sem armazenamento: nada a apagar
  }
}
