import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de Privacidade — Mednotess",
  description: "Como o Mednotess trata os dados de quem usa o aplicativo.",
};

export default function PrivacidadePage() {
  return (
    <main className="shell" style={{ paddingTop: 32, display: "grid", gap: 16 }}>
      <p className="muted" style={{ margin: 0 }}>
        <Link href="/">Mednotess</Link>
      </p>
      <h1 className="display">Política de Privacidade</h1>
      <p className="muted" style={{ margin: 0 }}>
        Última atualização: 2 de janeiro de 2027.
      </p>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>O que é o Mednotess</h2>
        <p style={{ margin: 0 }}>
          O Mednotess é um aplicativo de anotações de estudo. Ele permite criar
          cadernos e páginas, enviar arquivos como PDFs e slides, transcrever
          e resumir aulas e fazer perguntas a uma inteligência artificial que
          responde a partir do conteúdo que a própria pessoa usuária guardou
          no aplicativo.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Dados de login</h2>
        <p style={{ margin: 0 }}>
          Para entrar no Mednotess, você pode usar e-mail e senha ou a sua
          conta Google. No login com Google, recebemos apenas o seu nome, a
          sua foto de perfil e o seu endereço de e-mail, para identificar a
          sua conta. No login com e-mail e senha, guardamos o seu e-mail e a
          autenticação é feita pelo Supabase, nosso provedor de banco de dados
          e autenticação; a sua senha não fica visível para nós.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Conteúdo que você cria</h2>
        <p style={{ margin: 0 }}>
          As anotações, páginas, transcrições, resumos e arquivos que você
          envia (como PDFs e slides) ficam armazenados no Supabase, vinculados
          à sua conta. Esse conteúdo é usado para mostrar as suas anotações de
          volta para você e para a inteligência artificial do aplicativo
          responder às suas perguntas com base no seu próprio material. O
          conteúdo é seu: não vendemos os seus dados nem o seu conteúdo e não
          usamos nada disso para publicidade.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Google Drive (opcional)</h2>
        <p style={{ margin: 0 }}>
          Se você conectar o Google Drive, o Mednotess acessa somente os
          arquivos que você escolher no seletor de arquivos do Google
          (escopo drive.file), nunca o seu Drive inteiro. O acesso serve
          apenas para trazer o material que você selecionou para dentro do
          aplicativo.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Cookies e sessão</h2>
        <p style={{ margin: 0 }}>
          Usamos apenas o armazenamento necessário para manter você conectado à
          sua conta (sessão de autenticação). Não usamos cookies de
          publicidade nem de rastreamento para anúncios.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Seus direitos</h2>
        <p style={{ margin: 0 }}>
          Pela Lei Geral de Proteção de Dados (LGPD), você pode pedir acesso
          aos seus dados, a correção de dados incorretos e a exclusão da sua
          conta e dos dados associados a ela. Para fazer qualquer um desses
          pedidos, ou tirar dúvidas sobre esta política, escreva para{" "}
          <a href="mailto:yazevedo882@gmail.com">yazevedo882@gmail.com</a>.
        </p>
      </section>

      <section style={{ display: "grid", gap: 8 }}>
        <h2>Mudanças nesta política</h2>
        <p style={{ margin: 0 }}>
          Se esta política mudar, a nova versão será publicada nesta mesma
          página, com a data de atualização no topo.
        </p>
      </section>
    </main>
  );
}
