"use client";

import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronsDown, ChevronsUp, Copy, Eye, EyeOff, Image as ImageIcon, Layers, Move, Palette, Redo2, RotateCw, Star, Trash2, Undo2, X } from "lucide-react";
import { ARTS, CHARMS, ELEMENTS, type Decor } from "./BannerDecor";
import { CoverArt } from "./NotebookCover";
import { ART } from "./notebook-covers";
import { CUTE } from "./cute-covers";
import { PREMIUM } from "./premium-covers";
import "./banner-editor.css";

export type EditorTab = "capas" | "elementos" | "cores" | "fotos";

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
// Todas as capas que já existem no Mednotess, sem criar nem apagar nenhuma.
const COVERS = [...ART, ...CUTE, ...PREMIUM].map((c) => ({ id: c.id, label: c.label, v: c.v }));
const SWATCHES = ["#7c2d3e", "#a8466a", "#d98ba0", "#ffffff", "#1c1917", "#d4af37", "#2f5a4f", "#365070"];
const TABS: { id: EditorTab; label: string; icon: typeof Layers }[] = [
  { id: "capas", label: "Capas", icon: Layers },
  { id: "elementos", label: "Elementos", icon: Star },
  { id: "cores", label: "Cores", icon: Palette },
  { id: "fotos", label: "Fotos", icon: ImageIcon },
];

type Props = {
  pageId: string;
  title: string;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  list: Decor[];
  velvet: boolean;
  sel: string | null;
  onSel: (id: string | null) => void;
  onList: (next: Decor[], key?: string) => void;
  cover: { style: string; variant: number };
  onCover: (style: string | null, variant?: number) => void;
  // Desenho da capa: cores originais, cores trocadas e elementos que o compõem
  coverColors: string[];
  recolor: Record<string, string>;
  onRecolor: (original: string, next: string) => void;
  onRecolorReset: () => void;
  parts: { label: string }[];
  hiddenParts: number[];
  onTogglePart: (index: number) => void;
  onPartsReset: () => void;
  photo: string;
  hasPhoto: boolean;
  photoHidden: boolean;
  view: { z: number; y: number; l: number; f: boolean };
  onView: (next: { z?: number; y?: number; l?: number }) => void;
  onViewCommit: () => void;
  onToggleFit: () => void;
  onPickPhoto: () => void;
  onUseSavedPhoto: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onClose: () => void;
};

const artBox = (k: string) => (ELEMENTS[k] ? "0 0 40 40" : "0 0 32 40");

export default function BannerEditor(p: Props) {
  const [allCovers, setAllCovers] = useState(false);
  const item = p.sel ? p.list.find((i) => i.id === p.sel) : undefined;
  const lockedLetter = !!item && p.velvet && item.k === "initial";
  const isText = !!item && !ARTS[item.k];
  const maxS = item?.k === "initial" ? 5 : 3;
  const hasTitle = p.list.some((i) => i.k === "title");
  const hasInitial = p.list.some((i) => i.k === "initial");

  const patch = (changes: Partial<Decor>, key?: string) => {
    if (!item) return;
    p.onList(p.list.map((i) => (i.id === item.id ? { ...i, ...changes } : i)), key);
  };
  const nudge = (dx: number, dy: number) => item && patch({ x: clamp(item.x + dx, 0, 100), y: clamp(item.y + dy, 0, 100) });
  const toFront = () => item && p.onList([...p.list.filter((i) => i.id !== item.id), item]);
  const toBack = () => item && p.onList([item, ...p.list.filter((i) => i.id !== item.id)]);
  const rotate = () => item && patch({ r: ((item.r ?? 0) + 15) % 360 });
  const center = () => item && patch(CHARMS[item.k] ? { x: 50 } : { x: 50, y: 50 });
  const duplicate = () => {
    if (!item) return;
    const copy: Decor = { ...item, id: `${item.k}-${Date.now()}`, x: clamp(item.x + 4, 0, 100), y: clamp(item.y + 6, 0, 100) };
    p.onList([...p.list, copy]);
    p.onSel(copy.id);
  };
  const remove = () => {
    if (!item || lockedLetter) return;
    p.onList(p.list.filter((i) => i.id !== item.id));
    p.onSel(null);
  };
  const add = (k: string) => {
    const id = `${k}-${Date.now()}`;
    const x = k === "title" ? 50 : k === "initial" ? 90 : 20 + ((p.list.length * 17) % 60);
    const y = k === "title" ? 50 : k === "initial" ? 80 : CHARMS[k] ? 0 : 45;
    p.onList([...p.list, { id, k, x, y, s: 1 }]);
    p.onSel(id);
  };
  const labelOf = (i: Decor) => (i.k === "title" ? "Título" : i.k === "initial" ? `Letra ${i.t || ""}`.trim() : ARTS[i.k]?.label ?? i.k);
  const textOf = (i: Decor) => i.t ?? (i.k === "title" ? p.title : p.title.trim().charAt(0).toUpperCase());

  const shownCovers = allCovers ? COVERS : COVERS.slice(0, 14);
  const currentCover = COVERS.find((c) => c.id === p.cover.style);
  const recolored = Object.keys(p.recolor).length > 0;

  return (
    <div className="be-panel" role="region" aria-label="Editar banner da disciplina">
      <div className="be-top">
        <h2>Editar banner da disciplina</h2>
        <button type="button" className="be-x" aria-label="Fechar sem salvar" onClick={p.onClose}><X size={18} /></button>
      </div>

      <div className="be-card-main">
        <div className="be-head">
          <h3>Personalizar</h3>
          <button type="button" className="be-save" onClick={p.onSave}><Check size={15} /> Salvar</button>
        </div>

        <div className="be-tabs" role="tablist">
          {TABS.map((t) => (
            <button type="button" key={t.id} role="tab" aria-selected={p.tab === t.id} onClick={() => p.onTab(t.id)}><t.icon size={20} />{t.label}</button>
          ))}
        </div>

        <div className="be-body">
          {p.tab === "capas" && (
            <>
              <div className="be-grid be-covers">
                <button type="button" aria-pressed={!p.cover.style} onClick={() => p.onCover(null)}><span className="be-thumb be-follow">=</span><small>Do caderno</small></button>
                {shownCovers.map((c) => (
                  <button type="button" key={c.id} aria-pressed={p.cover.style === c.id} onClick={() => p.onCover(c.id, p.cover.style === c.id ? p.cover.variant : 0)}>
                    <span className="be-thumb"><CoverArt id={p.pageId} visual={{ coverStyle: c.id, coverVariant: 0 }} name={p.title || "Disciplina"} /></span>
                    <small>{c.label}</small>
                  </button>
                ))}
              </div>
              {COVERS.length > 14 && <button type="button" className="be-link" onClick={() => setAllCovers((v) => !v)}>{allCovers ? "Ver menos" : "Ver todas →"}</button>}
              {currentCover && (
                <div className="be-dots">
                  <span>Variação da capa</span>
                  {currentCover.v.slice(0, 3).map((v, i) => (
                    <button type="button" key={i} aria-label={`Variação ${i + 1}`} aria-pressed={p.cover.variant === i} style={{ background: v[0] }} onClick={() => p.onCover(currentCover.id, i)} />
                  ))}
                </div>
              )}
            </>
          )}

          {p.tab === "elementos" && (
            <>
              {p.parts.length > 0 && !p.photo && (
                <>
                  <p className="be-sub">Desenho da capa <span>toque para mostrar ou esconder</span></p>
                  <div className="be-parts">
                    {p.parts.map((pt, i) => {
                      const off = p.hiddenParts.includes(i);
                      return <button type="button" key={i} aria-pressed={!off} onClick={() => p.onTogglePart(i)}>{off ? <EyeOff size={15} /> : <Eye size={15} />}{pt.label}</button>;
                    })}
                  </div>
                  {p.hiddenParts.length > 0 && <button type="button" className="be-link" onClick={p.onPartsReset}>Mostrar todos</button>}
                </>
              )}
              <p className="be-sub">Adicionar ao banner</p>
              <div className="be-grid">
                <button type="button" disabled={hasTitle} onClick={() => add("title")}><span className="be-ico be-aa">Aa</span><small>Título</small></button>
                {!p.velvet && <button type="button" disabled={hasInitial} onClick={() => add("initial")}><span className="be-ico be-d">D</span><small>Letra</small></button>}
                {Object.entries(ARTS).map(([k, a]) => (
                  <button type="button" key={k} onClick={() => add(k)}><span className="be-ico"><svg viewBox={artBox(k)}>{a.art}</svg></span><small>{a.label}</small></button>
                ))}
              </div>
            </>
          )}

          {p.tab === "cores" && (
            <>
              <p className="be-sub">Cores do banner {recolored && <button type="button" className="be-link be-inline" onClick={p.onRecolorReset}>Restaurar</button>}</p>
              {p.coverColors.length > 0 && !p.photo ? (
                <div className="be-dots" style={{ marginTop: 0 }}>
                  {p.coverColors.map((o) => {
                    const cur = p.recolor[o] ?? o;
                    return (
                      <label key={o} className="be-sw" style={{ background: cur }} aria-label={`Trocar a cor ${o}`}>
                        <input type="color" value={cur} onChange={(e) => p.onRecolor(o, e.target.value)} />
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="be-hint" style={{ margin: 0 }}>{p.photo ? "O banner está com foto: ajuste o brilho na aba Fotos." : "Esta capa é lisa e não tem desenho para recolorir. Escolha outra na aba Capas."}</p>
              )}

              <p className="be-sub">Elemento selecionado</p>
              {item && !CHARMS[item.k] && !lockedLetter ? (
                <div className="be-dots" style={{ marginTop: 0 }}>
                  <span>Cor de {labelOf(item)}</span>
                  {SWATCHES.map((c) => <button type="button" key={c} aria-label={`Cor ${c}`} aria-pressed={item.c === c} style={{ background: c }} onClick={() => patch({ c })} />)}
                  <label className="be-plus" aria-label="Outra cor">+<input type="color" value={item.c ?? "#7c2d3e"} onChange={(e) => patch({ c: e.target.value }, `cor:${item.id}`)} /></label>
                  <button type="button" className="be-link" onClick={() => patch({ c: undefined })}>Cor original</button>
                </div>
              ) : (
                <p className="be-hint" style={{ margin: 0 }}>{lockedLetter ? "A letra da capa Veludo mantém o dourado da capa." : item ? "Pingentes têm cor própria. Escolha um texto ou um elemento de linha para trocar a cor." : "Toque num texto ou elemento do banner para escolher a cor."}</p>
              )}
            </>
          )}

          {p.tab === "fotos" && (
            <div className="be-photos">
              <div className="be-row">
                <button type="button" onClick={p.onPickPhoto}><ImageIcon size={16} /> {p.hasPhoto ? "Trocar foto" : "Enviar foto"}</button>
                {p.photoHidden && p.hasPhoto && <button type="button" onClick={p.onUseSavedPhoto}>Usar a foto salva</button>}
                {p.photo && <button type="button" onClick={() => p.onCover(p.cover.style || null, p.cover.variant)}>Usar capa no lugar da foto</button>}
              </div>
              {p.photo ? (
                <>
                  <label>Zoom<input type="range" min={1} max={4} step={0.01} value={p.view.z} onChange={(e) => p.onView({ z: Number(e.target.value) })} onPointerUp={p.onViewCommit} onKeyUp={p.onViewCommit} /></label>
                  <label>Posição vertical · 100% mostra a parte de baixo<input aria-label="Enquadramento vertical, do topo à parte inferior da foto" type="range" min={0} max={100} step={1} value={p.view.y} disabled={p.view.f} onChange={(e) => p.onView({ y: Number(e.target.value) })} onPointerUp={p.onViewCommit} onKeyUp={p.onViewCommit} /></label>
                  <label>Brilho<input type="range" min={50} max={150} value={p.view.l} onChange={(e) => p.onView({ l: Number(e.target.value) })} onPointerUp={p.onViewCommit} onKeyUp={p.onViewCommit} /></label>
                  <div className="be-row"><button type="button" onClick={p.onToggleFit}>{p.view.f ? "Preencher" : "Foto inteira"}</button></div>
                </>
              ) : (
                <p className="be-hint" style={{ margin: 0 }}>{p.hasPhoto ? "A foto está guardada: toque em “Usar a foto salva” para voltar com ela." : "Envie uma foto para ajustar zoom, posição e brilho. Arrastar e pinçar no banner também funcionam."}</p>
              )}
            </div>
          )}
        </div>

        {p.list.length > 0 && (
          <div className="be-chips" aria-label="Elementos do banner">
            <span>No banner</span>
            {p.list.map((i) => <button type="button" key={i.id} aria-pressed={p.sel === i.id} onClick={() => p.onSel(p.sel === i.id ? null : i.id)}>{labelOf(i)}</button>)}
          </div>
        )}

        {item ? (
          <div className="be-controls">
            {isText && (
              <div className="be-card" style={{ gridColumn: "1 / -1" }}>
                <strong>Texto</strong>
                <input className="be-text" aria-label="Texto" value={textOf(item)} maxLength={item.k === "title" ? 48 : 2} onChange={(e) => patch({ t: e.target.value }, `texto:${item.id}`)} />
              </div>
            )}
            <div className="be-card">
              <strong>Tamanho</strong>
              <div className="be-size">
                <input type="range" aria-label="Tamanho" min={40} max={maxS * 100} step={5} value={Math.round(item.s * 100)} onChange={(e) => patch({ s: Number(e.target.value) / 100 }, `tamanho:${item.id}`)} />
                <b>{Math.round(item.s * 100)}%</b>
              </div>
            </div>
            <div className="be-card">
              <strong>Posição</strong>
              <div className="be-keys">
                <button type="button" aria-label="Mover para a esquerda" onClick={() => nudge(-2, 0)}><ArrowLeft size={17} /></button>
                <button type="button" aria-label="Mover para cima" onClick={() => nudge(0, -3)}><ArrowUp size={17} /></button>
                <button type="button" aria-label="Mover para baixo" onClick={() => nudge(0, 3)}><ArrowDown size={17} /></button>
                <button type="button" aria-label="Mover para a direita" onClick={() => nudge(2, 0)}><ArrowRight size={17} /></button>
              </div>
            </div>
            <div className="be-card">
              <strong>Camadas</strong>
              <div className="be-keys">
                <button type="button" aria-label="Trazer para frente" title="Trazer para frente" onClick={toFront}><ChevronsUp size={17} /></button>
                <button type="button" aria-label="Enviar para trás" title="Enviar para trás" onClick={toBack}><ChevronsDown size={17} /></button>
                <button type="button" aria-label="Girar 15 graus" title="Girar" onClick={rotate}><RotateCw size={17} /></button>
              </div>
            </div>
          </div>
        ) : (
          <p className="be-hint">Toque em um elemento do banner para ajustar tamanho, posição e camadas. Arraste direto no banner também funciona.</p>
        )}

        <div className="be-bar">
          <button type="button" disabled={!p.canUndo} onClick={p.onUndo}><Undo2 size={20} />Desfazer</button>
          <button type="button" disabled={!p.canRedo} onClick={p.onRedo}><Redo2 size={20} />Refazer</button>
          <button type="button" disabled={!item} onClick={center}><Move size={20} />Centralizar</button>
          <button type="button" disabled={!item} onClick={duplicate}><Copy size={20} />Duplicar</button>
          <button type="button" disabled={!item || lockedLetter} onClick={remove}><Trash2 size={20} />Excluir</button>
        </div>
      </div>
    </div>
  );
}
