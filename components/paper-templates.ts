// Modelos de página de estudo, além do liso, pontilhado, quadriculado e pautado.
// Para criar outro modelo: acrescente aqui e desenhe o fundo em paper-templates.css ([data-paper="id"]).
export const PAPER_TEMPLATES = [
  { id: "cornell", label: "Cornell" },
  { id: "margin", label: "Com margem" },
  { id: "checklist", label: "Checklist" },
  { id: "biggrid", label: "Quadrícula grande" },
  { id: "finedots", label: "Pontilhado fino" },
  { id: "widelines", label: "Pautado largo" },
] as const;

export type TemplateId = (typeof PAPER_TEMPLATES)[number]["id"];
