// Salvamento automático com espera (debounce), fila em série, novas tentativas com espera crescente e gravação imediata ao sair da tela.
// A alteração só sai da fila depois que o salvamento é confirmado (a função `save` precisa lançar erro se falhar).

export type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

export type AutosaveOptions<T> = {
  /** Junta duas alterações ainda não confirmadas (a mais nova vence). Sem isso, a mais nova substitui a anterior. */
  merge?: (older: T, newer: T) => T;
  /** Teto da espera entre tentativas, em ms (padrão 30 s). */
  maxRetryDelay?: number;
  /** Chamado a cada alteração nova (para guardar um rascunho no aparelho). Use `peek()` para ler tudo que está pendente. */
  onPending?: (value: T) => void;
  /** Chamado quando o banco confirmou e não sobrou nada pendente (para apagar o rascunho). */
  onSettled?: () => void;
};

export type Autosaver<T> = {
  schedule(value: T): void;
  flush(): Promise<void>;
  hasPending(): boolean;
  /** Tudo que ainda não foi confirmado pelo banco (inclui o que está sendo enviado agora). */
  peek(): T | null;
  /** Descarta o que está pendente (ex.: a página foi excluída). */
  discard(): void;
  dispose(): void;
};

/**
 * Junta várias alterações seguidas numa gravação só (depois de `delay` ms sem mexer).
 * Se falhar, mantém o estado pendente e tenta de novo sozinho (5 s, 10 s, 20 s… até `maxRetryDelay`),
 * e também tenta assim que a internet volta.
 */
export function createAutosaver<T>(
  save: (value: T) => Promise<void>,
  onStatus: (status: SaveStatus, error?: unknown) => void,
  delay = 1000,
  retryDelay = 5000,
  options: AutosaveOptions<T> = {},
): Autosaver<T> {
  const merge = options.merge ?? ((_older: T, newer: T) => newer);
  const maxRetryDelay = options.maxRetryDelay ?? 30000;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pending: { value: T } | null = null;
  let inflight: { value: T } | null = null;
  let running: Promise<void> | null = null;
  let failures = 0;
  let disposed = false;

  const clearTimers = () => {
    if (timer) clearTimeout(timer);
    if (retryTimer) clearTimeout(retryTimer);
    timer = null;
    retryTimer = null;
  };

  const run = (): Promise<void> => {
    if (running) return running;
    running = (async () => {
      while (pending) {
        const job = pending;
        pending = null;
        inflight = job;
        onStatus("saving");
        try {
          await save(job.value);
          inflight = null;
          failures = 0;
          if (pending) onStatus("dirty");
          else {
            options.onSettled?.();
            onStatus("saved");
          }
        } catch (error) {
          inflight = null;
          // A alteração que falhou volta para a fila; se algo mais novo chegou nesse meio-tempo, os dois se juntam (o mais novo vence).
          // `schedule()` pode ter mudado `pending` durante o await; o tipo explícito evita que o TypeScript o trate como sempre nulo.
          const newer = pending as { value: T } | null;
          pending = newer ? { value: merge(job.value, newer.value) } : job;
          failures += 1;
          onStatus("error", error);
          if (!disposed && !retryTimer) {
            const wait = Math.min(retryDelay * 2 ** (failures - 1), maxRetryDelay);
            retryTimer = setTimeout(() => {
              retryTimer = null;
              void run();
            }, wait);
          }
          break;
        }
      }
    })().finally(() => {
      running = null;
    });
    return running;
  };

  const peek = (): T | null => {
    if (inflight && pending) return merge(inflight.value, pending.value);
    return (pending ?? inflight)?.value ?? null;
  };

  // Internet voltou: tenta já, sem esperar o próximo ciclo.
  const onOnline = () => {
    if (!pending || running) return;
    clearTimers();
    void run();
  };
  if (typeof window !== "undefined") window.addEventListener("online", onOnline);

  return {
    schedule(value: T) {
      pending = { value: pending ? merge(pending.value, value) : value };
      options.onPending?.(pending.value);
      // Enquanto estiver falhando, o ritmo é o das novas tentativas (não a cada digitação).
      if (failures === 0) onStatus("dirty");
      if (failures === 0 || !retryTimer) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          void run();
        }, delay);
      }
    },
    flush(): Promise<void> {
      clearTimers();
      return run();
    },
    hasPending: () => pending !== null || inflight !== null || running !== null,
    peek,
    discard() {
      clearTimers();
      pending = null;
      failures = 0;
      options.onSettled?.();
    },
    dispose() {
      disposed = true;
      clearTimers();
      if (typeof window !== "undefined") window.removeEventListener("online", onOnline);
    },
  };
}
