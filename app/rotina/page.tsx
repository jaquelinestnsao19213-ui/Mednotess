"use client";

import { FormEvent, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Plus, Target, Sparkles, CalendarDays, BookOpen, Heart, Trash2 } from "lucide-react";
import "./rotina.css";

type Habit = { id: string; title: string; frequency: "daily" | "weekly"; target_per_week: number; position: number };
type Entry = { id: string; habit_id: string; completed_on: string };
type Goal = { id: string; title: string; description: string | null; due_date: string | null; progress: number; status: "active" | "completed" | "paused" };
type Template = "daily" | "weekly" | "study" | "habits" | "goals";
const templates: { id: Template; title: string; description: string; icon: typeof CalendarDays; label: string }[] = [
  { id: "daily", title: "Dia essencial", description: "Prioridades, foco e pequenas vitórias.", icon: Sparkles, label: "DIÁRIO" },
  { id: "weekly", title: "Semana em equilíbrio", description: "Uma visão clara dos próximos sete dias.", icon: CalendarDays, label: "SEMANAL" },
  { id: "study", title: "Rotina de estudos", description: "Organize o estudo sem perder o ritmo.", icon: BookOpen, label: "ESTUDOS" },
  { id: "habits", title: "Painel de hábitos", description: "Acompanhe consistência dia após dia.", icon: Heart, label: "HÁBITOS" },
  { id: "goals", title: "Metas e conquistas", description: "Transforme objetivos em progresso visível.", icon: Target, label: "METAS" },
];
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const dateFrom = (s: string) => new Date(`${s}T12:00:00`);

export default function RoutinePage() {
  const [tab,setTab]=useState<Template>("daily");
  const [habits,setHabits]=useState<Habit[]>([]);
  const [entries,setEntries]=useState<Entry[]>([]);
  const [goals,setGoals]=useState<Goal[]>([]);
  const [loading,setLoading]=useState(true);
  const [message,setMessage]=useState("");
  const [habitTitle,setHabitTitle]=useState("");
  const [goalTitle,setGoalTitle]=useState("");
  const [goalDate,setGoalDate]=useState("");
  const [goalDescription,setGoalDescription]=useState("");
  const [weekShift,setWeekShift]=useState(0);
  const today=key(new Date());
  const monday=useMemo(()=>{const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7)+weekShift*7);d.setHours(12,0,0,0);return d;},[weekShift]);
  const days=useMemo(()=>Array.from({length:7},(_,i)=>{const d=new Date(monday);d.setDate(d.getDate()+i);return key(d);}),[monday]);
  const weekLabel=`${monday.toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})} – ${dateFrom(days[6]).toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"})}`;
  const activeGoals=goals.filter(g=>g.status!=="completed");
  const completedToday=habits.filter(h=>entries.some(e=>e.habit_id===h.id&&e.completed_on===today)).length;

  async function load(){
    setLoading(true);
    const [h,e,g]=await Promise.all([
      supabase.from("study_habits").select("id,title,frequency,target_per_week,position").eq("archived",false).order("position"),
      supabase.from("study_habit_entries").select("id,habit_id,completed_on").gte("completed_on",days[0]).lte("completed_on",days[6]),
      supabase.from("study_goals").select("id,title,description,due_date,progress,status").order("created_at",{ascending:false})
    ]);
    if(h.error||e.error||g.error){setMessage("Para ativar hábitos e metas, execute o schema24.sql no Supabase. Seus dados atuais não são afetados.");}
    else {setHabits((h.data??[]) as Habit[]);setEntries((e.data??[]) as Entry[]);setGoals((g.data??[]) as Goal[]);setMessage("");}
    setLoading(false);
  }
  useEffect(()=>{void load();},[weekShift]);

  async function addHabit(ev:FormEvent){ev.preventDefault();if(!habitTitle.trim())return;
    const {error}=await supabase.from("study_habits").insert({title:habitTitle.trim(),frequency:"daily",target_per_week:7,position:habits.length});
    if(error){setMessage("Não foi possível salvar. Confira se executou o schema24.sql.");return;}
    setHabitTitle("");await load();
  }
  async function toggleHabit(habit:Habit,date:string){
    const found=entries.find(e=>e.habit_id===habit.id&&e.completed_on===date);
    if(found){const {error}=await supabase.from("study_habit_entries").delete().eq("id",found.id);if(error){setMessage("Não foi possível atualizar o hábito.");return;}setEntries(v=>v.filter(e=>e.id!==found.id));}
    else {const {data,error}=await supabase.from("study_habit_entries").insert({habit_id:habit.id,completed_on:date}).select("id,habit_id,completed_on").single();if(error){setMessage("Não foi possível registrar o hábito.");return;}setEntries(v=>[...v,data as Entry]);}
  }
  async function addGoal(ev:FormEvent){ev.preventDefault();if(!goalTitle.trim())return;
    const {error}=await supabase.from("study_goals").insert({title:goalTitle.trim(),description:goalDescription.trim()||null,due_date:goalDate||null});
    if(error){setMessage("Não foi possível salvar. Confira se executou o schema24.sql.");return;}
    setGoalTitle("");setGoalDescription("");setGoalDate("");await load();
  }
  async function updateGoal(goal:Goal,progress:number){
    const status=progress===100?"completed":goal.status==="completed"?"active":goal.status;
    setGoals(v=>v.map(g=>g.id===goal.id?{...g,progress,status}:g));
    const {error}=await supabase.from("study_goals").update({progress,status,updated_at:new Date().toISOString()}).eq("id",goal.id);
    if(error){setMessage("Não foi possível atualizar a meta.");await load();}
  }
  async function removeGoal(goal:Goal){if(!window.confirm(`Excluir a meta “${goal.title}”?`))return;const {error}=await supabase.from("study_goals").delete().eq("id",goal.id);if(error)setMessage("Não foi possível excluir a meta.");else setGoals(v=>v.filter(g=>g.id!==goal.id));}
  async function removeHabit(habit:Habit){if(!window.confirm(`Arquivar o hábito “${habit.title}”?`))return;const {error}=await supabase.from("study_habits").update({archived:true}).eq("id",habit.id);if(error)setMessage("Não foi possível arquivar o hábito.");else setHabits(v=>v.filter(h=>h.id!==habit.id));}

  const selected=templates.find(t=>t.id===tab)!;
  return <main className="routine-page">
    <Link href="/planejamento" className="routine-back"><ArrowLeft size={15}/> Voltar ao planejamento</Link>
    <header className="routine-hero"><div><span className="eyebrow">SEU ESPAÇO, SEU RITMO</span><h1 className="display">Rotina &amp; intenção</h1><p>Um lugar para cuidar do que você quer construir, um dia de cada vez.</p></div><div className="routine-hero-mark"><Sparkles size={22}/></div></header>
    <section className="routine-templates"><div className="routine-section-head"><div><span className="eyebrow">ESCOLHA SUA VISÃO</span><h2>Modelos de planner</h2></div><span className="routine-subtle">5 formas de organizar sua rotina</span></div>
      <div className="routine-template-grid">{templates.map(t=>{const Icon=t.icon;return <button type="button" key={t.id} className={`routine-template ${tab===t.id?"is-active":""}`} onClick={()=>setTab(t.id)}><span className="routine-template-icon"><Icon size={18}/></span><span className="routine-template-label">{t.label}</span><strong>{t.title}</strong><small>{t.description}</small>{tab===t.id&&<span className="routine-template-selected"><Check size={12}/> Selecionado</span>}</button>})}</div>
    </section>
    <section className={`routine-workspace template-${tab}`}>
      <div className="routine-workspace-head"><div><span className="eyebrow">{selected.label}</span><h2>{selected.title}</h2><p>{selected.description}</p></div><span className="routine-date">{new Intl.DateTimeFormat("pt-BR",{dateStyle:"long"}).format(new Date())}</span></div>
      {message&&<p className="routine-message" role="status">{message}</p>}
      {tab==="daily"&&<div className="routine-daily-grid"><article className="routine-paper"><span className="eyebrow">INTENÇÃO DE HOJE</span><h3>O que merece minha atenção?</h3><textarea placeholder="Escreva sua prioridade principal..." aria-label="Prioridade de hoje" /><div className="routine-paper-rule"/><h3>Três pequenas vitórias</h3>{[1,2,3].map(n=><label className="routine-line" key={n}><span>{n}</span><input placeholder="Uma coisa que quero concluir..." /></label>)}</article><article className="routine-quote"><Sparkles size={19}/><span>LEMBRETE</span><strong>Consistência é construída em passos possíveis.</strong><small>Não precisa fazer tudo. Só precisa começar.</small></article></div>}
      {tab==="weekly"&&<div className="routine-week-view"><div className="routine-week-toolbar"><button type="button" onClick={()=>setWeekShift(v=>v-1)} aria-label="Semana anterior"><ChevronLeft size={18}/></button><strong>{weekLabel}</strong><button type="button" onClick={()=>setWeekShift(v=>v+1)} aria-label="Próxima semana"><ChevronRight size={18}/></button><button type="button" className="routine-today" onClick={()=>setWeekShift(0)}>Esta semana</button></div><div className="routine-week-columns">{days.map((d,i)=><div className={`routine-week-day ${d===today?"is-today":""}`} key={d}><span>{["SEG","TER","QUA","QUI","SEX","SÁB","DOM"][i]}</span><strong>{dateFrom(d).getDate()}</strong><small>{d===today?"Hoje":" "}</small><div className="routine-week-blank"/><small>Planeje seu foco</small></div>)}</div><p className="routine-template-hint">Sua agenda acadêmica continua no <Link href="/planejamento">planejamento semanal</Link>; este modelo é uma visão complementar.</p></div>}
      {tab==="study"&&<div className="routine-study-view"><div className="routine-study-card"><BookOpen size={20}/><div><span className="eyebrow">SEU PLANO ACADÊMICO</span><h3>Estudos com intenção</h3><p>Consulte suas tarefas, disciplinas e avaliações no planejamento acadêmico.</p><Link href="/planejamento">Abrir meu planejamento <ChevronRight size={15}/></Link></div></div><div className="routine-study-card"><Target size={20}/><div><span className="eyebrow">PRÓXIMO PASSO</span><h3>Uma meta de cada vez</h3><p>Defina objetivos de estudo e acompanhe o avanço em Metas e conquistas.</p><button type="button" onClick={()=>setTab("goals")}>Ver minhas metas</button></div></div></div>}
      {tab==="habits"&&<div className="routine-habits"><div className="routine-habit-summary"><div><span className="eyebrow">CONSISTÊNCIA DE HOJE</span><strong>{completedToday}/{habits.length}</strong><small>hábitos concluídos</small></div><div className="routine-summary-ring" style={{"--ring":`${habits.length?completedToday/habits.length*100:0}%`} as CSSProperties}><span>{habits.length?Math.round(completedToday/habits.length*100):0}%</span></div></div>
        <form className="routine-add-form" onSubmit={addHabit}><input value={habitTitle} onChange={e=>setHabitTitle(e.target.value)} placeholder="Ex.: Ler 20 minutos, beber água..." maxLength={120}/><button type="submit"><Plus size={16}/> Adicionar hábito</button></form>
        {loading?<p className="routine-empty">Carregando seus hábitos...</p>:habits.length===0?<p className="routine-empty">Seu painel começa com um hábito pequeno e possível.</p>:<div className="routine-habit-table"><div className="routine-habit-row routine-habit-head"><strong>HÁBITO</strong>{days.map(d=><span key={d}>{["S","T","Q","Q","S","S","D"][days.indexOf(d)]}</span>)}</div>{habits.map(h=><div className="routine-habit-row" key={h.id}><div className="routine-habit-name"><strong>{h.title}</strong><button type="button" onClick={()=>void removeHabit(h)} aria-label={`Arquivar ${h.title}`}><Trash2 size={13}/></button></div>{days.map(d=>{const done=entries.some(e=>e.habit_id===h.id&&e.completed_on===d);return <button key={d} type="button" className={`routine-habit-check ${done?"done":""}`} aria-label={`${h.title}: ${d}, ${done?"feito":"pendente"}`} aria-pressed={done} onClick={()=>void toggleHabit(h,d)}>{done&&<Check size={13}/>}</button>})}</div>)}</div>}</div>}
      {tab==="goals"&&<div className="routine-goals"><form className="routine-goal-form" onSubmit={addGoal}><div className="routine-goal-form-title"><Target size={18}/><strong>Uma nova conquista</strong></div><input value={goalTitle} onChange={e=>setGoalTitle(e.target.value)} placeholder="Qual objetivo você quer alcançar?" maxLength={160} required/><textarea value={goalDescription} onChange={e=>setGoalDescription(e.target.value)} placeholder="Descreva o que essa meta significa para você (opcional)."/><label>Prazo <input type="date" value={goalDate} onChange={e=>setGoalDate(e.target.value)}/></label><button type="submit"><Plus size={16}/> Criar meta</button></form>
        <div className="routine-goal-list">{loading?<p className="routine-empty">Carregando metas...</p>:goals.length===0?<p className="routine-empty">Toda conquista começa quando você decide dar o primeiro passo.</p>:goals.map(g=><article className={`routine-goal-card ${g.status}`} key={g.id}><div className="routine-goal-card-top"><div><span className="eyebrow">{g.status==="completed"?"CONCLUÍDA":g.status==="paused"?"PAUSADA":"EM ANDAMENTO"}</span><h3>{g.title}</h3>{g.description&&<p>{g.description}</p>}</div><button type="button" onClick={()=>void removeGoal(g)} aria-label={`Excluir meta ${g.title}`}><Trash2 size={14}/></button></div><div className="routine-goal-progress"><div><strong>{g.progress}%</strong>{g.due_date&&<small>Prazo: {dateFrom(g.due_date).toLocaleDateString("pt-BR")}</small>}</div><input type="range" min="0" max="100" step="5" value={g.progress} aria-label={`Progresso de ${g.title}`} onChange={e=>void updateGoal(g,Number(e.target.value))}/></div><div className="routine-goal-track"><span style={{width:`${g.progress}%`}}/></div></article>)}</div>
      </div>}
    </section>
    <footer className="routine-footer"><span>MEDNOTES · ROTINA COM INTENÇÃO</span><span>Um passo de cada vez.</span></footer>
  </main>;
}
