import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  FileText,
  FlaskConical,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularDiasMac,
  construirIndiceItensInsumo,
  formatCurrency,
  formatPtBrDateUTC,
  formatVolumeMl,
  fraseSituacaoMac,
  normalizarTexto,
} from '../lib/costEngine';
import {
  clearMaceracaoHistorico,
  concludeMaceracao,
  deleteMaceracao,
  reopenMaceracao,
} from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  InsumoCompra,
  MaceracaoRecord,
} from '../types/atelier';

interface MaceracaoViewProps {
  uid: string;
  maceracoes: MaceracaoRecord[];
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  loading: boolean;
  onNewMaceracao: () => void;
  onEditMaceracao: (record: MaceracaoRecord) => void;
  onDuplicateMaceracao: (record: MaceracaoRecord) => void;
  onOpenFicha: (record: MaceracaoRecord) => void;
}

export const MaceracaoView: React.FC<MaceracaoViewProps> = ({
  uid,
  maceracoes,
  compras,
  costConfig,
  loading,
  onNewMaceracao,
  onEditMaceracao,
  onDuplicateMaceracao,
  onOpenFicha,
}) => {
  const [subTab, setSubTab] = useState<'ativos' | 'historico'>('ativos');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearHist, setConfirmClearHist] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const indice = useMemo(
    () => construirIndiceItensInsumo(compras, costConfig),
    [compras, costConfig]
  );

  const ativos = useMemo(
    () => maceracoes.filter((m) => !m.arquivadoHistorico),
    [maceracoes]
  );
  const historico = useMemo(
    () => maceracoes.filter((m) => Boolean(m.arquivadoHistorico)),
    [maceracoes]
  );

  const prontosCount = useMemo(
    () => ativos.filter((m) => calcularDiasMac(m.dataInicio, m.diasTotais).pronto).length,
    [ativos]
  );

  const filteredList = useMemo(() => {
    const source = subTab === 'ativos' ? ativos : historico;
    const q = normalizarTexto(searchTerm);
    if (!q) return source;
    return source.filter((m) => {
      const hay = normalizarTexto(
        `${m.numeroLote} ${m.nome} ${m.insp} ${m.casaEssencia} ${m.baseNome} ${m.notasOlfativas.join(' ')}`
      );
      return hay.includes(q);
    });
  }, [subTab, ativos, historico, searchTerm]);

  const handleConclude = async (m: MaceracaoRecord) => {
    setActionError(null);
    setBusyId(m.id);
    try {
      const calc = calcularDiasMac(m.dataInicio, m.diasTotais);
      await concludeMaceracao(
        uid,
        m.id,
        calc.decorridos,
        m.compartilhada ? m.shareToken : undefined
      );
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível concluir a maceração.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReopen = async (m: MaceracaoRecord) => {
    setActionError(null);
    setBusyId(m.id);
    try {
      await reopenMaceracao(
        uid,
        m.id,
        m.compartilhada ? m.shareToken : undefined
      );
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível reabrir a maceração.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (m: MaceracaoRecord) => {
    setActionError(null);
    setBusyId(m.id);
    try {
      await deleteMaceracao(uid, m.id, m.shareToken);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível excluir o lote.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearHistorico = async () => {
    if (historico.length === 0) return;
    setActionError(null);
    setBusyId('__clear__');
    try {
      await clearMaceracaoHistorico(
        uid,
        historico.map((h) => h.id),
        historico.map((h) => h.shareToken || '').filter(Boolean)
      );
      setConfirmClearHist(false);
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível limpar o histórico.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d4af37]/25 pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
            Maturação & Fichas Técnicas
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#f5d97a] mt-1">
            Perfumes em Maceração
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewMaceracao}
          className="px-5 py-2.5 rounded-full bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold hover:brightness-105 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Maceração
        </button>
      </div>

      {/* Telemetry KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#888888] font-semibold">
            Em andamento
          </p>
          <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
            {ativos.length}
          </p>
        </div>
        <div
          className={`p-4 rounded-xl border bg-[#151515] ${
            prontosCount > 0 ? 'border-[#25D366]/50 bg-[#25D366]/5' : 'border-[#333333]'
          }`}
        >
          <p className="text-[11px] uppercase tracking-wider text-[#888888] font-semibold">
            Prontos para concluir
          </p>
          <p className="font-serif text-3xl font-bold text-[#25D366] tabular-nums mt-1">
            {prontosCount}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#888888] font-semibold">
            Concluídos no histórico
          </p>
          <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
            {historico.length}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#888888] font-semibold">
            Aprovados
          </p>
          <p className="font-serif text-3xl font-bold text-[#ff9800] tabular-nums mt-1">
            {maceracoes.filter((m) => m.resultado === 'aprovado').length}
          </p>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
          {actionError}
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2a2a2a] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ativos')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap ${
              subTab === 'ativos'
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
            }`}
          >
            Em Andamento ({ativos.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historico')}
            className={`px-4 py-2 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap ${
              subTab === 'historico'
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
            }`}
          >
            Histórico ({historico.length})
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar lote, perfume, casa..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
            />
          </div>

          {subTab === 'historico' && historico.length > 0 && (
            <div>
              {confirmClearHist ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearHistorico}
                    disabled={busyId === '__clear__'}
                    className="px-2.5 py-1.5 rounded-lg bg-[#c94a4a] text-white text-xs font-bold cursor-pointer"
                  >
                    Confirmar limpeza
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearHist(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#444444] bg-[#151515] text-xs text-[#cccccc] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearHist(true)}
                  className="px-3 py-2 rounded-lg border border-[#c94a4a]/60 bg-[#151515] text-xs font-semibold text-[#ff6b6b] hover:bg-[#c94a4a]/15 cursor-pointer whitespace-nowrap"
                >
                  Limpar histórico
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#888888]">
          Carregando lotes de maceração...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="p-10 rounded-xl border border-[#333333] bg-[#151515] text-center space-y-3">
          <FlaskConical className="w-8 h-8 text-[#c9a227] mx-auto" />
          <p className="font-serif text-2xl font-bold text-[#f5d97a]">
            {searchTerm
              ? 'Nenhum lote encontrado para esta busca'
              : subTab === 'ativos'
                ? 'Nenhum perfume em maceração no momento'
                : 'Seu histórico de macerações está vazio'}
          </p>
          <p className="text-xs text-[#999999] max-w-md mx-auto">
            {subTab === 'ativos'
              ? 'Registre um lote informando essência, concentração, base e frascos para acompanhar os dias de descanso e os custos.'
              : 'Lotes concluídos aparecem aqui para consulta de ficha técnica, avaliação e duplicação.'}
          </p>
          {subTab === 'ativos' && !searchTerm && (
            <button
              type="button"
              onClick={onNewMaceracao}
              className="mt-2 px-5 py-2.5 rounded-full bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold cursor-pointer"
            >
              Criar primeira maceração
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredList.map((m) => {
            const calc = calcularDiasMac(m.dataInicio, m.diasTotais);
            const dataInicioFormatada = formatPtBrDateUTC(m.dataInicio);
            const dataFim = calcularDataFinalMac(m.dataInicio, m.diasTotais);
            const situacao = fraseSituacaoMac(m, calc);
            const custo = calcularCustoPerfumeCatalogo(
              {
                baseId: m.baseId,
                ingredientesCustom: m.ingredientesCustom,
                concentracao: m.concentracao,
                essenciaInsumoKey: m.essenciaInsumoKey,
                essenciaModoCusto: m.essenciaModoCusto,
                essenciaCustoMl: m.essenciaCustoMl,
                volumeLote: m.volumeLote,
                modoCalculoLote: m.modoCalculoLote,
                essenciaLoteMl: m.essenciaLoteMl,
                frascosLote: m.frascosLote,
                absorverSobraCusto: m.absorverSobraCusto,
                tamanhosCatalogo: m.tamanhosCatalogo,
                frascosCustom: m.frascosCustom,
              },
              compras,
              costConfig,
              indice
            );

            const tituloCard =
              m.nome || m.essenciaNome || m.insp || m.numeroLote || 'Sem nome';

            const frascosResumo = m.frascosLote
              ? (['30', '50', '100'] as const)
                  .filter((t) => Number(m.frascosLote?.[t] || 0) > 0)
                  .map((t) => `${m.frascosLote![t]}× ${t}ml`)
                  .join(' · ')
              : '';

            const custoResumo =
              (custo.baseInfo.custoPorMl > 0 || custo.essenciaMl > 0) &&
              m.tamanhosCatalogo.length > 0
                ? `${m.tamanhosCatalogo
                    .map((t) => `${t}ml: ${formatCurrency(custo.tamanhos[t].total)}`)
                    .join(' · ')}${custo.sobraRateadaAtiva ? ' (c/ sobra)' : ''}`
                : '';

            const volumeBadge =
              custo.custoLote && custo.custoLote.volumeMl > 0
                ? `${formatVolumeMl(custo.custoLote.volumeMl)}ml`
                : m.volumeLote;

            const statusBadge = m.arquivadoHistorico
              ? {
                  label: '✅ Concluído',
                  cls: 'border-[#25D366] bg-[#25D366]/15 text-[#25D366]',
                }
              : calc.passouMeta
                ? {
                    label: `🔥 ${calc.decorridos}d (+${calc.excedidos}d extra)`,
                    cls: 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]',
                  }
                : calc.noDiaMeta
                  ? {
                      label: '🎉 Meta atingida hoje!',
                      cls: 'border-[#25D366] bg-[#25D366]/15 text-[#25D366]',
                    }
                  : {
                      label: '⏳ Em maceração',
                      cls: 'border-[#ff9800] bg-[#ff9800]/15 text-[#ff9800]',
                    };

            const box4 = m.arquivadoHistorico
              ? {
                  label: 'Meta Inicial',
                  val: `${m.diasTotais}d`,
                  cls: 'text-[#25D366]',
                }
              : calc.passouMeta
                ? {
                    label: 'Após Meta',
                    val: `+${calc.excedidos}d`,
                    cls: 'text-[#f5d97a]',
                  }
                : calc.noDiaMeta
                  ? {
                      label: 'Status',
                      val: 'Hoje!',
                      cls: 'text-[#25D366]',
                    }
                  : {
                      label: 'Restantes',
                      val: `${calc.restantes}d`,
                      cls: 'text-[#ff9800]',
                    };

            const barraTexto = m.arquivadoHistorico
              ? situacao
              : calc.passouMeta
                ? `Contando: ${calc.decorridos} dias contínuos (meta de ${m.diasTotais}d concluída há ${calc.excedidos} ${calc.excedidos === 1 ? 'dia' : 'dias'})`
                : calc.noDiaMeta
                  ? `${calc.decorridos} de ${m.diasTotais} dias (100% — meta atingida hoje!)`
                  : `${calc.decorridos} de ${m.diasTotais} dias (${calc.pct}%)`;

            const barraPct = m.arquivadoHistorico
              ? 100
              : calc.decorridos > 0
                ? Math.max(calc.pct, 4)
                : 0;

            return (
              <article
                key={m.id}
                className={`p-4 sm:p-5 rounded-2xl border flex flex-col justify-between gap-3.5 transition-colors ${
                  !m.arquivadoHistorico && calc.pronto
                    ? 'border-[#25D366] bg-[#25D366]/[0.04]'
                    : 'border-[#333333] bg-[#151515]'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Header: Title/Inspired + Status Pill */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg sm:text-xl font-extrabold text-[#f5d97a] leading-snug break-words">
                        {tituloCard}
                      </h2>
                      {m.insp && (
                        <p className="text-xs italic text-[#999999] mt-0.5 leading-snug">
                          Inspirado em &ldquo;{m.insp}&rdquo;
                        </p>
                      )}
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full border text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  {/* Metadata Chips Row */}
                  <div className="flex flex-wrap gap-1.5">
                    {m.numeroLote && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#d4af37]/35 bg-[#d4af37]/10 text-[#f5d97a] font-mono text-[11px] font-bold">
                        🏷️ {m.numeroLote}
                      </span>
                    )}
                    {m.casaEssencia && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#f5d97a] text-[11px] font-semibold">
                        🧴 {m.casaEssencia}
                      </span>
                    )}
                    {m.concentracao && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] font-mono text-[11px] font-semibold tabular-nums">
                        💧 {m.concentracao}%
                      </span>
                    )}
                    {volumeBadge && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] font-mono text-[11px] font-semibold tabular-nums">
                        ⚗️ {volumeBadge}
                      </span>
                    )}
                    {m.manipulado === 'peso' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] text-[11px] font-semibold">
                        ⚖️ Peso
                      </span>
                    ) : m.manipulado === 'volume' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] text-[11px] font-semibold">
                        💧 Volume
                      </span>
                    ) : null}
                    {m.genero === 'feminino' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#9c27b0]/45 bg-[#9c27b0]/15 text-[#e1bee7] text-[11px] font-semibold">
                        👩 Feminino
                      </span>
                    )}
                    {m.genero === 'masculino' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#4a90e2]/45 bg-[#4a90e2]/15 text-[#90caf9] text-[11px] font-semibold">
                        👨 Masculino
                      </span>
                    )}
                    {m.genero === 'compartilhado' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#9c27b0]/45 bg-[#9c27b0]/15 text-[#e1bee7] text-[11px] font-semibold">
                        🤝 Compartilhado
                      </span>
                    )}
                    {(m.baseNome || m.baseId) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] text-[11px] font-semibold">
                        🧪 {(m.baseNome || m.baseId).replace('⭐ ', '')}
                      </span>
                    )}
                    {m.tipoOnde === 'site' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#4a90e2]/45 bg-[#4a90e2]/15 text-[#7bb4f5] text-[11px] font-semibold">
                        🌐 Site
                      </span>
                    )}
                    {m.tipoOnde === 'vendedor' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#25D366]/45 bg-[#25D366]/12 text-[#25D366] text-[11px] font-semibold">
                        🤝 {m.nomeVendedor || 'Vendedor'}
                      </span>
                    )}
                    {frascosResumo && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#333333] bg-[#1c1c1c] text-[#dddddd] font-mono text-[11px] font-semibold tabular-nums">
                        🍾 {frascosResumo}
                      </span>
                    )}
                    {custoResumo && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#25D366]/45 bg-[#25D366]/12 text-[#25D366] font-mono text-[11px] font-bold tabular-nums">
                        💰 {custoResumo}
                      </span>
                    )}
                    {m.resultado === 'aprovado' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#25D366]/45 bg-[#25D366]/12 text-[#25D366] text-[11px] font-semibold">
                        ✅ Aprovado
                      </span>
                    )}
                    {m.resultado === 'reprovado' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#c94a4a]/45 bg-[#c94a4a]/15 text-[#ff6b6b] text-[11px] font-semibold">
                        ❌ Reprovado
                      </span>
                    )}
                    {m.notaMedia > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#d4af37]/40 bg-[#d4af37]/10 text-[#f5d97a] font-mono text-[11px] font-semibold tabular-nums">
                        ⭐ {m.notaMedia.toFixed(1)}/10
                      </span>
                    )}
                    {m.compartilhada && m.shareToken && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#4a90e2]/45 bg-[#4a90e2]/15 text-[#7bb4f5] text-[11px] font-semibold">
                        🔗 Link ativo
                      </span>
                    )}
                  </div>

                  {/* 2x2 Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="px-3 py-2.5 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                        Início
                      </span>
                      <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                        {dataInicioFormatada}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                        Data Final
                      </span>
                      <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                        {dataFim.formatted}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                        {m.arquivadoHistorico ? 'Macerado' : 'Decorridos'}
                      </span>
                      <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                        {m.arquivadoHistorico
                          ? `${m.diasMaceradosFinal ?? calc.decorridos}d`
                          : `${calc.decorridos}d`}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                        {box4.label}
                      </span>
                      <span
                        className={`font-serif text-base font-extrabold tabular-nums block mt-1 ${box4.cls}`}
                      >
                        {box4.val}
                      </span>
                    </div>
                  </div>

                  {/* Progress Bar + Centered Caption */}
                  <div className="space-y-2">
                    <div className="h-3 rounded-full bg-[#111111] border border-[#2a2a2a] overflow-hidden">
                      <div
                        className={`h-full transition-all rounded-full ${
                          m.arquivadoHistorico || calc.pronto
                            ? 'bg-gradient-to-r from-[#25D366] to-[#4caf50]'
                            : 'bg-gradient-to-r from-[#ff9800] to-[#ffc107]'
                        }`}
                        style={{ width: `${barraPct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#999999] text-center tabular-nums">
                      {barraTexto}
                    </p>
                  </div>

                  {/* Ready banner */}
                  {!m.arquivadoHistorico && calc.pronto && (
                    <div className="p-3 rounded-xl border border-[#25D366] bg-[#25D366]/10 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#25D366]">
                        Meta atingida! Pronto para concluir no histórico.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleConclude(m)}
                        disabled={busyId === m.id}
                        className="px-3 py-1.5 rounded-full bg-[#25D366] text-[#0d0d0d] text-[11px] font-bold hover:brightness-105 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Concluir Lote
                      </button>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                {confirmDeleteId === m.id ? (
                  <div className="p-2.5 rounded-xl border border-[#c94a4a]/60 bg-[#c94a4a]/10 flex items-center justify-between gap-2">
                    <span className="text-xs text-[#ff6b6b] font-semibold">
                      Excluir este lote?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDelete(m)}
                        disabled={busyId === m.id}
                        className="px-3 py-1.5 rounded-lg bg-[#c94a4a] text-white text-xs font-bold cursor-pointer"
                      >
                        Sim, excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#444444] text-[#cccccc] text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      m.arquivadoHistorico ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenFicha(m)}
                      className="min-h-[42px] px-2 py-2.5 rounded-xl border border-[#4a90e2]/70 bg-[#4a90e2]/15 text-[#7bb4f5] text-xs font-bold hover:bg-[#4a90e2] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      Ficha
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMaceracao(m)}
                      className="min-h-[42px] px-2 py-2.5 rounded-xl border border-[#c9a227]/70 bg-[#c9a227]/15 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      Editar
                    </button>
                    {m.arquivadoHistorico && (
                      <>
                        <button
                          type="button"
                          onClick={() => onDuplicateMaceracao(m)}
                          className="min-h-[42px] px-2 py-2.5 rounded-xl border border-[#9c27b0]/70 bg-[#9c27b0]/15 text-xs font-bold text-[#ce93d8] hover:bg-[#9c27b0] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReopen(m)}
                          disabled={busyId === m.id}
                          className="min-h-[42px] px-2 py-2.5 rounded-xl border border-[#25D366]/70 bg-[#25D366]/15 text-xs font-bold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          Reabrir
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="min-h-[42px] px-2 py-2.5 rounded-xl border border-[#c94a4a]/70 bg-[#c94a4a]/15 text-[#ff6b6b] text-xs font-bold hover:bg-[#c94a4a] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                      aria-label={`Excluir ${tituloCard}`}
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      Excluir
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
