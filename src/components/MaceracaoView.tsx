import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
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
      await concludeMaceracao(uid, m.id, calc.decorridos);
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
      await reopenMaceracao(uid, m.id);
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível reabrir a maceração.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    setBusyId(id);
    try {
      await deleteMaceracao(uid, id);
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
        historico.map((h) => h.id)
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

            const tamPrincipal: 30 | 50 | 100 = m.tamanhosCatalogo.includes(50)
              ? 50
              : m.tamanhosCatalogo[0] || 50;

            return (
              <article
                key={m.id}
                className={`p-5 rounded-xl border flex flex-col justify-between gap-4 transition-colors ${
                  !m.arquivadoHistorico && calc.pronto
                    ? 'border-[#25D366] bg-[#25D366]/[0.04]'
                    : 'border-[#333333] bg-[#151515]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono text-[#999999]">
                        {m.numeroLote || 'LOTE'} · Inspirado em {m.insp} · {m.concentracao}%
                        {m.casaEssencia ? ` · ${m.casaEssencia}` : ''}
                      </p>
                      <h2 className="font-serif text-2xl font-bold text-[#f5d97a] mt-0.5">
                        {m.nome || m.essenciaNome || m.insp || m.numeroLote || 'Sem nome'}
                      </h2>
                      <p className="text-xs text-[#bbbbbb] mt-0.5">
                        {m.baseNome || m.baseId}
                        {m.resultado === 'aprovado' && (
                          <span className="text-[#25D366] font-semibold"> · Aprovado</span>
                        )}
                        {m.resultado === 'reprovado' && (
                          <span className="text-[#ff9800] font-semibold"> · Em ajuste</span>
                        )}
                      </p>
                    </div>
                    {m.notaMedia > 0 && (
                      <div className="text-right shrink-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#888888] block">
                          Nota
                        </span>
                        <span className="font-mono text-sm font-bold text-[#f5d97a]">
                          {m.notaMedia.toFixed(1)}/10
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 4-column telemetry grid matching painel.html .mac-info */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#2a2a2a] text-xs">
                    <div className="p-2 rounded-lg border border-[#2a2a2a] bg-[#111111]">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                        Progresso
                      </span>
                      <span
                        className={`font-serif text-base font-bold tabular-nums ${
                          m.arquivadoHistorico || calc.pronto
                            ? 'text-[#25D366]'
                            : 'text-[#ff9800]'
                        }`}
                      >
                        {m.arquivadoHistorico
                          ? `${m.diasMaceradosFinal ?? calc.decorridos}d`
                          : `${calc.decorridos}/${m.diasTotais}d`}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-[#2a2a2a] bg-[#111111]">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                        Previsão
                      </span>
                      <span className="font-serif text-base font-bold text-[#f5d97a] tabular-nums">
                        {dataFim.formatted}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-[#2a2a2a] bg-[#111111]">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                        Rendimento
                      </span>
                      <span className="font-serif text-base font-bold text-[#f5d97a] tabular-nums">
                        {custo.custoLote ? `${formatVolumeMl(custo.custoLote.volumeMl)}ml` : '—'}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg border border-[#2a2a2a] bg-[#111111]">
                      <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                        Custo {tamPrincipal}ml
                      </span>
                      <span className="font-serif text-base font-bold text-[#25D366] tabular-nums">
                        {custo.tamanhos[tamPrincipal].total > 0
                          ? formatCurrency(custo.tamanhos[tamPrincipal].total)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="h-2.5 rounded-full bg-[#111111] border border-[#2a2a2a] overflow-hidden">
                      <div
                        className={`h-full transition-all rounded-full ${
                          m.arquivadoHistorico || calc.pronto
                            ? 'bg-gradient-to-r from-[#25D366] to-[#4caf50]'
                            : 'bg-gradient-to-r from-[#ff9800] to-[#ffc107]'
                        }`}
                        style={{ width: `${m.arquivadoHistorico ? 100 : calc.pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#cccccc]">{situacao}</p>
                  </div>

                  {/* Ready banner */}
                  {!m.arquivadoHistorico && calc.pronto && (
                    <div className="p-3 rounded-lg border border-[#25D366] bg-[#25D366]/10 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#25D366]">
                        Meta atingida! Pronto para envase ou histórico.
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
                <div className="pt-3 border-t border-[#2a2a2a] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenFicha(m)}
                      className="px-3 py-1.5 rounded-lg border border-[#4a90e2] bg-[#4a90e2]/15 text-[#7bb4f5] text-xs font-bold hover:bg-[#4a90e2] hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Ficha Técnica
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMaceracao(m)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#c9a227] bg-[#c9a227]/15 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateMaceracao(m)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#9c27b0] bg-[#9c27b0]/15 text-xs font-bold text-[#ce93d8] hover:bg-[#9c27b0] hover:text-white cursor-pointer transition-colors"
                    >
                      Duplicar
                    </button>
                    {m.arquivadoHistorico && (
                      <button
                        type="button"
                        onClick={() => handleReopen(m)}
                        disabled={busyId === m.id}
                        className="px-2.5 py-1.5 rounded-lg border border-[#25D366] bg-[#25D366]/15 text-xs font-bold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reabrir
                      </button>
                    )}
                  </div>

                  {confirmDeleteId === m.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        disabled={busyId === m.id}
                        className="px-2.5 py-1 rounded bg-[#c94a4a] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Sim, excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded border border-[#444444] text-[#cccccc] text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="p-1.5 text-[#888888] hover:text-[#ff6b6b] cursor-pointer"
                      aria-label={`Excluir ${m.nome || m.insp || m.numeroLote}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
