"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, NotebookPen, Sparkles, StickyNote, Target, Plus, X } from "lucide-react";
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
  const storageKey = "mednotes:notebook-widgets:" + pageId;
  const hasWidget = (id:string) => widgets.includes(id);
  const visibleStickers = useMemo(() => {
    const catalog = stickerCatalog[stickerPack] ?? stickerCatalog.wellness;
    return stickers.map((id) => catalog.find((item) => item.id === id)).filter((item): item is {id:string;emoji:string;label:string} => Boolean(item));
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
  function addHabit(event:FormEvent<HTMLFormElement>) { event.preventDefault(); const label=habitDraft.trim(); if(!label)return; setHabits((current)=>[...current,{id:Date.now()+"-"+label,label,done:false}]); setHabitDraft(""); }
  const events = useMemo(()=>items.flatMap((item)=>{const date=item.props?.date;return validDate(date)?[{...item,date}]:[];}),[items]);
  const selectedEvents = selectedDate?events.filter((item)=>item.date===selectedDate):[];
  const dateLabel = selectedDate?new Date(`${selectedDate}T12:00:00`).toLocaleDateString("pt-BR",{day:"numeric",month:"long"}):"Escolha uma data";

  return <section className="nb-workspace" style={{"--nb-widget-accent":accentColor} as React.CSSProperties}>
    <header className="nb-workspace-banner">
      <div className="nb-workspace-banner-art" aria-hidden="true"><span className="nb-art-orbit nb-art-orbit-one"/><span className="nb-art-orbit nb-art-orbit-two"/><span className="nb-art-sun"/><span className="nb-art-leaf">✳</span></div>
      <div className="nb-workspace-banner-copy">
        <span className="nb-workspace-kicker"><Sparkles size={13}/> SEU ESPAÇO DE ESTUDO</span>
        <h2>Um lugar para aprender com calma.</h2>
        <p>Organize suas aulas, acompanhe suas prioridades e mantenha suas anotações por perto.</p>
      </div>
      <div className="nb-workspace-banner-stamp"><NotebookPen size={18}/><span>MEDNOTES</span></div>
    </header>

    {visibleStickers.length>0 && <section className="nb-sticker-shelf" aria-label="Adesivos escolhidos">
      <div className="nb-sticker-shelf-heading"><span>SEUS DETALHES</span><small>Adesivos do seu estilo</small></div>
      <div className="nb-sticker-shelf-items">{visibleStickers.map((sticker)=><span className="nb-decor-sticker" key={sticker.id} title={sticker.label} aria-label={sticker.label}>{sticker.emoji}</span>)}</div>
    </section>}

    <div className="nb-workspace-grid">
      <main className="nb-workspace-main">
        <div className="nb-workspace-section-heading"><div><span>ÁREA DE ESTUDO</span><h3>{title||"Meu caderno"}</h3></div><span className="nb-workspace-count">{items.length} {items.length===1?"página":"páginas"}</span></div>
        {children}
      </main>
      <aside className="nb-workspace-sidebar">
        {calendarEnabled&&hasWidget("calendar")&&<section className="nb-workspace-widget nb-workspace-calendar">
          <div className="nb-workspace-widget-heading"><span>PLANEJAMENTO</span><h3>Minha agenda</h3></div>
          <MiniCalendar title={calendarTitle} color={calendarColor} marks={events.map((item)=>item.date)} selectedDate={selectedDate} onSelect={setSelectedDate}/>
          <div className="nb-workspace-events"><div className="nb-workspace-events-title"><strong>{dateLabel}</strong><span>{selectedEvents.length}</span></div>
            {selectedEvents.length?<ul>{selectedEvents.map((item)=><li key={item.id}><Link href={`/p/${item.id}`}><span className="nb-event-dot"/>{item.title||"Sem título"}</Link></li>)}</ul>:<p>{selectedDate?"Nenhuma aula ou atividade cadastrada para este dia.":"Selecione um dia para ver suas atividades."}</p>}
          </div>
        </section>}
        {hasWidget("checklist")&&<PlannerChecklist subjectId={pageId}/>}
        {hasWidget("habits")&&<section className="nb-workspace-widget nb-workspace-habits">
          <div className="nb-workspace-widget-heading"><span>ROTINA</span><h3><Target size={17}/> Meus hábitos</h3></div>
          <form className="nb-widget-add" onSubmit={addHabit}><input value={habitDraft} onChange={(event)=>setHabitDraft(event.target.value)} placeholder="Adicionar um hábito..." aria-label="Novo hábito"/><button type="submit" disabled={!habitDraft.trim()} aria-label="Adicionar hábito"><Plus size={16}/></button></form>
          {habits.length?<ul>{habits.map((habit)=><li key={habit.id}><label><input type="checkbox" checked={habit.done} onChange={(event)=>setHabits((current)=>current.map((item)=>item.id===habit.id?{...item,done:event.target.checked}:item))}/><span className={habit.done?"done":""}>{habit.label}</span></label><button type="button" aria-label={"Remover hábito "+habit.label} onClick={()=>setHabits((current)=>current.filter((item)=>item.id!==habit.id))}><X size={14}/></button></li>)}</ul>:<p className="nb-widget-empty">Adicione pequenos hábitos para acompanhar sua rotina.</p>}
        </section>}
        {hasWidget("notes")&&<section className="nb-workspace-widget nb-workspace-quicknote"><div className="nb-workspace-widget-heading"><span>LEMBRETES</span><h3><StickyNote size={17}/> Notas rápidas</h3></div><textarea value={quickNote} onChange={(event)=>setQuickNote(event.target.value)} placeholder="Anote uma ideia, lembrete ou algo para revisar..." aria-label="Notas rápidas do caderno"/><small>Salvo automaticamente neste dispositivo.</small></section>}
        {hasWidget("quote")&&<div className="nb-workspace-quote"><Sparkles size={16}/><p>Um passo de cada vez também é progresso.</p><span>LEMBRETE DO DIA</span></div>}
        <div className="nb-workspace-note"><CalendarDays size={16}/><p>Seu espaço, seu ritmo. Os widgets podem ser personalizados a qualquer momento.</p></div>
      </aside>
    </div>
  </section>;
}
