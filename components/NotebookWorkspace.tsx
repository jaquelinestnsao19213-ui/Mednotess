"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, NotebookPen, Sparkles, StickyNote, Target, Plus, X, Sticker, Move, Check } from "lucide-react";
import { MiniCalendar, PlannerChecklist } from "@/components/NotebookCover";
import "./notebook-stickers.css";

type NotebookChild = { id: string; title: string | null; type?: string | null; props?: Record<string, unknown> | null };
const stickerCatalog: Record<string, { id: string; emoji: string; label: string }[]> = {
  wellness: [{id:"avocado",emoji:"🥑",label:"Abacate"},{id:"matcha",emoji:"🍵",label:"Matcha"},{id:"glasses",emoji:"🕶️",label:"Óculos"},{id:"tennis",emoji:"🎾",label:"Tênis"},{id:"headphones",emoji:"🎧",label:"Fones"},{id:"weights",emoji:"🏋️",label:"Treino"},{id:"journal",emoji:"📔",label:"Diário"},{id:"skincare",emoji:"🧴",label:"Skincare"}],
  girly: [{id:"bow",emoji:"🎀",label:"Laço"},{id:"tulip",emoji:"🌷",label:"Tulipa"},{id:"ballet",emoji:"🩰",label:"Ballet"},{id:"heart",emoji:"💗",label:"Coração"},{id:"mirror",emoji:"🪞",label:"Espelho"},{id:"cupcake",emoji:"🧁",label:"Doce"},{id:"letter",emoji:"💌",label:"Carta"},{id:"sparkle",emoji:"✨",label:"Brilho"}],
  classic: [{id:"books",emoji:"📚",label:"Livros"},{id:"coffee",emoji:"☕",label:"Café"},{id:"pen",emoji:"🖋️",label:"Caneta"},{id:"clock",emoji:"🕰️",label:"Relógio"},{id:"key",emoji:"🗝️",label:"Chave"},{id:"paper",emoji:"📰",label:"Jornal"},{id:"feather",emoji:"🪶",label:"Pena"},{id:"bear",emoji:"🧸",label:"Urso"}],
  dreamy: [{id:"cloud",emoji:"☁️",label:"Nuvem"},{id:"moon",emoji:"🌙",label:"Lua"},{id:"star",emoji:"⭐",label:"Estrela"},{id:"butterfly",emoji:"🦋",label:"Borboleta"},{id:"bubbles",emoji:"🫧",label:"Bolhas"},{id:"lavender",emoji:"🪻",label:"Lavanda"},{id:"wings",emoji:"🪽",label:"Asas"},{id:"comet",emoji:"💫",label:"Cometa"}],
  elegant: [{id:"candle",emoji:"🕯️",label:"Vela"},{id:"ring",emoji:"💍",label:"Anel"},{id:"rose",emoji:"🥀",label:"Rosa"},{id:"fan",emoji:"🪭",label:"Leque"},{id:"needle",emoji:"🪡",label:"Bordado"},{id:"heart",emoji:"🖤",label:"Coração"},{id:"wine",emoji:"🍷",label:"Taça"},{id:"sparkle",emoji:"✨",label:"Brilho"}],
  cozy: [{id:"yarn",emoji:"🧶",label:"Tricô"},{id:"socks",emoji:"🧦",label:"Meias"},{id:"leaves",emoji:"🍂",label:"Outono"},{id:"book",emoji:"📖",label:"Livro"},{id:"tea",emoji:"🫖",label:"Chá"},{id:"candle",emoji:"🕯️",label:"Vela"},{id:"cookie",emoji:"🍪",label:"Cookie"},{id:"cat",emoji:"🐈",label:"Gato"}],
};
function validDate(value: unknown): value is string { return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value); }
function todayISO() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`; }

export default function NotebookWorkspace({
  pageId, title, items, calendarEnabled = true, calendarColor = "#8b9b82",
  calendarTitle = "Calendário", widgets = ["calendar","checklist"], accentColor = "#526d62",
  stickers = [], stickerPack = "wellness", children,
}: {
  pageId: string; title: string; items: NotebookChild[]; calendarEnabled?: boolean;
  calendarColor?: string; calendarTitle?: string; widgets?: string[]; accentColor?: string;
  stickers?: string[]; stickerPack?: string; children: ReactNode;
}) {
  const [selectedDate,setSelectedDate] = useState<string|null>(todayISO);
  const [quickNote,setQuickNote] = useState("");
  const [habits,setHabits] = useState<{id:string;label:string;done:boolean}[]>([]);
  const [habitDraft,setHabitDraft] = useState("");
  const [storageReady,setStorageReady] = useState(false);
  const [stickerDrawer,setStickerDrawer] = useState(false);
  const [editStickers,setEditStickers] = useState(false);
  const [placed,setPlaced] = useState<{id:string;x:number;y:number;rotate:number}[]>([]);
  const storageKey = "mednotes:notebook-widgets:" + pageId;
  const stickerStorageKey = "mednotes:placed-stickers:" + pageId;
  const hasWidget = (id:string) => widgets.includes(id);
  const visibleStickers = useMemo(() => {
    const catalog = stickerCatalog[stickerPack] ?? stickerCatalog.wellness;
    return stickers.slice(0,3).map((id) => catalog.find((item) => item.id === id)).filter((item): item is {id:string;emoji:string;label:string} => Boolean(item));
  }, [stickers,stickerPack]);

  useEffect(() => {
    try { const saved = JSON.parse(window.localStorage.getItem(storageKey)||"{}"); setQuickNote(typeof saved.note==="string"?saved.note:""); setHabits(Array.isArray(saved.habits)?saved.habits:[]); }
    catch { setQuickNote(""); setHabits([]); }
    setStorageReady(true);
  },[storageKey]);
  useEffect(() => {
    if(!storageReady)return;
    try { window.localStorage.setItem(storageKey,JSON.stringify({note:quickNote,habits})); } catch { /* armazenamento local indisponível */ }
  },[storageKey,quickNote,habits,storageReady]);
  function addSticker(id:string) { setPlaced((current)=>current.length>=3?current:[...current,{id,x:18+current.length*28,y:12+current.length*18,rotate:current.length%2===0?-5:4}]); }\n  function moveSticker(id:string,event:React.PointerEvent<HTMLButtonElement>) { const canvas=event.currentTarget.parentElement; if(!canvas)return; const rect=canvas.getBoundingClientRect(); const x=Math.max(2,Math.min(94,((event.clientX-rect.left)/rect.width)*100)); const y=Math.max(2,Math.min(94,((event.clientY-rect.top)/rect.height)*100)); setPlaced((current)=>current.map((item)=>item.id===id?{...item,x,y}:item)); }\n  useEffect(()=>{try{window.localStorage.setItem(stickerStorageKey,JSON.stringify(placed));}catch{/* armazenamento local indisponível */}},[stickerStorageKey,placed]);\n  function addHabit(event:FormEvent<HTMLFormElement>) { event.preventDefault(); const label=habitDraft.trim(); if(!label)return; setHabits((current)=>[...current,{id:Date.now()+"-"+label,label,done:false}]); setHabitDraft(""); }
  const events = useMemo(()=>items.flatMap((item)=>{const date=item.props?.date;return validDate(date)?[{...item,date}]:[];}),[items]);
  const selectedEvents = selectedDate?events.filter((item)=>item.date===selectedDate):[];
  const dateLabel = selectedDate?new Date(`${selectedDate}T12:00:00`).toLocaleDateString("pt-BR",{day:"numeric",month:"long"}):"Escolha uma data";

  return <section className="nb-workspace notebook-paper" style={{"--nb-widget-accent":accentColor} as React.CSSProperties}>
    <div className="nb-workspace-topline">
      <span><Sparkles size={13}/> {title || "MEU CADERNO"}</span>
      <button type="button" className="nb-sticker-drawer-toggle" onClick={()=>setStickerDrawer((v)=>!v)} aria-expanded={stickerDrawer}><Sticker size={15}/> Adesivos</button>
    </div>
    {stickerDrawer&&<section className="nb-sticker-drawer" aria-label="Escolher adesivos">
      <div><strong>Adesivos do seu estilo</strong><small>Escolha até três e posicione sobre a página.</small></div>
      <div className="nb-sticker-drawer-grid">{visibleStickers.map((sticker)=><button type="button" key={sticker.id} onClick={()=>addSticker(sticker.id)} disabled={placed.length>=3} title={"Adicionar "+sticker.label}><span>{sticker.emoji}</span><small>{sticker.label}</small></button>)}</div>
      <button type="button" className="nb-sticker-drawer-close" onClick={()=>setStickerDrawer(false)}>Concluir</button>
    </section>}
    <div className="nb-workspace-grid">
      <main className="nb-workspace-main">
        <div className="nb-workspace-section-heading"><div><span>SEU ESPAÇO DE ESTUDO</span><h3>{title||"Meu caderno"}</h3></div><span className="nb-workspace-count">{items.length} {items.length===1?"página":"páginas"}</span></div>
        <div className="nb-sticker-canvas">
          {children}
          {placed.map((item)=>{const sticker=visibleStickers.find((entry)=>entry.id===item.id);if(!sticker)return null;return <button type="button" key={item.id} className={"nb-placed-sticker"+(editStickers?" is-editing":"")} style={{left:item.x+"%",top:item.y+"%",transform:"translate(-50%,-50%) rotate("+item.rotate+"deg)"}} onPointerUp={(event)=>{if(editStickers)moveSticker(item.id,event);}} onPointerDown={(event)=>{if(editStickers)event.currentTarget.setPointerCapture(event.pointerId);}} aria-label={editStickers?"Arraste para reposicionar "+sticker.label:sticker.label} title={sticker.label}>{sticker.emoji}</button>;})}
        </div>
        {placed.length>0&&<div className="nb-sticker-controls"><button type="button" onClick={()=>setEditStickers((v)=>!v)}>{editStickers?<Check size={14}/>:<Move size={14}/>} {editStickers?"Concluir posição":"Editar posições"}</button>{placed.map((item)=><button type="button" key={item.id} onClick={()=>setPlaced((current)=>current.filter((s)=>s.id!==item.id))} aria-label={"Remover adesivo "+item.id}><X size={13}/></button>)}</div>}
      </main>
    </div>
  </section>;
}
