import type { Metadata, Viewport } from "next";
import AuthGate from "@/components/AuthGate";
import SubjectTabs from "@/components/SubjectTabs";
import { PageLayoutApply } from "@/components/editor/PageLayout";
import "./globals.css";
import "@xyflow/react/dist/style.css";
import "./dashboard.css";
import "./rotina/rotina.css";
import "./resource-library.css";
import "./home-chat.css";
import "./media.css";
import "./attach-picker.css";
import "./tables.css";
import "./topics.css";
import "./notebook-ux.css";
import "./notebook-personalization.css";
import "./pdf-select.css";
import "./page-layout.css";
import "./callout.css";

export const metadata: Metadata = {
  title: "Mednotess",
  description: "Cadernos, aulas e diário com transcrição e resumo por IA.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <PageLayoutApply />
        <AuthGate>
          {children}
          <SubjectTabs />
        </AuthGate>
      </body>
    </html>
  );
}
