import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown, ChevronRight, CircleCheck, type LucideIcon } from "lucide-react";
import { QUEUE_FILTERS, QUEUE_VISIBLE, type QueueFilter, type QueueKind, type QueueRow } from "@/lib/work-queue-core";
import { Segmented, StatusBadge } from "@/components/ui";
import { buttonCls } from "@/components/form-styles";
import { AREA_ICONS, PART_ICONS } from "@/components/icons";

// O que cada linha resolve: o botão à direita diz a ação, a linha inteira é o link.
const ACTIONS: Record<QueueKind, { label: string; icon: LucideIcon }> = {
  sem_registro: { label: "Registrar aula", icon: PART_ICONS.registro },
  aee: { label: "Ver frequência", icon: PART_ICONS.atendimentos },
  sondagem: { label: "Aplicar sondagem", icon: PART_ICONS.sondagem },
  perfil: { label: "Revisar perfil", icon: PART_ICONS.comoAprende },
  revisao: { label: "Revisar plano", icon: PART_ICONS.plano },
  proposta: { label: "Revisar proposta", icon: PART_ICONS.plano },
  estudo: { label: "Continuar", icon: PART_ICONS.estudoDeCaso },
  evolucao: { label: "Ver evolução", icon: PART_ICONS.evolucao },
  sugestao: { label: "Avaliar", icon: PART_ICONS.atividade },
  cadastro: { label: "Completar", icon: PART_ICONS.resumo },
  pedido: { label: "Responder", icon: AREA_ICONS.privacidade },
  combinado: { label: "Ver combinado", icon: PART_ICONS.reunioes },
  novo: { label: "Abrir ficha", icon: PART_ICONS.resumo },
  aula: { label: "Ver registros", icon: PART_ICONS.registro },
  semana: { label: "Ver registros", icon: PART_ICONS.registro },
  conquista: { label: "Abrir ficha", icon: PART_ICONS.resumo },
  orientacao: { label: "Ver orientação", icon: AREA_ICONS.orientacoes },
};
const NETWORK_ACTION = { label: "Ver no painel", icon: AREA_ICONS.painel };
const NETWORK_REQUESTS = { label: "Ver os pedidos", icon: AREA_ICONS.privacidade };

// Colunas do filtro: com três opções, uma linha; com mais, duas ou três colunas no celular e uma linha quando cabe.
const FILTER_COLUMNS: Record<number, string> = { 3: "grid-cols-3", 4: "grid-cols-2 @min-[23rem]:grid-cols-4", 5: "grid-cols-2 @min-[23rem]:grid-cols-3 @min-[30rem]:grid-cols-5", 6: "grid-cols-2 @min-[23rem]:grid-cols-3 @min-[36rem]:grid-cols-6", 7: "grid-cols-2 @min-[23rem]:grid-cols-4 @min-[44rem]:grid-cols-7" };

export function HomePending({ rows, total, filter, filters }: { rows: QueueRow[]; total: number; filter: QueueFilter | ""; filters: readonly QueueFilter[] }) {
  const href = (key: QueueFilter | "") => (key ? `/?pendencias=${key}` : "/");
  const filterLabel = QUEUE_FILTERS.find((item) => item.key === filter)?.label;
  // Só os tipos que há na lista (e o escolhido, para poder voltar); com um tipo só, não há o que separar.
  const options = QUEUE_FILTERS.filter((item) => filters.includes(item.key) || item.key === filter);
  return (
    <Box
      id="pendencias"
      title="Pendências"
      count={total}
      tools={total && (options.length >= 2 || filter) ? (
        <Segmented
          label="Filtrar pendências"
          even
          className={`w-full ${FILTER_COLUMNS[options.length + 1] ?? "grid-cols-2"} @min-[36rem]:ml-auto @min-[36rem]:w-auto`}
          items={[{ key: "todas", href: href(""), label: "Todas", current: !filter }, ...options.map((item) => ({ key: item.key, href: href(item.key), label: item.label, current: filter === item.key }))]}
        />
      ) : null}
    >
      {rows.length ? <Rows rows={rows} /> : (
        <p className="flex items-center gap-2 px-4 py-5 text-sm text-ink sm:px-5">
          <CircleCheck size={18} aria-hidden className="shrink-0 text-green" />
          {filterLabel ? `Nada pendente em ${filterLabel}.` : "Tudo em dia."}
        </p>
      )}
    </Box>
  );
}

export function HomeNews({ rows }: { rows: QueueRow[] }) {
  if (!rows.length) return null;
  return <Box id="desde-ontem" title="Desde ontem"><Rows rows={rows} /></Box>;
}

function Box({ id, title, count, tools, children }: { id: string; title: string; count?: number; tools?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-titulo`} data-queue={id} className="overflow-hidden rounded-2xl border border-line bg-paper-raised">
      <div className="@container flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2 sm:px-5">
        <h2 id={`${id}-titulo`} className="text-base font-medium text-ink">{title}</h2>
        {count ? <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium tabular-nums text-ink-soft">{count}</span> : null}
        {tools}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: QueueRow[] }) {
  const rest = rows.slice(QUEUE_VISIBLE);
  return (
    <>
      <RowList rows={rows.slice(0, QUEUE_VISIBLE)} />
      {rest.length ? (
        <details className="group border-t border-line">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium text-action-ink focus-visible:outline-offset-[-3px]! sm:px-5 [&::-webkit-details-marker]:hidden">
            <ChevronDown size={16} aria-hidden className="shrink-0 group-open:rotate-180 motion-safe:transition-transform" />
            <span className="group-open:hidden">Mostrar mais {rest.length}</span>
            <span className="hidden group-open:inline">Mostrar menos</span>
          </summary>
          <RowList rows={rest} className="border-t border-line" />
        </details>
      ) : null}
    </>
  );
}

function RowList({ rows, className = "" }: { rows: QueueRow[]; className?: string }) {
  return (
    <ul className={`divide-y divide-line ${className}`}>
      {rows.map((row) => <li key={row.key}><Row row={row} /></li>)}
    </ul>
  );
}

function Row({ row }: { row: QueueRow }) {
  const action = row.count === null ? ACTIONS[row.kind] : row.kind === "pedido" ? NETWORK_REQUESTS : NETWORK_ACTION;
  return (
    <Link
      href={row.href}
      data-queue-kind={row.kind}
      data-crossed={row.crossed ? "" : undefined}
      className={`group grid min-h-16 items-center gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-surface-muted/70 focus-visible:outline-offset-[-3px]! sm:px-5 ${row.badge ? "grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[10.5rem_minmax(0,1fr)_auto]" : "grid-cols-[2.75rem_minmax(0,1fr)_auto]"}`}
    >
      <span className="col-start-1 row-start-1 justify-self-start">
        {row.badge
          ? <StatusBadge kind={row.badge.kind}>{row.badge.label}</StatusBadge>
          : <span className={`font-display text-2xl font-bold leading-none tabular-nums ${row.crossed ? "text-coral" : "text-ink"}`}>{row.count}</span>}
      </span>
      <span className={`min-w-0 ${row.badge ? "col-start-1 row-start-2 sm:col-start-2 sm:row-start-1" : "col-start-2 row-start-1"}`}>
        <span className="block text-sm font-medium leading-snug text-ink">{row.title}</span>
        {row.subject || row.detail ? (
          <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-ink-soft">
            {row.subject ? <span className="text-ink">{row.subject}</span> : null}
            {row.subject && row.detail ? " · " : null}
            {row.detail}
          </span>
        ) : null}
      </span>
      <span className={row.badge ? "col-start-2 row-span-2 row-start-1 sm:col-start-3 sm:row-span-1" : "col-start-3 row-start-1"}>
        <span className={`${buttonCls("quiet", "sm")} whitespace-nowrap max-sm:hidden`}><action.icon size={16} aria-hidden />{action.label}</span>
        <ChevronRight size={18} aria-hidden className="text-ink-soft sm:hidden" />
      </span>
    </Link>
  );
}
