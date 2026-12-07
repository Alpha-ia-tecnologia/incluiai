import {
  ArrowLeft, ArrowRight, ArrowUpDown, Ban, BookOpen, Bot, CalendarCheck, CalendarDays, CalendarPlus, ChartColumn, ClipboardPen, CircleAlert, CircleCheck, CircleDashed,
  CircleDot, CircleHelp, ClipboardList, Clock, Copy, Download, Ellipsis, ExternalLink, FileDown, FileSearch, FileSpreadsheet, FileText, FileUp,
  FolderCheck, Handshake, Heart, History, House, IdCard, Inbox, Info, KeyRound, Layers, LayoutGrid, Library, Lightbulb, ListFilter, Lock, LockKeyhole, LogOut, Mic,
  NotebookPen, PanelLeftClose, PanelLeftOpen, Paperclip, Pencil, Plus, Printer, Puzzle, RefreshCw, Repeat, Route, Save, School, Search, Send,
  Settings, Shapes, ShieldCheck, Sparkles, Stethoscope, Target, Trash2, TrendingUp, TriangleAlert, Undo2, UserCog, UserPlus, Users,
  UserX, Volume2, X, type LucideIcon,
} from "lucide-react";

// Dicionário de ícones: cada conceito tem um ícone só em toda a plataforma
// (menu, abas, botões, etiquetas e estados vazios). Telas e componentes pegam
// o ícone daqui, sem escolher por conta própria.
// Tamanhos: 16 px em botões e etiquetas, 20 px no menu, 24 px em estados vazios.
// Ícone ao lado de texto leva aria-hidden; ícone sozinho precisa de nome e dica
// (IconButton, em ui.tsx).

export const AREA_ICONS = {
  inicio: House,
  estudantes: Users,
  planejamento: Layers,
  jornada: Route,
  assistente: Sparkles,
  recursos: Library,
  jogos: Shapes,
  calendario: CalendarDays,
  painel: ChartColumn,
  dossie: FolderCheck,
  censo: ClipboardList,
  escolas: School,
  pessoas: UserCog,
  ia: Bot,
  ajuda: CircleHelp,
  familia: Heart,
  orientacoes: Stethoscope,
  seguranca: ShieldCheck,
  configuracoes: Settings,
  privacidade: LockKeyhole,
} satisfies Record<string, LucideIcon>;

export const PART_ICONS = {
  reunioes: Handshake,
  resumo: LayoutGrid,
  estudoDeCaso: FileSearch,
  plano: Target,
  comoAprende: Lightbulb,
  atividade: Puzzle,
  registro: NotebookPen,
  evolucao: TrendingUp,
  linhaDoTempo: Route,
  relatorios: FileText,
  carteirinha: IdCard,
  materiais: BookOpen,
  sondagem: ClipboardPen,
  atendimentos: CalendarCheck,
  dossie: FolderCheck,
} satisfies Record<string, LucideIcon>;

/** O ícone de cada seção da ficha do estudante (aba ou item do menu Mais), pelo caminho. */
export const TAB_ICONS: Record<string, LucideIcon> = {
  "": PART_ICONS.resumo,
  "estudo-de-caso": PART_ICONS.estudoDeCaso,
  ppi: PART_ICONS.plano,
  perfil: PART_ICONS.comoAprende,
  atividades: PART_ICONS.atividade,
  diario: PART_ICONS.registro,
  "linha-do-tempo": PART_ICONS.evolucao,
  familia: AREA_ICONS.familia,
  reunioes: PART_ICONS.reunioes,
  terapeuta: AREA_ICONS.orientacoes,
  sondagem: PART_ICONS.sondagem,
  "atendimentos-aee": PART_ICONS.atendimentos,
  materiais: PART_ICONS.materiais,
  relatorios: PART_ICONS.relatorios,
  dossie: PART_ICONS.dossie,
  carteirinha: PART_ICONS.carteirinha,
};

export const ACTION_ICONS = {
  salvar: Save,
  criar: Plus,
  novaPessoa: UserPlus,
  editar: Pencil,
  excluir: Trash2,
  desativar: UserX,
  imprimir: Printer,
  baixarPdf: FileDown,
  exportar: Download,
  exportarPlanilha: FileSpreadsheet,
  importar: FileUp,
  enviar: Send,
  ouvir: Volume2,
  configuracoes: Settings,
  senha: KeyRound,
  buscar: Search,
  filtrar: ListFilter,
  ordenar: ArrowUpDown,
  mais: Ellipsis,
  voltar: ArrowLeft,
  avancar: ArrowRight,
  abrirFora: ExternalLink,
  copiar: Copy,
  atualizar: RefreshCw,
  repetir: Repeat,
  desfazer: Undo2,
  anexar: Paperclip,
  ditar: Mic,
  marcarData: CalendarPlus,
  sair: LogOut,
  recolherMenu: PanelLeftClose,
  abrirMenu: PanelLeftOpen,
  historico: History,
  fechar: X,
} satisfies Record<string, LucideIcon>;

/** Estado vazio sem ícone próprio. */
export const EMPTY_ICON: LucideIcon = Inbox;

// Situação: ícone, texto e cor sempre juntos, nunca só a cor.
export type StatusKind = "done" | "doing" | "todo" | "soon" | "late" | "warn" | "lock" | "off" | "info";
export const STATUS_ICONS: Record<StatusKind, LucideIcon> = {
  done: CircleCheck,
  doing: CircleDot,
  todo: CircleDashed,
  soon: Clock,
  late: CircleAlert,
  warn: TriangleAlert,
  lock: Lock,
  off: Ban,
  info: Info,
};
