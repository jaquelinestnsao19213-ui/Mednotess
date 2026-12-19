// Indexa o texto dos PDFs anexados (página por página) para a busca inteligente achar o trecho e a página.
// Tudo roda no navegador (pdf.js; OCR opcional com tesseract.js), sem custo de IA.
// O texto fica em pdf_chunks (schema20.sql) e o estado de cada arquivo em pdf_index_files (schema21.sql).
//
// Como funciona a sincronização (syncPdfIndex):
//  - PDF novo → indexa tudo.
//  - PDF substituído (a impressão digital mudou) → apaga o texto antigo e indexa de novo.
//  - PDF que parou no meio ou deu erro → continua só das páginas que faltam.
//  - PDF escaneado → fica marcado "needs_ocr"; com o OCR ligado, lê só as páginas sem texto.
//  - PDF que saiu das páginas → sai do índice.
//  - Só uma sincronização roda por vez (cliques repetidos e a sincronização automática se juntam).
import { supabase } from "@/lib/supabase";
import { loadPdfjs } from "@/lib/pdfjs";
import { docPdfUrls } from "@/lib/doc";

export type PdfRef = { url: string; name: string; pageId: string };

type IndexStatus = "partial" | "done" | "needs_ocr" | "failed";
type IndexRow = {
  file_url: string;
  fingerprint: string | null;
  pages: number;
  status: IndexStatus;
  ocr_tried: boolean;
  attempts: number;
  updated_at: string;
};
type Plan = "full" | "resume" | "ocr";

export type SyncOptions = {
  /** lê por OCR as páginas sem texto (PDF escaneado). Mais lento. */
  ocr?: boolean;
  /** sincronização em segundo plano: não insiste em arquivos que falharam há pouco */
  auto?: boolean;
  /** reindexa tudo, mesmo o que não mudou */
  force?: boolean;
  onProgress?: (message: string) => void;
};

export type SyncSummary = {
  total: number;
  indexed: string[]; // novos (ou retomados)
  updated: string[]; // substituídos e reindexados
  ocr: string[]; // com páginas lidas por OCR
  needsOcr: string[]; // escaneados, ainda sem texto
  failed: string[];
  skipped: number; // já em dia
  removed: number; // saíram do índice
  stopped: boolean;
};

const OCR_MIN_CHARS = 25; // página com menos texto que isso é tratada como imagem
const OCR_LANGS = ["por", "eng"];
const TESSERACT_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
const AUTO_MAX_ATTEMPTS = 3;
const AUTO_RETRY_MS = 24 * 60 * 60 * 1000;

// sem acento e em minúsculas, com o MESMO tamanho do texto (igual ao que o servidor usa)
export function fold(text: string): string {
  let out = "";
  for (const c of Array.from(text)) {
    const d = c.normalize("NFD");
    const base = d.length > 1 && c.length === 1 ? d[0] : c;
    const lower = base.toLowerCase();
    out += lower.length === c.length ? lower : c;
  }
  return out;
}

// tabela/coluna que ainda não existe (schema20.sql / schema21.sql não rodados)
export const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error && (["42P01", "PGRST205", "42703", "PGRST204"].includes(error.code ?? "") || /pdf_chunks|pdf_index_files/i.test(error.message ?? ""));

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : typeof (cause as { message?: unknown })?.message === "string" ? (cause as { message: string }).message : "erro desconhecido";

class StopSync extends Error {}

const range = (total: number) => Array.from({ length: total }, (_, i) => i + 1);
const normalize = (raw: string) => raw.replace(/\s+/g, " ").trim().slice(0, 20_000);

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    })
  );
}

/** Todos os PDFs anexados nas páginas da conta (sem repetir o mesmo arquivo). */
export async function listAttachedPdfs(): Promise<PdfRef[]> {
  const found = new Map<string, PdfRef>();
  const size = 100;
  for (let from = 0; from < 5000; from += size) {
    const { data, error } = await supabase.from("pages").select("id,content").range(from, from + size - 1);
    if (error) throw new Error("Não foi possível ler as suas páginas.");
    for (const row of (data ?? []) as { id: string; content: unknown }[]) {
      for (const pdf of docPdfUrls(row.content)) if (!found.has(pdf.url)) found.set(pdf.url, { url: pdf.url, name: pdf.name, pageId: row.id });
    }
    if (!data || data.length < size) break;
  }
  return [...found.values()];
}

/** (compatibilidade) Endereços de PDFs que já têm texto guardado. */
export async function indexedUrls(): Promise<Set<string>> {
  const done = new Set<string>();
  const size = 1000;
  for (let from = 0; from < 20000; from += size) {
    const { data, error } = await supabase.from("pdf_chunks").select("file_url").eq("page_number", 1).range(from, from + size - 1);
    if (error) throw error;
    for (const row of (data ?? []) as { file_url: string }[]) done.add(row.file_url);
    if (!data || data.length < size) break;
  }
  return done;
}

// ---------------------------------------------------------------- estado de cada arquivo

async function loadState(): Promise<Map<string, IndexRow>> {
  const map = new Map<string, IndexRow>();
  const size = 1000;
  for (let from = 0; from < 20000; from += size) {
    const { data, error } = await supabase
      .from("pdf_index_files")
      .select("file_url,fingerprint,pages,status,ocr_tried,attempts,updated_at")
      .order("file_url")
      .range(from, from + size - 1);
    if (error) throw error;
    for (const row of (data ?? []) as IndexRow[]) map.set(row.file_url, row);
    if (!data || data.length < size) break;
  }
  return map;
}

async function saveState(userId: string, ref: PdfRef, patch: Record<string, unknown>) {
  const { error } = await supabase.from("pdf_index_files").upsert(
    { user_id: userId, file_url: ref.url, file_name: ref.name.slice(0, 200), page_id: ref.pageId, updated_at: new Date().toISOString(), ...patch },
    { onConflict: "user_id,file_url" }
  );
  if (error) throw error;
}

// Impressão digital barata (sem baixar o arquivo): tamanho + última modificação + etag.
// Se o servidor não informar nada, devolve null e o arquivo só é reindexado se a URL mudar.
async function fingerprintOf(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (!res.ok) return null;
    const length = res.headers.get("content-length") ?? "";
    const modified = res.headers.get("last-modified") ?? "";
    const etag = res.headers.get("etag") ?? "";
    return length || modified || etag ? `${length}|${modified}|${etag}` : null;
  } catch {
    return null;
  }
}

async function storedPages(url: string, emptyOnly = false): Promise<number[]> {
  const out: number[] = [];
  const size = 1000;
  for (let from = 0; from < 20000; from += size) {
    let query = supabase.from("pdf_chunks").select("page_number").eq("file_url", url).order("page_number").range(from, from + size - 1);
    if (emptyOnly) query = query.eq("content", "");
    const { data, error } = await query;
    if (error) throw error;
    for (const row of (data ?? []) as { page_number: number }[]) out.push(row.page_number);
    if (!data || data.length < size) break;
  }
  return out;
}

async function countChunks(url: string): Promise<{ done: number; withText: number; ocr: number }> {
  const base = () => supabase.from("pdf_chunks").select("id", { count: "exact", head: true }).eq("file_url", url);
  const [all, text, ocr] = await Promise.all([base(), base().neq("content", ""), base().eq("ocr", true).neq("content", "")]);
  for (const result of [all, text, ocr]) if (result.error) throw result.error;
  return { done: all.count ?? 0, withText: text.count ?? 0, ocr: ocr.count ?? 0 };
}

// ---------------------------------------------------------------- OCR (opcional)

type OcrWorker = { recognize(image: HTMLCanvasElement): Promise<{ data: { text: string } }>; terminate(): Promise<unknown> };
type TesseractGlobal = { createWorker(langs: string[]): Promise<OcrWorker> };
type PdfPageLike = { getViewport(options: { scale: number }): { width: number; height: number }; render(options: unknown): { promise: Promise<unknown> } };

// O leitor de OCR só é baixado quando o OCR é usado (não pesa no resto do app).
async function loadTesseract(): Promise<TesseractGlobal> {
  const holder = window as unknown as { Tesseract?: TesseractGlobal };
  if (holder.Tesseract) return holder.Tesseract;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TESSERACT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Não consegui carregar o leitor de OCR. Verifique a conexão e tente de novo."));
    document.head.appendChild(script);
  });
  if (!holder.Tesseract) throw new Error("O leitor de OCR não iniciou. Tente de novo.");
  return holder.Tesseract;
}

async function ocrPage(page: PdfPageLike, worker: OcrWorker): Promise<string> {
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(2.5, Math.max(1, 1800 / base.width));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const context = canvas.getContext("2d");
  if (!context) return "";
  context.fillStyle = "#fff"; // fundo branco: sem isso o OCR enxerga texto preto sobre transparente
  context.fillRect(0, 0, canvas.width, canvas.height);
  try {
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const { data } = await worker.recognize(canvas);
    return data.text ?? "";
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

// ---------------------------------------------------------------- indexação de um arquivo

type Ctx = {
  userId: string;
  opts: SyncOptions;
  label: string;
  report: (message: string) => void;
  getWorker: () => Promise<OcrWorker>;
  onPage?: (done: number, total: number) => void;
};
type Item = { ref: PdfRef; plan: Plan; fp: string | null; prev?: IndexRow };
type FileResult = { total: number; withText: number; ocrPages: number; status: IndexStatus };

let stopRequested = false;

async function processFile(ctx: Ctx, item: Item): Promise<FileResult> {
  const { userId, opts, label, report } = ctx;
  const { ref, plan, fp, prev } = item;

  // arquivo substituído: o texto antigo não vale mais
  if (plan === "full") {
    const { error } = await supabase.from("pdf_chunks").delete().eq("file_url", ref.url);
    if (error) throw error;
  }
  // marca como "em andamento": se o navegador fechar no meio, a próxima sincronização continua dali
  await saveState(userId, ref, {
    fingerprint: fp ?? (plan === "full" ? null : prev?.fingerprint ?? null),
    status: "partial",
    attempts: (prev?.attempts ?? 0) + 1,
    last_error: null,
    ...(plan === "full" ? { pages: 0, pages_done: 0, pages_with_text: 0, pages_ocr: 0, ocr_tried: false } : {}),
  });

  const response = await fetch(ref.url);
  if (!response.ok) throw new Error(`Não consegui abrir ${ref.name}.`);
  const buffer = await response.arrayBuffer();

  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  try {
    const total = doc.numPages;
    let todo: number[];
    if (plan === "full") todo = range(total);
    else if (plan === "resume") {
      const have = new Set(await storedPages(ref.url));
      todo = range(total).filter((n) => !have.has(n));
    } else todo = (await storedPages(ref.url, true)).filter((n) => n <= total); // só as páginas que ficaram sem texto

    const useOcr = !!opts.ocr;
    let batch: Record<string, unknown>[] = [];
    const flush = async () => {
      if (!batch.length) return;
      const { error } = await supabase.from("pdf_chunks").upsert(batch, { onConflict: "user_id,file_url,page_number" });
      if (error) throw error;
      batch = [];
    };

    for (let i = 0; i < todo.length; i++) {
      if (stopRequested) {
        await flush();
        throw new StopSync();
      }
      const number = todo[i];
      const page = await doc.getPage(number);
      let content = "";
      let viaOcr = false;
      try {
        if (plan !== "ocr") {
          const text = await page.getTextContent();
          content = normalize((text.items as { str?: string }[]).map((entry) => entry.str ?? "").join(" "));
        }
        if (useOcr && content.length < OCR_MIN_CHARS) {
          const worker = await ctx.getWorker();
          const read = normalize(await ocrPage(page as unknown as PdfPageLike, worker));
          if (read.length > content.length) {
            content = read;
            viaOcr = true;
          }
        }
      } finally {
        page.cleanup();
      }
      batch.push({
        user_id: userId,
        page_id: ref.pageId,
        file_url: ref.url,
        file_name: ref.name.slice(0, 200),
        page_number: number,
        content,
        content_fold: fold(content),
        ocr: viaOcr,
      });
      if (batch.length >= 25) await flush();
      report(`${label} ${ref.name} · p. ${i + 1}/${todo.length}${useOcr ? " (OCR ligado)" : ""}`);
      ctx.onPage?.(i + 1, todo.length);
    }
    await flush();

    // o PDF ficou menor: tira do índice as páginas que não existem mais
    const trim = await supabase.from("pdf_chunks").delete().eq("file_url", ref.url).gt("page_number", total);
    if (trim.error) throw trim.error;

    const counts = await countChunks(ref.url);
    const ocrTried = useOcr || (plan !== "full" && !!prev?.ocr_tried);
    const mostlyImages = counts.withText * 2 < total; // menos da metade das páginas tem texto
    const status: IndexStatus = counts.done < total ? "partial" : mostlyImages && !ocrTried ? "needs_ocr" : "done";
    await saveState(userId, ref, {
      fingerprint: fp ?? (plan === "full" ? null : prev?.fingerprint ?? null),
      pages: total,
      pages_done: counts.done,
      pages_with_text: counts.withText,
      pages_ocr: counts.ocr,
      status,
      ocr_tried: ocrTried,
      attempts: 0,
      last_error: null,
    });
    return { total, withText: counts.withText, ocrPages: counts.ocr, status };
  } finally {
    await doc.destroy();
  }
}

// ---------------------------------------------------------------- sincronização

function decidePlan(prev: IndexRow | undefined, fp: string | null, opts: SyncOptions): Plan | null {
  if (opts.force || !prev) return "full"; // novo
  if (fp && prev.fingerprint && fp !== prev.fingerprint) return "full"; // substituído
  if (prev.status === "failed") {
    const recent = Date.now() - new Date(prev.updated_at).getTime() < AUTO_RETRY_MS;
    if (opts.auto && (prev.attempts >= AUTO_MAX_ATTEMPTS || recent)) return null; // não insiste sozinho
    return "resume";
  }
  if (prev.status === "partial") return "resume"; // parou no meio
  if (prev.status === "needs_ocr" && opts.ocr && !prev.ocr_tried) return "ocr";
  return null; // em dia
}

async function run(opts: SyncOptions, report: (message: string) => void): Promise<SyncSummary> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error("Entre novamente para indexar.");

  const summary: SyncSummary = { total: 0, indexed: [], updated: [], ocr: [], needsOcr: [], failed: [], skipped: 0, removed: 0, stopped: false };
  const state = await loadState(); // falha logo se o schema21.sql ainda não foi rodado
  report("Procurando PDFs nas suas páginas…");
  const attached = await listAttachedPdfs();
  summary.total = attached.length;

  // PDFs que saíram das páginas (removidos ou trocados por outro arquivo) saem do índice
  if (attached.length) {
    const keep = new Set(attached.map((p) => p.url));
    const gone = [...state.keys()].filter((url) => !keep.has(url));
    for (let i = 0; i < gone.length; i += 20) {
      const slice = gone.slice(i, i + 20);
      const chunks = await supabase.from("pdf_chunks").delete().in("file_url", slice);
      if (chunks.error) throw chunks.error;
      const files = await supabase.from("pdf_index_files").delete().in("file_url", slice);
      if (files.error) throw files.error;
      summary.removed += slice.length;
      for (const url of slice) state.delete(url);
    }
  }
  if (!attached.length) return summary;

  report("Verificando quais PDFs mudaram…");
  const prints = new Map<string, string | null>();
  await mapLimit(attached, 6, async (pdf) => {
    prints.set(pdf.url, await fingerprintOf(pdf.url));
  });

  const todo: Item[] = [];
  for (const ref of attached) {
    const prev = state.get(ref.url);
    const fp = prints.get(ref.url) ?? null;
    const plan = decidePlan(prev, fp, opts);
    if (plan) {
      todo.push({ ref, plan, fp, prev });
      continue;
    }
    summary.skipped++;
    if (prev && !prev.fingerprint && fp) await saveState(userId, ref, { fingerprint: fp }); // guarda a impressão digital de arquivos antigos
    if (prev?.status === "needs_ocr") summary.needsOcr.push(ref.name);
  }

  const ocr: { worker: OcrWorker | null } = { worker: null };
  const getWorker = async () => {
    if (!ocr.worker) {
      report("Carregando o leitor de OCR (na primeira vez demora um pouco)…");
      const tesseract = await loadTesseract();
      ocr.worker = await tesseract.createWorker(OCR_LANGS);
    }
    return ocr.worker;
  };

  try {
    for (let i = 0; i < todo.length; i++) {
      if (stopRequested) {
        summary.stopped = true;
        break;
      }
      const item = todo[i];
      const ctx: Ctx = { userId, opts, report, getWorker, label: `${i + 1}/${todo.length}` };
      try {
        const result = await processFile(ctx, item);
        if (item.plan === "full") (item.prev ? summary.updated : summary.indexed).push(item.ref.name);
        else if (item.plan === "resume") summary.indexed.push(item.ref.name);
        if (result.ocrPages > 0) summary.ocr.push(item.ref.name);
        if (result.status === "needs_ocr") summary.needsOcr.push(item.ref.name);
      } catch (cause) {
        if (cause instanceof StopSync) {
          summary.stopped = true;
          break;
        }
        if (isMissingTable(cause as { code?: string; message?: string })) throw cause;
        summary.failed.push(item.ref.name);
        await saveState(userId, item.ref, { status: "failed", last_error: errorMessage(cause).slice(0, 300) }).catch(() => undefined);
      }
    }
  } finally {
    if (ocr.worker) await ocr.worker.terminate().catch(() => undefined);
  }
  return summary;
}

let current: Promise<SyncSummary> | null = null;
let currentOpts: SyncOptions = {};
const listeners = new Set<(message: string) => void>();

export const isSyncRunning = () => current !== null;
/** Pede para a sincronização parar depois da página atual (o que já foi lido fica guardado). */
export const stopSync = () => {
  stopRequested = true;
};

/** Mantém o índice em dia. Só uma por vez: chamadas repetidas se juntam à que já está rodando. */
export function syncPdfIndex(opts: SyncOptions = {}): Promise<SyncSummary> {
  // pediu OCR mas a que está rodando é sem OCR: espera terminar e roda de novo com OCR
  if (current && opts.ocr && !currentOpts.ocr) return current.catch(() => undefined).then(() => syncPdfIndex(opts));
  if (opts.onProgress) listeners.add(opts.onProgress);
  if (!current) {
    stopRequested = false;
    currentOpts = opts;
    current = run(opts, (message) => listeners.forEach((fn) => fn(message))).finally(() => {
      current = null;
      listeners.clear();
    });
  }
  return current;
}

/** (compatibilidade) Indexa um único PDF inteiro, sem OCR. Prefira syncPdfIndex. */
export async function indexPdf(ref: PdfRef, onProgress?: (done: number, total: number) => void): Promise<{ pages: number; withText: number }> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) throw new Error("Entre novamente para indexar.");
  stopRequested = false;
  const result = await processFile(
    {
      userId,
      opts: {},
      label: "",
      report: () => undefined,
      getWorker: async () => {
        throw new Error("OCR indisponível aqui.");
      },
      onPage: onProgress,
    },
    { ref, plan: "full", fp: await fingerprintOf(ref.url) }
  );
  return { pages: result.total, withText: result.withText };
}
