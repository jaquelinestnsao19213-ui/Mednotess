"use client";

import { BannerDecor, type Decor } from "@/components/BannerDecor";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { JSONContent } from "@tiptap/core";
import { supabase } from "@/lib/supabase";
import { uploadFile } from "@/lib/upload";
import { LESSON_TEMPLATE, toDoc } from "@/lib/doc";
import type { PageRow } from "@/lib/types";
import PageAssistant from "@/components/PageAssistant";
import NotebookPersonalization from "@/components/NotebookPersonalization";
import NotebookWorkspace, { type PaperSetting } from "@/components/NotebookWorkspace";
import { CoverArt } from "@/components/NotebookCover";
import SubpagesTable from "@/components/SubpagesTable";
import PageMovePicker from "@/components/PageMovePicker";
import SharePanel from "@/components/SharePanel";
import { deletePages, deletionMessage, movePage, planDeletion } from "@/lib/page-ops";
import { measureOwnerBlocks } from "@/lib/ink-anchors";
import { createAutosaver, type Autosaver, type SaveStatus } from "@/lib/autosave";
import { clearDraft, mergePatch, readDraft, writeDraft, type Patch } from "@/lib/page-save";

const Editor = dynamic(() => import("@/components/Editor"), { ssr: false });

type Crumb = { id: string; title: string };
// share_token só existe depois de executar o schema21.sql
type SharedPageRow = PageRow & { share_token?: string | null };

// Enquadramento do banner: deslocamento (fração da largura/altura do banner), zoom e altura em pixels (nulo = altura padrão).
// Com foto, x/y são o ponto da foto em foco (0–100%), z o zoom, f mostra a foto inteira e l é o brilho.
type BannerView = { x: number; y: number; z: number; h: number | null; f?: boolean; l?: number };
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

// Tamanho de referência da escrita à mão: largura da folha (em pixels) e espaço entre parágrafos da tela em que a escrita foi feita.
// Fica guardado na página (chave "inkRef") para o link compartilhado montar a folha do mesmo jeito e a escrita ficar no lugar.
// "tops" e "h": topo de cada bloco do texto (e altura total) nesta tela, para o link compartilhado corrigir diferenças de altura
// (imagens, vídeos, tabelas) e a escrita continuar ao lado do mesmo trecho do texto.
// "sigs": assinatura de cada bloco (tipo + começo do texto ou endereço da mídia), para casar os blocos pelo conteúdo.
type InkRef = { w: number; pg: "compact" | "normal" | "airy"; tops?: number[]; h?: number; sigs?: string[] };

function readInkRef(value: unknown): InkRef | null {
  const r = value as { w?: unknown; pg?: unknown; tops?: unknown; h?: unknown; sigs?: unknown } | null | undefined;
  if (!r || typeof r.w !== "number" || !Number.isFinite(r.w) || r.w < 200 || r.w > 4000) return null;
  const ref: InkRef = { w: Math.round(r.w), pg: r.pg === "compact" || r.pg === "airy" ? r.pg : "normal" };
  if (
    Array.isArray(r.tops) &&
    r.tops.length > 0 &&
    r.tops.length <= 5000 &&
    r.tops.every((t) => typeof t === "number" && Number.isFinite(t)) &&
    typeof r.h === "number" &&
    Number.isFinite(r.h) &&
    r.h > 0
  ) {
    ref.tops = r.tops as number[];
    ref.h = r.h;
    if (Array.isArray(r.sigs) && r.sigs.length === r.tops.length && r.sigs.every((s) => typeof s === "string")) {
      ref.sigs = r.sigs as string[];
    }
  }
  return ref;
}

// Mede a folha do editor nesta tela (a mesma área sobre a qual a escrita à mão é desenhada).
function measureInkRef(): InkRef | null {
  const tip = document.querySelector<HTMLElement>(".editor .tiptap");
  const wrap = tip?.closest<HTMLElement>('[style*="position: relative"]') ?? tip?.closest<HTMLElement>(".editor") ?? null;
  const w = wrap?.clientWidth ?? 0;
  if (w < 200) return null;
  const pg = document.documentElement.dataset.pg;
  return { w: Math.round(w), pg: pg === "compact" || pg === "airy" ? pg : "normal" };
}

// Traços e textos da escrita à mão desta página (nulo quando não há nenhum).
function inkItemsOf(doc: JSONContent): unknown[] | null {
  const items = (doc.inkLayer as { items?: unknown } | null | undefined)?.items;
  return Array.isArray(items) && items.length > 0 ? items : null;
}

export default function PageRoute() {
  const { id } = useParams<{ id: string }>();
  return <PageView key={id} id={id} />;
}

function PageView({ id }: { id: string }) {
  const router = useRouter();
  const [page, setPage] = useState<SharedPageRow | null>(null);
  const [children, setChildren] = useState<PageRow[]>([]);
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [movingSelf, setMovingSelf] = useState(false);

  // Ajuste do banner por gestos: arrastar (mover), pinça (zoom) e puxar a borda de baixo (altura).
  const [bannerEdit, setBannerEdit] = useState(false);
  const [liveBanner, setLiveBanner] = useState<BannerView | null>(null);
  const liveRef = useRef<BannerView | null>(null);
  const artRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "pan"; sx: number; sy: number; bx: number; by: number } | { kind: "pinch"; d0: number; z0: number } | null>(null);
  const dragH = useRef<{ y0: number; h0: number } | null>(null);

  // Salvamento: a fila só esvazia depois que o banco confirma (lib/autosave.ts); se falhar, tenta de novo sozinha
  // e as alterações ficam guardadas num rascunho neste aparelho (lib/page-save.ts) até serem confirmadas.
  const saverRef = useRef<Autosaver<Patch> | null>(null);
  const statusRef = useRef<SaveStatus>("idle");
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const [mariaSelection, setMariaSelection] = useState<string | null>(null);
  const mariaReplaceRef = useRef<((replacement: string) => void) | null>(null);

  // Referência da escrita à mão: a que está guardada na página e os traços a que ela se refere.
  // Se os traços mudarem (escreveu ou mexeu na escrita), a referência passa a ser a desta tela; se só o texto mudou, continua a mesma.
  const pageRef = useRef<SharedPageRow | null>(null);
  pageRef.current = page;
  const inkRefRef = useRef<InkRef | null>(null);
  const lastInkItems = useRef<unknown[] | null>(null);

  function withInkRef(doc: JSONContent): JSONContent {
    const items = inkItemsOf(doc);
    if (!items) return doc;
    if (items !== lastInkItems.current || !inkRefRef.current) {
      const measured = measureInkRef();
      if (measured) inkRefRef.current = measured;
    }
    lastInkItems.current = items;
    return inkRefRef.current ? { ...doc, inkRef: inkRefRef.current } : doc;
  }

  // Na hora de salvar, guarda também o topo de cada bloco do texto (na largura em que a escrita foi feita).
  // O link do visitante compara com os blocos dele e desloca a escrita junto, mesmo que imagens ou vídeos tenham altura diferente.
  function withBlockMap(doc: JSONContent): JSONContent {
    // Editor já fechado (saindo da página): não dá para medir, mantém o que já estava.
    if (!document.querySelector(".editor .tiptap")) return doc;
    // Com um recolhível fechado, os blocos de baixo estão deslocados para cima: medir agora gravaria
    // um mapa recolhido e a escrita seria deslocada ao reabrir. Mantém a referência anterior.
    if (document.querySelector('.editor .toggle[data-open="false"]')) {
      return inkRefRef.current ? { ...doc, inkRef: inkRefRef.current } : doc;
    }
    const base = inkRefRef.current ?? measureInkRef();
    if (!base) return doc;
    const ref: InkRef = { w: base.w, pg: base.pg };
    const map = measureOwnerBlocks();
    // Só vale se a folha foi medida na mesma largura em que a escrita está posicionada.
    if (map && Math.abs(map.w - base.w) <= 2) {
      ref.tops = map.tops;
      ref.h = map.h;
      ref.sigs = map.sigs;
    }
    inkRefRef.current = ref;
    return { ...doc, inkRef: ref };
  }

  // Grava uma alteração no banco. Lança erro se não for confirmada (o salvador então mantém na fila e tenta de novo).
  async function writePatch(patch: Patch) {
    const next: Patch = { ...patch };
    const content = next.content as JSONContent | undefined;
    if (content && inkItemsOf(content)) next.content = withBlockMap(content);
    const { data, error } = await supabase.from("pages").update(next).eq("id", id).select("id");
    if (error) throw error;
    // Sem erro mas sem nenhuma linha atualizada (sessão expirada, sem permissão ou página apagada): não vale como salvo.
    if (!data || data.length === 0) throw new Error("A página não foi atualizada (sessão expirada ou sem permissão).");
  }
  const writeRef = useRef(writePatch);
  writeRef.current = writePatch;

  // Rascunho local: tudo que ainda não foi confirmado (inclui o que está sendo enviado agora).
  function persistDraftNow() {
    const value = saverRef.current?.peek();
    if (value) writeDraft(id, value);
  }
  function persistDraftSoon() {
    if (draftTimer.current) return;
    draftTimer.current = setTimeout(() => {
      draftTimer.current = null;
      persistDraftNow();
    }, 400);
  }

  function getSaver(): Autosaver<Patch> {
    if (!saverRef.current) {
      saverRef.current = createAutosaver<Patch>(
        (patch) => writeRef.current(patch),
        (next, cause) => {
          if (next === "error") console.error("Falha ao salvar a página:", cause);
          statusRef.current = next;
          setStatus(next);
          if (next === "saved") setError((current) => (current && current.startsWith("Recuperei") ? null : current));
        },
        800,
        5000,
        {
          merge: mergePatch,
          onPending: persistDraftSoon,
          onSettled: () => {
            if (draftTimer.current) {
              clearTimeout(draftTimer.current);
              draftTimer.current = null;
            }
            clearDraft(id);
          },
        },
      );
    }
    return saverRef.current;
  }

  function save(patch: Patch) {
    getSaver().schedule(patch);
  }

  function update(patch: Partial<PageRow>) {
    setPage((p) => (p ? { ...p, ...patch } : p));
    save(patch);
  }

  // Converte o texto da assistente (títulos ##, listas, **negrito**) em blocos do editor.
  function inlineNodes(text: string): JSONContent[] {
    const nodes: JSONContent[] = [];
    text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
      if (!part) return;
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) nodes.push({ type: "text", text: part.slice(2, -2), marks: [{ type: "bold" }] });
      else nodes.push({ type: "text", text: part });
    });
    return nodes;
  }

  function insertAssistantText(text: string) {
    if (!page) return;
    const doc = toDoc(page.content);
    const blocks: JSONContent[] = [];
    let list: { type: "bulletList" | "orderedList"; items: JSONContent[] } | null = null;
    const flush = () => {
      if (list) blocks.push({ type: list.type, content: list.items });
      list = null;
    };
    const lines = text.split(/\n/);
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index].trim();
      const nextLine = lines[index + 1]?.trim() ?? "";
      const isTable = line.includes("|") && /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(nextLine);
      if (isTable) {
        flush();
        const parseCells = (value: string) => value.replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
        const rows: JSONContent[] = [];
        for (; index < lines.length; index++) {
          const rowLine = lines[index].trim();
          if (!rowLine.includes("|")) { index--; break; }
          if (/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(rowLine)) continue;
          const cells = parseCells(rowLine);
          rows.push({
            type: "tableRow",
            content: cells.map((cell, cellIndex) => ({
              type: rows.length === 0 ? "tableHeader" : "tableCell",
              content: [{ type: "paragraph", content: inlineNodes(cell) }],
            })),
          });
        }
        if (rows.length) blocks.push({ type: "table", content: rows });
        continue;
      }
      if (!line) { flush(); continue; }
      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      const bullet = line.match(/^[-*•]\s+(.*)$/);
      const numbered = line.match(/^\d+[.)]\s+(.*)$/);
      if (heading) {
        flush();
        blocks.push({ type: "heading", attrs: { level: Math.min(3, Math.max(2, heading[1].length)) }, content: inlineNodes(heading[2]) });
      } else if (bullet || numbered) {
        const kind = bullet ? "bulletList" : "orderedList";
        if (list && list.type !== kind) flush();
        if (!list) list = { type: kind, items: [] };
        list.items.push({ type: "listItem", content: [{ type: "paragraph", content: inlineNodes((bullet ?? numbered)![1]) }] });
      } else {
        flush();
        blocks.push({ type: "paragraph", content: inlineNodes(line) });
      }
    }
    flush();
    const content = [...(doc.content ?? []), { type: "horizontalRule" }, ...blocks];
    const next = { ...doc, content };
    setPage((current) => current ? { ...current, content: next } : current);
    save({ content: next });
    setEditorVersion((version) => version + 1);
  }

  useEffect(() => {
    // Saindo da aba ou do app: guarda o rascunho no aparelho e já tenta enviar.
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        persistDraftNow();
        void saverRef.current?.flush();
      }
    };
    const onPageHide = () => {
      persistDraftNow();
      void saverRef.current?.flush();
    };
    // Se o salvamento estiver falhando, avisa antes de fechar a aba (o rascunho também fica guardado no aparelho).
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (statusRef.current !== "error") return;
      persistDraftNow();
      event.preventDefault();
      event.returnValue = "";
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      persistDraftNow();
      if (draftTimer.current) {
        clearTimeout(draftTimer.current);
        draftTimer.current = null;
      }
      const saver = saverRef.current;
      saverRef.current = null;
      if (saver) {
        void saver.flush();
        saver.dispose();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      const { data: row } = await supabase.from("pages").select("*").eq("id", id).maybeSingle();
      if (!row) return setNotFound(true);
      let current = row as SharedPageRow;

      // Rascunho deste aparelho: alterações que não chegaram a ser confirmadas pelo banco (internet caiu, aba fechada...).
      const draft = readDraft(id);
      let recovered: Patch | null = null;
      if (draft) {
        const serverTime = Date.parse(current.updated_at) || 0;
        if (serverTime <= draft.savedAt) {
          current = { ...current, ...(draft.patch as Partial<SharedPageRow>) };
          recovered = draft.patch;
        } else {
          // A página foi atualizada depois, em outro lugar: vale a versão mais nova.
          clearDraft(id);
          setError("Este aparelho tinha alterações não enviadas, mas a página foi atualizada depois em outro lugar. Mantive a versão mais nova.");
        }
      }

      const loaded = toDoc(current.content);
      inkRefRef.current = readInkRef((loaded as { inkRef?: unknown }).inkRef);
      lastInkItems.current = inkItemsOf(loaded);
      setPage(current);
      if (recovered) {
        setError("Recuperei alterações que não tinham sido salvas e estou enviando agora.");
        getSaver().schedule(recovered);
      }

      await loadChildren();

      const trail: Crumb[] = [];
      let parent = current.parent_id;
      for (let i = 0; i < 10 && parent; i++) {
        const { data: p } = await supabase.from("pages").select("id,title,parent_id").eq("id", parent).maybeSingle();
        if (!p) break;
        trail.unshift({ id: p.id, title: p.title });
        parent = p.parent_id;
      }
      setCrumbs(trail);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reloadKey]);

  // Páginas com escrita à mão feitas antes desta correção não têm a referência guardada (largura da folha, topo e assinatura de cada bloco):
  // ao abrir a página, o que esta tela mostra (onde a escrita aparece certinha) é guardado, e o link compartilhado passa a usar isso.
  // Espera as imagens carregarem para medir as alturas certas.
  useEffect(() => {
    if (!page?.id) return;
    let tries = 0;
    const iv = window.setInterval(() => {
      tries += 1;
      const cur = pageRef.current;
      if (!cur || tries > 12 || (inkRefRef.current?.tops && inkRefRef.current?.sigs)) {
        window.clearInterval(iv);
        return;
      }
      const doc = toDoc(cur.content);
      if (!inkItemsOf(doc)) {
        window.clearInterval(iv);
        return;
      }
      const base = inkRefRef.current ?? measureInkRef();
      const map = measureOwnerBlocks();
      if (!base || !map) return;
      window.clearInterval(iv);
      const ref: InkRef = { w: base.w, pg: base.pg };
      // As alturas só valem se foram medidas na largura em que a escrita foi feita.
      if (Math.abs(map.w - base.w) <= 2) {
        ref.tops = map.tops;
        ref.h = map.h;
        ref.sigs = map.sigs;
      } else if (inkRefRef.current) {
        return;
      }
      inkRefRef.current = ref;
      const next = { ...doc, inkRef: ref };
      setPage((c) => (c ? { ...c, content: next } : c));
      save({ content: next });
    }, 1000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.id]);

  async function loadChildren() {
    const { data: kids } = await supabase.from("pages").select("*").eq("parent_id", id).order("position").order("created_at");
    setChildren((kids ?? []) as PageRow[]);
  }

  async function addChild(kind: "lesson" | "page") {
    const row =
      kind === "lesson"
        ? { title: "Nova aula / tema", type: "lesson", content: LESSON_TEMPLATE }
        : { title: "Nova página", type: "page" };
    const { data, error } = await supabase
      .from("pages")
      .insert({ ...row, parent_id: id, position: children.length })
      .select("id")
      .single();
    if (error || !data) return setError("Não foi possível criar a página.");
    router.push(`/p/${data.id}`);
  }

  async function onCover(file: File | undefined) {
    if (!file) return;
    try {
      const url = await uploadFile(file);
      if (!page) return;
      // A foto do banner é separada da capa do caderno: enviar uma foto não mexe na capa.
      const v = (page.props?.visual ?? {}) as Record<string, unknown>;
      update({ props: { ...page.props, visual: { ...v, bannerPhoto: url, bannerPX: 50, bannerPY: 50, bannerPZ: 1, bannerFit: false, bannerLight: 100 } } });
      setBannerEdit(true);
    } catch {
      setError("Não foi possível enviar a capa. Confira se rodou o schema2.sql no Supabase.");
    }
  }

  async function remove() {
    if (!page) return;
    const plan = await planDeletion(id);
    if (!plan) return setError("Não foi possível conferir o que será excluído. Tente de novo.");
    if (!window.confirm(deletionMessage(page.title, plan))) return;
    // A página vai ser apagada: o que estava na fila (e o rascunho) não deve mais ser enviado.
    saverRef.current?.discard();
    if (!(await deletePages(plan.ids))) return setError("Não foi possível excluir.");
    router.push(page.parent_id ? `/p/${page.parent_id}` : "/");
  }

  async function moveSelf(destination: string | null) {
    setMovingSelf(false);
    if (!(await movePage(id, destination))) return setError("Não foi possível mover esta página.");
    setError(null);
    setReloadKey((key) => key + 1);
  }

  if (notFound) return <p className="empty">Página não encontrada. <Link href="/">Voltar ao início</Link></p>;
  if (!page) return <p className="muted">Carregando…</p>;

  const isLesson = page.type === "lesson";
  const visual = (page.props?.visual ?? {}) as Record<string, unknown>;
  const paper = visual.paper as PaperSetting | undefined;

  // Enquadramento do banner: o que está salvo na página, ou o que está sendo ajustado agora com os dedos.
  const ownPhoto = typeof visual.bannerPhoto === "string" ? visual.bannerPhoto : "";
  // Páginas antigas: sem capa ilustrada, a foto da capa continua aparecendo no banner.
  const photo = ownPhoto || (!visual.coverStyle ? page.cover_url ?? "" : "");
  // Título abaixo da capa: a usuária escolhe no menu •••. Sem escolha, nos cadernos ele some quando o nome já está na capa.
  const notebookView = isLesson || page.type === "notebook" || page.type === "page";
  const nameOnCover = !photo || (Array.isArray(visual.bannerDecor) && (visual.bannerDecor as Decor[]).some((d) => d.k === "title"));
  const hideTitle = notebookView && (typeof visual.showTitle === "boolean" ? !visual.showTitle : nameOnCover);
  const height = typeof visual.bannerH === "number" && Number.isFinite(visual.bannerH) ? clamp(visual.bannerH, 70, 360) : null;
  const stored: BannerView = photo
    ? {
        x: clamp(num(visual.bannerPX, 50), 0, 100),
        y: clamp(num(visual.bannerPY, 50), 0, 100),
        z: clamp(num(visual.bannerPZ, 1), 1, 4),
        h: height,
        f: visual.bannerFit === true,
        l: clamp(num(visual.bannerLight, 100), 50, 150),
      }
    : {
        x: clamp(num(visual.bannerX, 0), -1, 1),
        y: clamp(num(visual.bannerY, 0), -1, 1),
        z: clamp(num(visual.bannerZoom, 1), 0.3, 4),
        h: height,
      };
  const view = liveBanner ?? stored;
  const zMin = photo ? 1 : 0.3;
  const reset = photo ? { x: 50, y: 50, z: 1, f: false, l: 100 } : { x: 0, y: 0, z: 1 };
  const hasCustomBanner = stored.h !== null || stored.x !== reset.x || stored.y !== reset.y || stored.z !== 1 || !!stored.f || (stored.l ?? 100) !== 100;
  const toProps = (v: BannerView) => photo
    ? { bannerPX: v.x, bannerPY: v.y, bannerPZ: v.z, bannerH: v.h, bannerFit: !!v.f, bannerLight: v.l ?? 100 }
    : { bannerX: v.x, bannerY: v.y, bannerZoom: v.z, bannerH: v.h };
  const setBanner = (patch: Record<string, unknown>) => update({ props: { ...page.props, visual: { ...visual, ...patch } } });
  const setLive = (v: BannerView | null) => {
    liveRef.current = v;
    setLiveBanner(v);
  };
  const commitBanner = () => {
    const v = liveRef.current;
    if (!v) return;
    setLive(null);
    setBanner(toProps(v));
  };
  const startPan = (clientX: number, clientY: number) => {
    const b = liveRef.current ?? stored;
    gesture.current = { kind: "pan", sx: clientX, sy: clientY, bx: b.x, by: b.y };
  };
  const onArtDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!bannerEdit) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...touches.current.values()];
    if (pts.length >= 2) {
      const b = liveRef.current ?? stored;
      gesture.current = { kind: "pinch", d0: Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)), z0: b.z };
    } else {
      startPan(e.clientX, e.clientY);
    }
  };
  const onArtMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!bannerEdit || !touches.current.has(e.pointerId)) return;
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const base = liveRef.current ?? stored;
    if (g.kind === "pinch") {
      const pts = [...touches.current.values()];
      if (pts.length < 2) return;
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setLive({ ...base, z: clamp((g.z0 * d) / g.d0, zMin, 4) });
    } else if (photo) {
      // Arrasta a própria foto, revelando as partes cortadas.
      const img = artRef.current?.querySelector("img");
      if (!img || !img.naturalWidth) return;
      const W = img.clientWidth, H = img.clientHeight;
      const k = (base.f ? Math.min : Math.max)(W / img.naturalWidth, H / img.naturalHeight);
      const move = (from: number, delta: number, size: number, box: number) => {
        const spare = size * base.z - box;
        return Math.abs(spare) < 1 ? from : clamp(from - (delta / spare) * 100, 0, 100);
      };
      setLive({ ...base, x: move(g.bx, e.clientX - g.sx, img.naturalWidth * k, W), y: move(g.by, e.clientY - g.sy, img.naturalHeight * k, H) });
      gesture.current = { kind: "pan", sx: e.clientX, sy: e.clientY, bx: liveRef.current!.x, by: liveRef.current!.y };
    } else {
      const rect = artRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      setLive({
        ...base,
        x: clamp(g.bx + (e.clientX - g.sx) / rect.width, -1, 1),
        y: clamp(g.by + (e.clientY - g.sy) / rect.height, -1, 1),
      });
    }
  };
  const onArtUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (touches.current.size === 1) {
      // Soltou um dedo da pinça: continua arrastando com o outro, sem pular.
      const p = [...touches.current.values()][0];
      startPan(p.x, p.y);
      return;
    }
    if (touches.current.size === 0) {
      gesture.current = null;
      commitBanner();
    }
  };
  const onHandleDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragH.current = { y0: e.clientY, h0: artRef.current?.getBoundingClientRect().height ?? 150 };
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragH.current;
    if (!d) return;
    const base = liveRef.current ?? stored;
    setLive({ ...base, h: clamp(d.h0 + e.clientY - d.y0, 70, 360) });
  };
  const onHandleUp = () => {
    if (!dragH.current) return;
    dragH.current = null;
    commitBanner();
  };

  const table = (
    <SubpagesTable
      parent={page}
      grandparent={crumbs.length ? crumbs[crumbs.length - 1] : null}
      items={children}
      setItems={(updater) => setChildren(updater)}
      reload={loadChildren}
      onAdd={addChild}
      onError={setError}
    />
  );

    const editor = (
    <Editor 
      key={`${page.id}-${editorVersion}`} 
      initial={toDoc(page.content)} 
      onAskMaria={(text, replace) => { mariaReplaceRef.current = replace; setMariaSelection(text); }}
      onChange={(raw: JSONContent) => {
        // Guarda junto a largura da folha em que a escrita à mão está posicionada (para o link compartilhado)
        const doc = withInkRef(raw);
        // Atualiza o estado da página local imediatamente para o PageAssistant receber o texto novo
        setPage((current) => current ? { ...current, content: doc } : current);
        // Entra na fila de salvamento (espera, junta alterações, tenta de novo se falhar)
        save({ content: doc });
      }} 
    />
  );

  return (
    <>
      <nav className="crumbs" aria-label="Caminho">
        <Link href="/">Início</Link>
        {crumbs.map((c) => (
          <span key={c.id}>
            <span className="sep">/</span>
            <Link href={`/p/${c.id}`}>{c.title || "Sem título"}</Link>
          </span>
        ))}
      </nav>

      <section className="subject-banner" style={{ ["--subject-color" as string]: (visual.widgetColor as string | undefined) ?? "#526d62" }}>
        <BannerDecor items={Array.isArray(visual.bannerDecor) ? (visual.bannerDecor as Decor[]) : []} title={page.title || "Sem título"} editing={bannerEdit} onChange={(next) => setBanner({ bannerDecor: next })}>
        <div
          ref={artRef}
          className={`subject-banner-art${bannerEdit ? " editing" : ""}`}
          style={view.h ? { height: view.h } : undefined}
          onPointerDown={onArtDown}
          onPointerMove={onArtMove}
          onPointerUp={onArtUp}
          onPointerCancel={onArtUp}
        >
          {photo ? (
            <img
              className="banner-photo"
              src={photo}
              alt="Foto do banner"
              draggable={false}
              style={{ objectFit: view.f ? "contain" : "cover", objectPosition: `${view.x}% ${view.y}%`, transformOrigin: `${view.x}% ${view.y}%`, transform: `scale(${view.z})`, filter: `brightness(${view.l ?? 100}%)` }}
            />
          ) : (
            <div className="subject-banner-pan" style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.z})` }}>
              <CoverArt id={page.id} visual={visual} name={page.title} photo={page.cover_url ?? null} />
            </div>
          )}
          {bannerEdit && <p className="subject-banner-hint">Arraste para mover · pince para ampliar · puxe a borda de baixo</p>}
        </div>
        </BannerDecor>
        {bannerEdit && (
          <div className="subject-banner-handle" role="separator" aria-label="Arraste para ajustar a altura do banner" onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}>
            <span />
          </div>
        )}
        {bannerEdit && photo && (
          <div className="banner-tools">
            <label>Zoom<input type="range" min={1} max={4} step={0.01} value={view.z} onChange={(e) => setLive({ ...view, z: Number(e.target.value) })} onPointerUp={commitBanner} onKeyUp={commitBanner} /></label>
            <label>Posição vertical · 100% mostra a parte de baixo<input aria-label="Enquadramento vertical, do topo à parte inferior da foto" type="range" min={0} max={100} step={1} value={view.y} disabled={view.f} onChange={(e) => setLive({ ...view, y: Number(e.target.value) })} onPointerUp={commitBanner} onKeyUp={commitBanner} /></label>
            <label>Brilho<input type="range" min={50} max={150} value={view.l ?? 100} onChange={(e) => setLive({ ...view, l: Number(e.target.value) })} onPointerUp={commitBanner} onKeyUp={commitBanner} /></label>
            <button type="button" onClick={() => setBanner(toProps({ ...view, f: !view.f, z: 1 }))}>{view.f ? "Preencher" : "Foto inteira"}</button>
            <button type="button" onClick={() => coverInput.current?.click()}>Trocar foto</button>
          </div>
        )}
        <div className="subject-banner-actions">
          {bannerEdit ? (
            <button type="button" className="subject-banner-done" aria-label="Concluir ajuste da capa" onClick={() => { commitBanner(); setBannerEdit(false); }}>✓</button>
          ) : (
            <details className="subject-action-menu" ref={menuRef}>
              <summary aria-label="Mais ações">•••</summary>
              <div className="subject-action-popover">
                {notebookView && <button type="button" onClick={() => { menuRef.current?.removeAttribute("open"); setBanner({ showTitle: hideTitle }); }}>{hideTitle ? "Mostrar título abaixo da capa" : "Ocultar título abaixo da capa"}</button>}
                <button type="button" onClick={() => coverInput.current?.click()}>{photo ? "Trocar foto do banner" : "Usar uma foto no banner"}</button>
                {ownPhoto && <button type="button" onClick={() => setBanner({ bannerPhoto: null })}>Banner acompanha a capa</button>}
                {ownPhoto && <button type="button" onClick={() => { const v = { ...visual }; delete v.coverStyle; update({ cover_url: ownPhoto, props: { ...page.props, visual: v } }); }}>Usar esta foto também na capa</button>}
                {!ownPhoto && photo && <button type="button" onClick={() => update({ cover_url: null })}>Remover foto da capa e do banner</button>}
                <button type="button" onClick={() => { menuRef.current?.removeAttribute("open"); setBannerEdit(true); }}>Ajustar e enfeitar banner</button>
                {hasCustomBanner && <button type="button" onClick={() => { setLive(null); setBanner(toProps({ ...reset, h: null })); }}>Restaurar enquadramento</button>}
              </div>
            </details>
          )}
        </div>
        <div className="subject-banner-heading">
          <span className="subject-banner-icon" aria-hidden>{page.icon || "📓"}</span>
          <div>
            <h1 className="display">{page.title || "Sem título"}</h1>
            <p>Seu espaço de estudo · organize aulas, revisões e prioridades</p>
          </div>
        </div>
      </section>
      <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => { onCover(e.target.files?.[0]); e.target.value = ""; }} />

      <div
        className="titlebar"
        style={hideTitle ? { margin: 0 } : undefined}
        onClick={(e) => {
          // Tocar na miniatura do caderno abre a personalização (capa, estilo, adesivos)
          if ((e.target as HTMLElement).closest(".nbc-side.cover-side")) document.querySelector<HTMLButtonElement>(".nb-custom-head button")?.click();
        }}
      >
        {page.icon && (
          <button
            className="icon-btn"
            aria-label="Trocar ícone"
            onClick={() => {
              const v = window.prompt("Digite um emoji para o ícone", page.icon ?? "");
              if (v !== null) update({ icon: v.trim() || null });
            }}
          >
            {page.icon}
          </button>
        )}
        {!hideTitle && (
          <div className="titlebar-text">
            <textarea
              className="title-input display"
              rows={1}
              value={page.title}
              placeholder="Sem título"
              onChange={(e) => update({ title: e.target.value.replace(/\n/g, " ") })}
              onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
              ref={(el) => { if (el) { el.style.height = "auto"; el.style.height = el.scrollHeight + "px"; } }}
              aria-label="Título da página"
            />
            {(status === "saving" || status === "dirty") && <p className="muted small titlebar-status">Salvando…</p>}
          </div>
        )}
      </div>
      <NotebookPersonalization
        value={(page.props?.visual as { coverStyle?: string; theme?: "light" | "midnight"; calendar?: { enabled?: boolean; color?: string; title?: string } } | undefined) ?? {}}
        onChange={(visual) => update({ props: { ...page.props, visual } })}
      />
      <SharePanel
        pageId={page.id}
        pageTitle={page.title}
        token={page.share_token ?? null}
        onToken={(token) => setPage((current) => (current ? { ...current, share_token: token } : current))}
      />
      {error && <p className="notice">{error}</p>}
      {status === "error" && (
        <p className="notice" role="status">
          {typeof navigator !== "undefined" && navigator.onLine === false ? "Sem conexão." : "Não foi possível salvar agora."} Suas alterações estão guardadas neste aparelho e vou tentar de novo sozinha.{" "}
          <button type="button" className="secondary" onClick={() => void saverRef.current?.flush()}>Tentar agora</button>
        </p>
      )}

      {isLesson && (
        <div className="props">
          <label>Data
            <input type="date" value={page.props?.date ?? ""} onChange={(e) => update({ props: { ...page.props, date: e.target.value } })} />
          </label>
          <label>Disciplina
            <input value={page.props?.discipline ?? ""} placeholder="Ex.: Tutoria" onChange={(e) => update({ props: { ...page.props, discipline: e.target.value } })} />
          </label>
          <label>Sala
            <input value={page.props?.room ?? ""} placeholder="Ex.: 314 — Bloco D" onChange={(e) => update({ props: { ...page.props, room: e.target.value } })} />
          </label>
        </div>
      )}

      {(isLesson || page.type === "notebook" || page.type === "page") ? <NotebookWorkspace pageId={page.id} title={page.title} items={children} calendarEnabled={(page.props?.visual as { calendar?: { enabled?: boolean } } | undefined)?.calendar?.enabled ?? true} calendarColor={(page.props?.visual as { calendar?: { color?: string } } | undefined)?.calendar?.color ?? "#8b9b82"} calendarTitle={(page.props?.visual as { calendar?: { title?: string } } | undefined)?.calendar?.title ?? "Calendário"} widgets={(page.props?.visual as { widgets?: string[] } | undefined)?.widgets ?? ["calendar", "checklist"]} accentColor={(page.props?.visual as { widgetColor?: string } | undefined)?.widgetColor ?? "#526d62"} stickers={(page.props?.visual as { stickers?: string[] } | undefined)?.stickers ?? []} stickerPack={(page.props?.visual as { stickerPack?: string } | undefined)?.stickerPack ?? "wellness"} paper={paper} onPaperChange={(next) => update({ props: { ...page.props, visual: { ...visual, paper: next } } })} placed={page.props?.placedStickers} onPlacedChange={(list) => update({ props: { ...page.props, placedStickers: list } })}>{isLesson ? <>{editor}{table}</> : <>{table}{editor}</>}</NotebookWorkspace> : <>{table}{editor}</>}
      <PageAssistant pageId={id} title={page.title} content={toDoc(page.content)} onInsert={insertAssistantText}
        selectedText={mariaSelection}
        onReplaceSelection={(replacement) => { mariaReplaceRef.current?.(replacement); mariaReplaceRef.current = null; }}
        onClearSelection={() => { setMariaSelection(null); mariaReplaceRef.current = null; }}
      />
      <div className="page-footer-actions">
        <button className="secondary" onClick={() => setMovingSelf(true)}>Mover esta página…</button>
        <button className="danger" onClick={remove}>Excluir página</button>
      </div>
      {movingSelf && <PageMovePicker mode="move" moving={{ id: page.id, title: page.title, icon: page.icon, type: page.type, parent_id: page.parent_id }} onClose={() => setMovingSelf(false)} onPick={(destination) => void moveSelf(destination)} />}
    </>
  );
}
