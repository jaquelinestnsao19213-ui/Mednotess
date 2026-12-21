"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import { CalendarDays, Check, ChevronLeft, Droplet, Eye, Gem, Plus, SunMoon, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { PREMIUM, type Premium } from "./premium-covers";
import { CoverArt, MiniCalendar, defaultStyle, hasMonogram } from "./NotebookCover";
import { useLetterResize } from "./useLetterResize";
import "./notebook-stickers.css";
import "./notebook-header.css";
import "./notebook-personalizer.css";

type Settings = {
  coverStyle?:string; coverVariant?:number; coverTitle?:string; coverYear?:string; coverLetterSize?:number; coverLetterX?:number; coverLetterY?:number; coverTitleStyle?:"beads";
  theme?:"light"|"midnight"; widgets?:string[]; widgetColor?:string;
  stickers?:string[]; stickerPack?:string; bannerPhoto?:string|null;
  calendar?:{enabled?:boolean;color?:string;title?:string};
};
const FILTERS = [["todos","Todos"],["classico","Clássico"],["minimalista","Minimalista"],["academico","Acadêmico"],["botanico","Botânico"],["moderno","Moderno"]];
const colors = ["#3f5a4c","#9caa98","#cdb8a7","#c99aa0","#a18787","#958aa3","#38465a"];

export default function NotebookPersonalization({value,onChange}:{value:Settings;onChange:(next:Settings)=>void}) {
  const {id} = useParams<{id:string}>();
  const [open,setOpen] = useState(false);
  // Só o que foi alterado na tela: ao salvar, o resto da página continua como está.
  const [patch,setPatch] = useState<Settings>({});
  const [filter,setFilter] = useState("todos");
  const [detail,setDetail] = useState(false);
  const [confirmExit,setConfirmExit] = useState(false);
  const [head,setHead] = useState<{el:Element;name:string;marks:string[]}|null>(null);
  const draft:Settings = {...value,...patch};
  const set = (next:Settings) => { setConfirmExit(false); setPatch((p)=>({...p,...next})); };
  const calendar = draft.calendar ?? {};
  const calendarOn = calendar.enabled ?? true;
  const widgets = draft.widgets ?? (calendarOn ? ["calendar","checklist"] : ["checklist"]);
  const style = draft.coverStyle ?? defaultStyle(id);
  const cover = PREMIUM.find((c)=>c.id===style);
  const variant = draft.coverVariant ?? 0;
  const name = head?.name ?? "Meu caderno";
  const accent = draft.widgetColor ?? colors[0];
  const now = new Date().getFullYear();
  const year = draft.coverYear ?? String(now);
  const years = Array.from(new Set([year, ...Array.from({length:8},(_,i)=>String(now-3+i))])).sort();
  const dirty = Object.keys(patch).length > 0;

  useEffect(()=>{document.documentElement.dataset.notebookTheme=value.theme==="midnight"?"midnight":"light";return()=>{delete document.documentElement.dataset.notebookTheme};},[value.theme]);
  useEffect(()=>{
    let alive=true;
    (async()=>{
      const {data:page}=await supabase.from("pages").select("title,type").eq("id",id).maybeSingle();
      if(!page||(page.type!=="notebook"&&page.type!=="page"&&page.type!=="lesson"))return;
      const {data:kids}=await supabase.from("pages").select("props").eq("parent_id",id);
      const el=document.querySelector(".titlebar");
      if(alive&&el)setHead({el,name:page.title,marks:(kids??[]).map((k)=>k.props?.date).filter(Boolean) as string[]});
    })();
    return()=>{alive=false};
  },[id]);
  useEffect(()=>{
    if(!open)return;
    const before=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return()=>{document.body.style.overflow=before};
  },[open]);
  const saved = value.coverStyle ?? defaultStyle(id);
  useLetterResize(!open && hasMonogram(saved),{size:value.coverLetterSize??96,x:value.coverLetterX??0,y:value.coverLetterY??0},(l)=>onChange({...value,coverLetterSize:l.size,coverLetterX:l.x,coverLetterY:l.y}));

  const close = () => { setOpen(false); setPatch({}); setDetail(false); setConfirmExit(false); };
  const back = () => { if(dirty&&!confirmExit) setConfirmExit(true); else close(); };
  const save = () => {
    if(dirty){
      const next={...draft};
      if(next.coverTitle!==undefined&&!next.coverTitle.trim()) delete next.coverTitle;
      if(!next.coverTitleStyle) delete next.coverTitleStyle;
      onChange(next);
    }
    close();
  };
  const choose = (c:Premium) => set({coverStyle:c.id,coverVariant:0,stickerPack:c.pack,widgetColor:c.accent});
  const setCalendar = (next:NonNullable<Settings["calendar"]>) => set({calendar:{...calendar,...next}});
  const art = (visual:Settings) => <CoverArt id={id} visual={visual} name={name}/>;
  const book = <div className="npz-book">{art(draft)}<i aria-hidden/></div>;
  const list = PREMIUM.filter((c)=>filter==="todos"||c.cats.includes(filter));

  const sheet = <div className="npz" data-mode={draft.theme==="midnight"?"midnight":"light"} role="dialog" aria-modal="true" aria-label="Personalizar caderno" style={{"--npz-accent":accent} as CSSProperties} onKeyDown={(e)=>{if(e.key==="Escape"){if(detail)setDetail(false);else back();}}}>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=DM+Sans:wght@400;500;600;700&display=swap"/>
    <header className="npz-top">
      <button type="button" className="npz-back" aria-label="Voltar" autoFocus onClick={back}><ChevronLeft size={22}/></button>
      <div><h2>Personalizar caderno</h2><p>Crie um caderno único, do seu jeito</p></div>
      <button type="button" className="npz-save" onClick={save}><Check size={17}/> Salvar</button>
    </header>
    {confirmExit&&<div className="npz-confirm" role="alert">Há mudanças não salvas. <button type="button" onClick={close}>Descartar</button></div>}
    <div className="npz-body">
      <div className="npz-stage">
        <div className="npz-arch">{book}</div>
        <button type="button" className="npz-zoom" onClick={()=>setDetail(true)}><Eye size={17}/> Ver detalhes</button>
        {draft.bannerPhoto&&<small>O banner desta página usa uma foto. A capa aparece nas miniaturas.</small>}
      </div>
      <div className="npz-controls">
        <section className="npz-card npz-fields">
          <label>Nome na capa<input value={draft.coverTitle??name} maxLength={32} onChange={(e)=>set({coverTitle:e.target.value})}/></label>
          <label>Ano<select value={year} onChange={(e)=>set({coverYear:e.target.value})}>{years.map((y)=><option key={y}>{y}</option>)}</select></label>
        </section>
        <section className="npz-card">
          <label className="npz-switch"><Gem size={20}/><span><strong>Título em miçangas</strong><small>Letras em contas redondas, como nos planners</small></span><input type="checkbox" role="switch" checked={draft.coverTitleStyle==="beads"} onChange={(e)=>set({coverTitleStyle:e.target.checked?"beads":undefined})}/></label>
        </section>
        <section className="npz-card">
          <h3>Escolha seu estilo</h3>
          <div className="npz-chips">{FILTERS.map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>
          <div className="npz-grid">
            {value.coverStyle&&!value.coverStyle.startsWith("pm-")&&filter==="todos"&&<button type="button" className="npz-thumb" aria-pressed={style===value.coverStyle} onClick={()=>set({coverStyle:value.coverStyle,coverVariant:value.coverVariant??0,stickerPack:value.stickerPack,widgetColor:value.widgetColor})}><span>{art({...draft,coverStyle:value.coverStyle,coverVariant:value.coverVariant??0})}</span><small>Capa atual</small></button>}
            {list.map((c)=><button type="button" key={c.id} className="npz-thumb" aria-pressed={style===c.id} onClick={()=>choose(c)}><span>{art({...draft,coverStyle:c.id,coverVariant:style===c.id?variant:0,coverLetterSize:96,coverLetterX:0,coverLetterY:0})}{style===c.id&&<b><Check size={13}/></b>}</span><small>{c.label}</small></button>)}
          </div>
          {cover&&<div className="npz-material"><p>{cover.note}</p><div className="npz-dots">{cover.v.map((v,i)=><button type="button" key={i} aria-label={"Cor da capa "+(i+1)} aria-pressed={variant===i} style={{background:v[0]}} onClick={()=>set({coverVariant:i})}/>)}</div></div>}
        </section>
        <div className="npz-pair">
          <section className="npz-card">
            <h3><Droplet size={17}/> Cor de destaque</h3>
            <div className="npz-dots">{colors.map((c)=><button type="button" key={c} aria-label={"Cor "+c} aria-pressed={accent===c} style={{background:c}} onClick={()=>set({widgetColor:c})}/>)}<label className="npz-plus" aria-label="Outra cor"><Plus size={16}/><input type="color" value={accent} onChange={(e)=>set({widgetColor:e.target.value})}/></label></div>
          </section>
          <section className="npz-card">
            <h3><SunMoon size={17}/> Aparência</h3>
            <div className="npz-segment">{([["light","Claro"],["midnight","Midnight"]] as const).map(([key,label])=><button type="button" key={key} aria-pressed={(draft.theme??"light")===key} onClick={()=>set({theme:key})}>{label}</button>)}</div>
          </section>
        </div>
        <section className="npz-card">
          <label className="npz-switch"><CalendarDays size={20}/><span><strong>Calendário</strong><small>Mostrar calendário mensal</small></span><input type="checkbox" role="switch" checked={calendarOn} onChange={(e)=>set({calendar:{...calendar,enabled:e.target.checked},widgets:e.target.checked?Array.from(new Set([...widgets,"calendar"])):widgets.filter((w)=>w!=="calendar")})}/></label>
          {calendarOn&&<details><summary>Nome e cor do calendário</summary><div className="npz-fields"><label>Nome<input value={calendar.title??"Meu calendário"} onChange={(e)=>setCalendar({title:e.target.value})}/></label><div className="npz-dots">{colors.map((c)=><button type="button" key={c} aria-label={"Cor "+c} aria-pressed={(calendar.color??colors[0])===c} style={{background:c}} onClick={()=>setCalendar({color:c})}/>)}</div></div></details>}
        </section>
      </div>
    </div>
    {detail&&<div className="npz-detail" onClick={()=>setDetail(false)}><button type="button" aria-label="Fechar detalhes"><X size={20}/></button>{book}<strong>{cover?.label??"Capa atual"}</strong>{cover&&<p>{cover.note}</p>}</div>}
  </div>;

  const savedCalendar = value.calendar ?? {};
  const savedWidgets = value.widgets ?? (savedCalendar.enabled===false?["checklist"]:["calendar","checklist"]);
  return <section className="nb-custom">
    <div className="nb-custom-head"><div><strong>Personalizar caderno</strong><small>Capa, nome, cores e aparência</small></div><button type="button" className="secondary small-btn" aria-label="Personalizar caderno" onClick={()=>setOpen(true)}>Personalizar</button></div>
    {open&&createPortal(sheet,document.body)}
    {head&&createPortal(<div className="nbc-side cover-side"><CoverArt id={id} visual={value} name={head.name}/></div>,head.el)}
    {head&&(savedCalendar.enabled??true)&&savedWidgets.includes("calendar")&&createPortal(<div className="nbc-side cal-side"><MiniCalendar title={savedCalendar.title||"Meu calendário"} color={savedCalendar.color??colors[0]} marks={head.marks}/></div>,head.el)}
  </section>;
}
