import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { buildWebEmbed } from "@/lib/server/web-embed";
import { UnsafeUrlError } from "@/lib/server/safe-fetch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

// Informações para incorporar um site no caderno (components/editor/WebEmbedView.tsx).
// Só para usuárias logadas: a rota busca páginas externas e não pode virar um proxy aberto.
export async function POST(request: Request) {
  const tokenMatch = (request.headers.get("authorization") ?? "").match(/^Bearer\s+([^\s]+)$/i);
  if (!tokenMatch) return jsonError("Faça login para incorporar sites.", 401);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return jsonError("A autenticação do servidor não está configurada.", 500);

  const authClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { data: { user }, error: authError } = await authClient.auth.getUser(tokenMatch[1]);
  if (authError || !user) return jsonError("Sessão inválida ou expirada. Entre novamente.", 401);

  let target = "";
  try {
    const body = (await request.json()) as { url?: unknown };
    if (typeof body?.url === "string") target = body.url.trim();
  } catch {
    return jsonError("Solicitação inválida.", 400);
  }
  if (!target || target.length > 2048) return jsonError("Endereço inválido.", 400);

  try {
    const info = await buildWebEmbed(target);
    return NextResponse.json(info, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (error) {
    if (error instanceof UnsafeUrlError) return jsonError(error.message, 400);
    return jsonError("Não foi possível abrir esse site agora.", 502);
  }
}
