"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import ResourceLibrary from "@/components/ResourceLibrary";
import GlobalSearch from "@/components/GlobalSearch";
import QuickCapture from "@/components/QuickCapture";

const NAV = [
  { href: "/", label: "Início" },
  { href: "/disciplinas", label: "Disciplinas" },
  { href: "/mapas", label: "Mapas" },
  { href: "/cadernos", label: "Cadernos" },
  { href: "/revisoes", label: "Revisões" },
  { href: "/avaliacoes", label: "Avaliações" },
  { href: "/desempenho", label: "Desempenho" },
];

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("recuperar")) setRecovering(true);
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Páginas compartilhadas (/s/…) abrem para qualquer pessoa com o link: sem login e sem o menu do app.
  if (pathname.startsWith("/s/")) return <main className="shell wide">{children}</main>;

  // A Política de Privacidade é pública: o Google e qualquer visitante precisam abrir sem login.
  if (pathname === "/privacidade") return <>{children}</>;

  if (!ready) return <main className="shell"><p className="muted">Carregando…</p></main>;
  if (!session) return <LoginForm />;
  if (recovering) return <NewPasswordForm onDone={() => { window.history.replaceState(null, "", "/"); setRecovering(false); }} />;

  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">Mednotess</Link>
        <button className="link-button" onClick={() => supabase.auth.signOut()}>
          Sair
        </button>
      </header>
      <GlobalSearch />
      <nav className="mainnav" aria-label="Áreas do aplicativo">
        {NAV.map((n) => {
          const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} className={active ? "on" : ""} aria-current={active ? "page" : undefined}>
              {n.label}
            </Link>
          );
        })}
      </nav>
      <main className={pathname.startsWith("/p/") ? "shell wide" : "shell"}>
        {children}
        {pathname === "/" && <ResourceLibrary />}
      </main>
      <QuickCapture />
    </>
  );
}

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setMessage("Não foi possível entrar. Confira o e-mail e a senha.");
    setBusy(false);
  }

  async function signUp() {
    setBusy(true);
    setMessage(null);
    // O link de confirmação do e-mail deve voltar para o endereço do site em uso (não para localhost).
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: siteUrl },
    });
    if (error) setMessage(error.message);
    else if (!data.session) setMessage("Conta criada. Abra o link que enviamos para o seu e-mail e volte para entrar.");
    setBusy(false);
  }

  async function forgot() {
    setBusy(true);
    setMessage(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/?recuperar=1` });
    setMessage(error ? "Não consegui enviar agora. Tente de novo em alguns minutos." : "Se existir uma conta com esse e-mail, o link para trocar a senha chega em instantes.");
    setBusy(false);
  }

  async function google() {
    setMessage(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setMessage("Não foi possível abrir o login do Google.");
  }

  return (
    <main className="shell login">
      <h1 className="display">Mednotess</h1>
      <p className="muted">Entre para ver suas aulas, resumos e diário.</p>
      <label>
        E-mail
        <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Senha
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {message && <p className="notice">{message}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !email || !password} onClick={signIn}>Entrar</button>
        <button className="secondary" disabled={busy || !email || password.length < 6} onClick={signUp}>Criar conta</button>
      </div>
      <button className="secondary" onClick={google}>Entrar com Google</button>
      <button className="link-button" disabled={busy || !email} onClick={forgot}>Esqueci minha senha (preencha o e-mail)</button>
      <p className="muted" style={{ margin: 0 }}>
        <Link href="/privacidade">Política de Privacidade</Link>
      </p>
    </main>
  );
}

function NewPasswordForm({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMessage("Não foi possível trocar a senha. Use uma senha diferente da antiga ou peça outro link.");
    else onDone();
  }

  return (
    <main className="shell login">
      <h1 className="display">Nova senha</h1>
      <label>
        Senha (mínimo de 6 caracteres)
        <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {message && <p className="notice">{message}</p>}
      <button className="primary" disabled={busy || password.length < 6} onClick={save}>Salvar senha</button>
    </main>
  );
}
