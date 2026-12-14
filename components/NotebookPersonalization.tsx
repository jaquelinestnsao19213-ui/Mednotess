"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Palette, SunMoon, Sparkles, Sticker } from "lucide-react";
import { createPortal } from "react-dom";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ART, coverSvg } from "./notebook-covers";
import { CUTE, CUTE_LAYOUTS } from "./cute-covers";
import { CoverArt, MiniCalendar, defaultStyle } from "./NotebookCover";
import "./notebook-stickers.css";
import "./notebook-header.css";

type Settings = {
  coverStyle?:string; coverVariant?:number; coverTitle?:string; coverYear?:string; coverLetterSize?:number;
  theme?:"light"|"midnight"; widgets?:string[]; widgetColor?:string;
  stickers?:string[]; stickerPack?:string;
  calendar?:{enabled?:boolean;color?:string;title?:string};
};
const themes = [
  {id:"girly",label:"Girly",style:"renda",tone:"#f4d5df",description:"Rosa suave, laços e detalhes delicados."},
  {id:"classic",label:"Classic",style:"linho",tone:"#e9e1d3",description:"Papel texturizado e pequenos detalhes clássicos."},
  {id:"dreamy",label:"Dreamy",style:"aquarela",tone:"#d9cfe6",description:"Lavanda, tons suaves e atmosfera leve."},
  {id:"elegant",label:"Elegant",style:"veludo",tone:"#71394b",description:"Vinho profundo e acabamento sofisticado."},
  {id:"wellness",label:"Wellness",style:"botanico",tone:"#c8d8c8",description:"Verde sálvia, natureza e equilíbrio."},
  {id:"cozy",label:"Cozy",style:"marmore",tone:"#b9aaa7",description:"Neutros quentes para um espaço acolhedor."},
];
type StickerItem = [string,string,string];
const stickerPacks:Record<string,StickerItem[]> = {
  wellness:[["avocado","🥑","Abacate"],["matcha","🍵","Matcha"],["glasses","🕶️","Óculos"],["tennis","🎾","Tênis"],["headphones","🎧","Fones"],["weights","🏋️","Treino"],["journal","📔","Diário"],["skincare","🧴","Skincare"],["flower","🌿","Folhas"],["water","💧","Água"],["sun","☀️","Sol"],["heart","💚","Coração"]],
  girly:[["bow","🎀","Laço"],["tulip","🌷","Tulipa"],["ballet","🩰","Ballet"],["heart","💗","Coração"],["mirror","🪞","Espelho"],["cupcake","🧁","Doce"],["letter","💌","Carta"],["sparkle","✨","Brilho"],["pearl","🤍","Pérola"],["butterfly","🦋","Borboleta"],["lipstick","💄","Batom"],["flower","🌸","Flor"]],
  classic:[["books","📚","Livros"],["coffee","☕","Café"],["pen","🖋️","Caneta"],["clock","🕰️","Relógio"],["key","🗝️","Chave"],["paper","📰","Jornal"],["feather","🪶","Pena"],["bear","🧸","Urso"],["glasses","👓","Óculos"],["rose","🥀","Rosa"],["tea","🫖","Chá"],["star","⭐","Estrela"]],
  dreamy:[["cloud","☁️","Nuvem"],["moon","🌙","Lua"],["star","⭐","Estrela"],["butterfly","🦋","Borboleta"],["bubbles","🫧","Bolhas"],["lavender","🪻","Lavanda"],["wings","🪽","Asas"],["comet","💫","Cometa"],["rainbow","🌈","Arco-íris"],["crystal","🔮","Cristal"],["flower","🌸","Flor"],["heart","💜","Coração"]],
  elegant:[["candle","🕯️","Vela"],["ring","💍","Anel"],["rose","🥀","Rosa"],["fan","🪭","Leque"],["needle","🪡","Bordado"],["heart","🖤","Coração"],["wine","🍷","Taça"],["sparkle","✨","Brilho"],["pearl","🤍","Pérola"],["perfume","🧴","Perfume"],["ribbon","🎗️","Fita"],["flower","🌹","Flor"]],
  cozy:[["yarn","🧶","Tricô"],["socks","🧦","Meias"],["leaves","🍂","Outono"],["book","📖","Livro"],["tea","🫖","Chá"],["candle","🕯️","Vela"],["cookie","🍪","Cookie"],["cat","🐈","Gato"],["coffee","☕","Café"],["blanket","🧣","Cachecol"],["mushroom","🍄","Cogumelo"],["heart","🤎","Coração"]],
};
const colors=["#526d62","#7b8fa8","#a87562","#a18a55","#776b91","#bd7180"];
const widgetOptions=[
  {id:"calendar",label:"Calendário",detail:"Visualize aulas e datas importantes."},
  {id:"checklist",label:"Foco da semana",detail:"Checklist de prioridades."},
  {id:"habits",label:"Meus hábitos",detail:"Acompanhe pequenas rotinas."},
  {id:"notes",label:"Notas rápidas",detail:"Um bloco livre para lembretes."},
  {id:"quote",label:"Frase inspiradora",detail:"Um detalhe decorativo no seu caderno."},
];
export default function NotebookPersonalization({value,onChange}:{value:Settings;onChange:(next:Settings)=>void}) {
  const [open,setOpen]=useState(false);
  const calendar=value.calendar??{};
  const selectedWidgets=value.widgets??(calendar.enabled===false?["checklist"]:["calendar","checklist"]);
  const currentTheme=themes.find((theme)=>theme.style===value.coverStyle)??themes[4];
  const currentPack=value.stickerPack??currentTheme.id;
  const pack=stickerPacks[currentPack]??stickerPacks.wellness;
  const selectedStickers=value.stickers??pack.slice(0,4).map((sticker)=>sticker[0]);
  useEffect(()=>{document.documentElement.dataset.notebookTheme=value.theme==="midnight"?"midnight":"light";return()=>{delete document.documentElement.dataset.notebookTheme};},[value.theme]);
  const {id}=useParams<{id:string}>();
  const [head,setHead]=useState<{el:Element;name:string;marks:string[]}|null>(null);
  useEffect(()=>{
    let alive=true;
    (async()=>{
      const {data:page}=await supabase.from("pages").select("title,type,parent_id").eq("id",id).maybeSingle();
      if(!page||(page.type!=="notebook"&&page.type!=="page"&&page.type!=="lesson"))return;
      const {data:kids}=await supabase.from("pages").select("props").eq("parent_id",id);
      const el=document.querySelector(".titlebar");
      if(alive&&el)setHead({el,name:page.title,marks:(kids??[]).map((k)=>k.props?.date).filter(Boolean) as string[]});
    })();
    return()=>{alive=false};
  },[id]);
  const style=value.coverStyle??(head?defaultStyle(id):"botanico");
  const cover=themes.find((t)=>t.style===style)??themes[0];
  const art=ART.find((a)=>a.id===style);
  const cute=CUTE.find((a)=>a.id===style);
  const variant=value.coverVariant??0;
  const title=value.coverTitle??head?.name??"Meu caderno";
  const year=value.coverYear??String(new Date().getFullYear());
  const letterSize=value.coverLetterSize??96;
  function chooseTheme(theme:typeof themes[number]) {
    onChange({...value,coverStyle:theme.style,coverVariant:0,stickerPack:theme.id,stickers:stickerPacks[theme.id].slice(0,4).map((s)=>s[0]),widgetColor:theme.id==="wellness"?"#718b76":theme.id==="girly"?"#bd8296":theme.id==="dreamy"?"#9687ae":theme.id==="elegant"?"#805064":theme.id==="cozy"?"#9a7e74":"#8d826d"});
  }
  const thumbs={display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(76px,1fr))",gap:10,margin:"8px 0 14px"} as const;
  const thumb=(coverStyle:string,coverVariant:number,label:string)=><button type="button" key={coverStyle+coverVariant} className="nbc-thumb" aria-label={label} aria-pressed={style===coverStyle&&variant===coverVariant} onClick={()=>onChange({...value,coverStyle,coverVariant})} style={{padding:3,border:style===coverStyle&&variant===coverVariant?"2px solid #bd7180":"2px solid transparent",borderRadius:10,background:"transparent",color:"inherit",cursor:"pointer",fontSize:".68rem"}}><CoverArt id={id} visual={{coverStyle,coverVariant}} name={label}/><small>{label}</small></button>;
  return <section className="nb-custom">
    <div className="nb-custom-head"><div><strong>Personalizar caderno</strong><small>Escolha uma identidade visual e decore seu espaço</small></div><button type="button" className="secondary small-btn" onClick={()=>setOpen((v)=>!v)}>{open?"Fechar":"Personalizar"}</button></div>
    {open&&<div className="nb-custom-panel">
      <div className="nb-custom-label"><Palette size={15}/> Escolha seu estilo</div>
      <div className="nb-theme-gallery">{themes.map((theme)=><button type="button" key={theme.id} className="nb-theme-card" aria-pressed={value.coverStyle===theme.style} onClick={()=>chooseTheme(theme)}>
        <span className={"nb-theme-cover nb-theme-cover-"+theme.id} style={{"--theme-tone":theme.tone} as React.CSSProperties}><span className="nb-theme-cover-band"/><span className="nb-theme-cover-mark">{theme.id==="wellness"?"🌿":theme.id==="girly"?"🎀":theme.id==="classic"?"✦":theme.id==="dreamy"?"☾":theme.id==="elegant"?"♡":"❧"}</span><small>MEDNOTES</small></span><strong>{theme.label}</strong>
      </button>)}</div>
      <div className="nb-theme-detail"><div className={"nb-theme-detail-cover nb-theme-cover-"+currentTheme.id} style={{"--theme-tone":currentTheme.tone} as React.CSSProperties}><span className="nb-theme-cover-band"/><span className="nb-theme-cover-mark">{currentTheme.id==="wellness"?"🌿":currentTheme.id==="girly"?"🎀":currentTheme.id==="classic"?"✦":currentTheme.id==="dreamy"?"☾":currentTheme.id==="elegant"?"♡":"❧"}</span><small>MEDNOTES</small></div><div><h3>{currentTheme.label}</h3><p>{currentTheme.description}</p><div className="nb-theme-swatches"><i style={{background:currentTheme.tone}}/><i style={{background:"#eee9df"}}/><i style={{background:value.widgetColor??"#8b9b82"}}/></div></div></div>
      <div className="nb-custom-label"><Sparkles size={15}/> Capas fofas</div>
      <div style={thumbs}>{CUTE.map((c)=>thumb(c.id,style===c.id?variant:0,c.label))}</div>
      {cute&&CUTE_LAYOUTS.map((layout,l)=><div key={layout} style={thumbs}>{cute.v.map((_,i)=>thumb(cute.id,l*3+i,layout))}</div>)}
      {art&&<><div className="nb-custom-label">Variações de cor da capa</div><div className="nb-cover-variants">{art.v.map((v,i)=><button type="button" key={i} aria-label={"Variação "+(i+1)} aria-pressed={variant===i} onClick={()=>onChange({...value,coverVariant:i})} style={{background:`linear-gradient(135deg,${v[0]},${v[1]})`}}/>)}</div></>}
      {(art||cute)&&<div className="nb-calendar-config"><label>Nome da capa<input value={title} maxLength={32} onChange={(e)=>onChange({...value,coverTitle:e.target.value})}/></label><label>Ano<input value={year} maxLength={4} inputMode="numeric" onChange={(e)=>onChange({...value,coverYear:e.target.value})}/></label></div>}
      {style==="veludo"&&<div className="nb-calendar-config"><label>Tamanho da letra<input type="range" min={48} max={200} step={4} value={letterSize} onChange={(e)=>onChange({...value,coverLetterSize:Number(e.target.value)})}/></label><div style={{width:120}}><CoverArt id={id} visual={{...value,coverStyle:"veludo"}} name={title}/></div></div>}
      <div className="nb-custom-label"><Sticker size={15}/> Cartela de adesivos · {currentTheme.label}</div>
      <p className="nb-widget-settings-hint">Escolha os adesivos que vão aparecer na decoração do seu caderno. Você pode trocar a cartela quando quiser.</p>
      <div className="nb-sticker-picker">{pack.slice(0,8).map(([key,emoji,label])=><button type="button" key={key} className="nb-sticker-choice" aria-pressed={selectedStickers.includes(key)} onClick={()=>onChange({...value,stickers:selectedStickers.includes(key)?selectedStickers.filter((s)=>s!==key):[...selectedStickers,key],stickerPack:currentPack})}><span>{emoji}</span><small>{label}</small></button>)}</div>
      <div className="nb-custom-label"><Sparkles size={15}/> Widgets do caderno</div>
      <p className="nb-widget-settings-hint">Deixe na lateral apenas os recursos que fazem sentido para sua rotina.</p>
      <div className="nb-widget-choices">{widgetOptions.map((widget)=><label key={widget.id} className="nb-widget-choice"><input type="checkbox" checked={selectedWidgets.includes(widget.id)} onChange={(event)=>{const next=event.target.checked?[...selectedWidgets,widget.id]:selectedWidgets.filter((item)=>item!==widget.id);onChange({...value,widgets:next,calendar:widget.id==="calendar"?{...calendar,enabled:event.target.checked}:calendar});}}/><span><strong>{widget.label}</strong><small>{widget.detail}</small></span></label>)}</div>
      <div className="nb-custom-label"><Palette size={15}/> Cor de destaque</div><div className="nb-calendar-colors">{colors.map((color)=><button type="button" key={color} aria-label={"Cor "+color} aria-pressed={(value.widgetColor??colors[0])===color} style={{background:color}} onClick={()=>onChange({...value,widgetColor:color})}/>)}</div>
      <div className="nb-custom-label"><SunMoon size={15}/> Aparência</div><div className="nb-theme-options"><button type="button" aria-pressed={(value.theme??"light")==="light"} onClick={()=>onChange({...value,theme:"light"})}>Claro</button><button type="button" aria-pressed={value.theme==="midnight"} onClick={()=>onChange({...value,theme:"midnight"})}>Midnight editorial</button></div>
      <div className="nb-custom-label"><CalendarDays size={15}/> Calendário</div><label className="nb-calendar-toggle"><input type="checkbox" checked={calendar.enabled??true} onChange={(e)=>onChange({...value,calendar:{...calendar,enabled:e.target.checked},widgets:e.target.checked?[...new Set([...selectedWidgets,"calendar"])]:selectedWidgets.filter((item)=>item!=="calendar")})}/> Mostrar calendário mensal</label>
      {(calendar.enabled??true)&&<div className="nb-calendar-config"><label>Nome do calendário<input value={calendar.title??"Meu calendário"} onChange={(e)=>onChange({...value,calendar:{...calendar,title:e.target.value}})}/></label><div className="nb-calendar-colors">{colors.map((c)=><button type="button" key={c} aria-label={"Cor "+c} aria-pressed={(calendar.color??colors[0])===c} style={{background:c}} onClick={()=>onChange({...value,calendar:{...calendar,color:c}})}/>)}</div></div>}
    </div>}
    {head?<>{createPortal(<div className="nbc-side cover-side"><CoverArt id={id} visual={value} name={head.name}/></div>,head.el)}{(calendar.enabled??true)&&selectedWidgets.includes("calendar")&&createPortal(<div className="nbc-side cal-side"><MiniCalendar title={calendar.title||"Meu calendário"} color={calendar.color??colors[0]} marks={head.marks}/></div>,head.el)}</>:art?<div role="img" aria-label={`Capa ${cover.label}: ${title} ${year}`} style={{width:"min(220px,70%)",margin:"12px auto"}} dangerouslySetInnerHTML={{__html:coverSvg(art.id,variant,title,year,"preview",letterSize)}}/>:<div className="nb-cover-preview" style={{background:cover.tone}}><span>MEDNOTES · CADERNO</span><strong>{cover.label}</strong></div>}
  </section>;
}
