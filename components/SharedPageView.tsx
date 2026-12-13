"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import TextStyle from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import { Callout, FileCard, FontSize, ResizableImage, Toggle, WebEmbed } from "./editor/extensions";
import { FontFamily, StyledTableCell, StyledTableHeader } from "./editor/format-extensions";
import { AudioNote, VideoNote } from "./editor/media-extensions";
import { InkBlock } from "./editor/ink-extension";
import InkOverlay, { readInkLayer, type InkLayer } from "./editor/InkOverlay";
import VisitorPageNotes, { readNotes } from "./VisitorPageNotes";
import VisitorDock from "./VisitorDock";
import type { Note, NoteClip } from "./pdf/types";
import { toDoc } from "@/lib/doc";
import { SharedViewContext, clearVisitorPage, loadVisitorPage, saveVisitorPage, setVisitorMode } from "@/lib/shared-view";
import { buildAnchors, measureBlocks, warpItems, type BlockMap } from "@/lib/ink-anchors";
import { copyNotes, noteHtml, sortNotes } from "@/lib/visitor-export";

export type SharedPage = {
  id: string;
  type: string;
  title: string;
  icon: string | null;
  cover_url: string | null;
  props: { date?: string; discipline?: string; room?: string; visual?: { bannerPhoto?: string | null; bannerPX?: number; bannerPY?: number } } | null;
  content: unknown;
};

// Tamanho de referência da escrita à mão: a largura da folha (em pixels) e o espaço entre parágrafos da tela
// em que a dona do caderno escreveu. A escrita à mão é posicionada em cima do texto, então o texto precisa
// quebrar as linhas do mesmo jeito para cada traço ficar no lugar certo.
// "tops" e "h": topo de cada bloco do texto (e altura total) na tela da dona, para corrigir diferenças de altura
// (imagens, vídeos, tabelas) no link do visitante. "sigs": assinatura de cada bloco, para casar os blocos pelo conteúdo.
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

// Página publicada: mesmo visual da página original, mas somente leitura (sem barra de edição).
// O visitante pode escrever à mão e comentar por cima da página; o que ele faz fica só neste aparelho (nunca altera o original).
// Ele pode copiar os comentários e baixar a página em PDF com a escrita e os comentários.
export default function SharedPageView({ page, token }: { page: SharedPage; token?: string }) {
  const doc = useMemo(() => toDoc(page.content), [page.content]);
  const layer = useMemo(() => readInkLayer(doc.inkLayer), [doc]);
  const inkRef = useMemo(() => readInkRef((doc as { inkRef?: unknown }).inkRef), [doc]);
  // Só ajusta a folha quando há escrita à mão e se sabe em que largura ela foi feita.
  const fitW = layer.items.length > 0 && inkRef ? inkRef.w : 0;
  const fitPg = inkRef?.pg ?? "normal";

  const view = useMemo(() => (token ? { token } : null), [token]);

  // Visitante não tem conta: imagens colocadas em comentários ficam embutidas no comentário.
  useEffect(() => {
    setVisitorMode(true);
    return () => setVisitorMode(false);
  }, []);

  // ---------- Anotações do visitante (escrita à mão e comentários), guardadas só neste aparelho ----------
  const storeToken = token ?? "local";
  const [vLayer, setVLayer] = useState<InkLayer>({ items: [], smooth: 0.35 });
  const [vNotes, setVNotes] = useState<Note[]>([]);
  const [restored, setRestored] = useState(false);
  const [annotating, setAnnotating] = useState(false);
  const [placing, setPlacing] = useState<null | "blank" | "paste">(null);
  const [clip, setClip] = useState<NoteClip | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const latestRef = useRef({ layer: vLayer, notes: vNotes, restored: false });
  latestRef.current = { layer: vLayer, notes: vNotes, restored };

  const say = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    const saved = loadVisitorPage(storeToken, page.id);
    if (saved) {
      setVLayer(readInkLayer(saved.layer));
      setVNotes(readNotes(saved.notes));
    }
    setRestored(true);
  }, [storeToken, page.id]);

  const saveLayer = useCallback((next: InkLayer) => {
    latestRef.current = { ...latestRef.current, layer: next };
    setVLayer(next);
  }, []);

  const saveNotes = useCallback((next: Note[]) => {
    latestRef.current = { ...latestRef.current, notes: next };
    setVNotes(next);
  }, []);

  // Guarda no aparelho pouco depois de cada mudança, e na hora ao sair da página.
  useEffect(() => {
    if (!restored) return;
    const t = window.setTimeout(() => {
      if (vLayer.items.length || vNotes.length) saveVisitorPage(storeToken, page.id, { layer: vLayer, notes: vNotes });
      else clearVisitorPage(storeToken, page.id);
    }, 350);
    return () => window.clearTimeout(t);
  }, [vLayer, vNotes, restored, storeToken, page.id]);

  useEffect(() => {
    const flush = () => {
      const l = latestRef.current;
      if (!l.restored) return;
      if (l.layer.items.length || l.notes.length) saveVisitorPage(storeToken, page.id, { layer: l.layer, notes: l.notes });
      else clearVisitorPage(storeToken, page.id);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
      // a camada de escrita envia o último traço ao ser fechada: guarda de novo logo depois
      window.setTimeout(flush, 0);
    };
  }, [storeToken, page.id]);

  // Copiar todos os comentários (numerados, com formatação e imagens).
  const copyAll = useCallback(async () => {
    const ok = await copyNotes(vNotes, page.title);
    say(ok ? "Comentários copiados." : "Não consegui copiar. Tente de novo.");
  }, [vNotes, page.title, say]);

  // Baixar em PDF: abre a impressão do aparelho com só esta página (texto, escrita da dona, a sua escrita, emblemas numerados
  // e a lista dos seus comentários). Lá é só escolher "Salvar como PDF".
  const savePdf = useCallback(() => {
    say("Na tela de impressão, escolha “Salvar como PDF”.");
    const before = document.title;
    const restore = () => {
      document.title = before;
      window.removeEventListener("afterprint", restore);
    };
    window.addEventListener("afterprint", restore);
    document.title = page.title || "Página compartilhada";
    window.setTimeout(() => {
      try {
        window.print();
      } catch {
        restore();
        say("Não consegui abrir a impressão neste aparelho.");
      }
    }, 500);
  }, [page.title, say]);

  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: [
      StarterKit,
      Underline,
      TextStyle,
      Color,
      FontSize,
      FontFamily,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      ResizableImage,
      Table.configure({ resizable: false }),
      TableRow,
      StyledTableHeader,
      StyledTableCell,
      TaskList,
      TaskItem.configure({ nested: true }),
      Callout,
      Toggle,
      FileCard,
      WebEmbed,
      AudioNote,
      VideoNote,
      InkBlock,
    ],
    content: doc,
    editorProps: { attributes: { "aria-label": "Página compartilhada (somente leitura)" } },
  });

  // Folha com escrita à mão: usa o espaço entre parágrafos da dona e deixa a largura livre (o ajuste é feito abaixo).
  useEffect(() => {
    if (!fitW) return;
    const root = document.documentElement;
    const before = { pg: root.dataset.pg, pw: root.dataset.pw };
    root.dataset.pg = fitPg;
    root.dataset.pw = "full";
    return () => {
      if (before.pg === undefined) delete root.dataset.pg;
      else root.dataset.pg = before.pg;
      if (before.pw === undefined) delete root.dataset.pw;
      else root.dataset.pw = before.pw;
    };
  }, [fitW, fitPg]);

  // A folha é montada na largura em que a escrita foi feita e depois reduzida (sem refazer as linhas) para caber na tela.
  // Assim texto, imagens e escrita à mão ficam sempre juntos, em qualquer aparelho.
  const slotRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  const [innerH, setInnerH] = useState(0);
  // Topo de cada bloco do texto nesta tela (imagens, vídeos e fontes podem ocupar alturas diferentes das da tela da dona).
  const [vis, setVis] = useState<BlockMap | null>(null);
  const ready = !!editor;

  useEffect(() => {
    if (!fitW || !ready) return;
    const slot = slotRef.current;
    const inner = innerRef.current;
    if (!slot || !inner) return;
    const update = () => {
      setAvail(slot.clientWidth);
      setInnerH(inner.offsetHeight);
      const m = measureBlocks(inner.querySelector<HTMLElement>(".tiptap"), inner, false);
      setVis((prev) =>
        prev && m && prev.h === m.h && prev.tops.join() === m.tops.join() && prev.sigs.join() === m.sigs.join() ? prev : m
      );
    };
    update();
    // Imagens, vídeos e fontes terminam de carregar depois: mede de novo para a escrita acompanhar.
    const late = [300, 1200, 3000].map((ms) => window.setTimeout(update, ms));
    inner.addEventListener("load", update, true);
    const fonts = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    fonts?.ready?.then(update).catch(() => undefined);
    if (typeof ResizeObserver === "undefined") {
      return () => {
        late.forEach((t) => window.clearTimeout(t));
        inner.removeEventListener("load", update, true);
      };
    }
    const ro = new ResizeObserver(update);
    ro.observe(slot);
    ro.observe(inner);
    return () => {
      ro.disconnect();
      late.forEach((t) => window.clearTimeout(t));
      inner.removeEventListener("load", update, true);
    };
  }, [fitW, ready]);

  const scale = fitW && avail ? Math.min(1, avail / fitW) : 1;

  // Escrita à mão ajustada: cada traço acompanha o bloco do texto ao lado do qual a dona o escreveu,
  // mesmo que imagens, vídeos ou tabelas acima tenham altura diferente aqui.
  const anchors = useMemo(() => {
    if (!fitW || !inkRef?.tops || !inkRef.h || !vis) return null;
    return buildAnchors(inkRef.tops, inkRef.h, vis.tops, vis.h, inkRef.sigs, vis.sigs);
  }, [fitW, inkRef, vis]);
  const shownLayer = useMemo(
    () => (anchors && fitW ? { ...layer, items: warpItems(layer.items, fitW, anchors) } : layer),
    [anchors, fitW, layer]
  );

  const props = page.props ?? {};
  const isLesson = page.type === "lesson";

  // Camada de escrita do visitante (por cima da escrita da dona). Fica ativa só quando ele toca em "Escrever".
  const visitorInk = (
    <InkOverlay layer={vLayer} onChange={saveLayer} active={annotating} onClose={() => setAnnotating(false)} />
  );

  return (
    <SharedViewContext.Provider value={view}>
      <div className="vprint-root">
        <p className="muted small" style={{ margin: "0 0 8px" }}>
          Página compartilhada · somente leitura. O que você escrever ou comentar fica só neste aparelho.
        </p>
        {fitW > 0 && scale < 0.98 && (
          <p className="muted small" style={{ margin: "0 0 8px" }}>
            A página foi ajustada à tela para a escrita à mão ficar no lugar. Use o zoom (pinça) para ler de perto.
          </p>
        )}

        {(page.props?.visual?.bannerPhoto || page.cover_url) && <div className="cover" style={{ backgroundImage: `url(${page.props?.visual?.bannerPhoto || page.cover_url})`, ...(page.props?.visual?.bannerPhoto ? { backgroundPosition: `${page.props.visual.bannerPX ?? 50}% ${page.props.visual.bannerPY ?? 50}%` } : {}) }} />}

        <div className="titlebar">
          {page.icon && <span className="icon-btn" aria-hidden="true">{page.icon}</span>}
          <h1 className="display" style={{ margin: 0 }}>{page.title || "Sem título"}</h1>
        </div>

        {isLesson && (props.date || props.discipline || props.room) && (
          <p className="muted">
            {[props.date ? new Date(`${props.date}T12:00:00`).toLocaleDateString("pt-BR") : "", props.discipline, props.room].filter(Boolean).join(" · ")}
          </p>
        )}

        {editor && fitW > 0 && (
          <div className="editor">
            <div style={{ position: "relative" }}>
              <div
                ref={slotRef}
                style={{
                  position: "relative",
                  width: "100%",
                  height: innerH ? Math.ceil(innerH * scale) : undefined,
                  overflow: "hidden",
                  visibility: avail ? "visible" : "hidden",
                }}
              >
                <div
                  ref={innerRef}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: Math.max(0, (avail - fitW * scale) / 2),
                    width: fitW,
                    transformOrigin: "0 0",
                    transform: scale < 1 ? `scale(${scale})` : undefined,
                  }}
                >
                  <EditorContent editor={editor} />
                  <InkOverlay layer={shownLayer} onChange={() => {}} active={false} onClose={() => {}} />
                </div>
              </div>
              {/* Escrita do visitante: fica FORA da parte reduzida (transform). Dentro dela, a barra de ferramentas
                  (posição fixa) sairia da tela no celular. Esta caixa cobre exatamente a folha já reduzida. */}
              <div
                className="vink-box"
                style={{
                  position: "absolute",
                  left: Math.max(0, (avail - fitW * scale) / 2),
                  top: 0,
                  width: fitW * scale,
                  height: innerH ? Math.ceil(innerH * scale) : 0,
                  pointerEvents: "none",
                  zIndex: 6,
                }}
              >
                <style>{`.vink-box .ink-bar,.vink-box .ink-mini,.vink-box [role="status"]{pointer-events:auto}`}</style>
                {visitorInk}
              </div>
              {/* Comentários também ficam fora da parte reduzida, para o cartão manter o tamanho legível */}
              <VisitorPageNotes
                notes={vNotes}
                onChange={saveNotes}
                placing={placing}
                clip={clip}
                onCopy={setClip}
                onPlaced={() => setPlacing(null)}
                sheet={{ left: Math.max(0, (avail - fitW * scale) / 2), width: fitW * scale }}
              />
            </div>
          </div>
        )}

        {editor && fitW === 0 && (
          <div className="editor">
            <div style={{ position: "relative" }}>
              <EditorContent editor={editor} />
              <InkOverlay layer={layer} onChange={() => {}} active={false} onClose={() => {}} />
              {visitorInk}
              <VisitorPageNotes
                notes={vNotes}
                onChange={saveNotes}
                placing={placing}
                clip={clip}
                onCopy={setClip}
                onPlaced={() => setPlacing(null)}
              />
            </div>
          </div>
        )}

        {/* Lista dos comentários: só aparece no PDF (os números são os dos emblemas na página) */}
        {vNotes.length > 0 && (
          <section className="vprint-comments" aria-hidden="true">
            <h2>Meus comentários</h2>
            <ol>
              {sortNotes(vNotes).map((n) => (
                <li key={n.id} dangerouslySetInnerHTML={{ __html: noteHtml(n) }} />
              ))}
            </ol>
          </section>
        )}

        {/* espaço para a barra flutuante não cobrir o fim da página */}
        <div style={{ height: 110 }} aria-hidden="true" />
      </div>

      {editor && !annotating && (
        <VisitorDock
          placing={placing}
          hasClip={!!clip}
          commentCount={vNotes.length}
          toast={toast}
          onInk={() => {
            setPlacing(null);
            setAnnotating(true);
          }}
          onComment={() => setPlacing("blank")}
          onPaste={() => setPlacing("paste")}
          onCancel={() => setPlacing(null)}
          onCopyAll={() => void copyAll()}
          onPdf={savePdf}
        />
      )}
    </SharedViewContext.Provider>
  );
}
