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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#6E5A49] font-medium">
            Maturação & Fichas Técnicas
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#171412] mt-1">
            Maceração
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewMaceracao}
          className="px-4 py-2.5 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Maceração
        </button>
      </div>

      {/* Telemetry KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
          <p className="text-xs text-[#6E5A49]">Em andamento</p>
          <p className="font-serif text-3xl font-semibold text-[#171412] tabular-nums mt-1">
            {ativos.length}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
          <p className="text-xs text-[#6E5A49]">Prontos para concluir</p>
          <p className="font-serif text-3xl font-semibold text-[#3F6A47] tabular-nums mt-1">
            {prontosCount}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
          <p className="text-xs text-[#6E5A49]">Concluídos no histórico</p>
          <p className="font-serif text-3xl font-semibold text-[#171412] tabular-nums mt-1">
            {historico.length}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
          <p className="text-xs text-[#6E5A49]">Aprovados</p>
          <p className="font-serif text-3xl font-semibold text-[#B08D57] tabular-nums mt-1">
            {maceracoes.filter((m) => m.resultado === 'aprovado').length}
          </p>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl border border-[#9E3B33]/30 bg-[#9E3B33]/5 text-xs text-[#7A2720]">
          {actionError}
        </div>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4D8C5] pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ativos')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              subTab === 'ativos'
                ? 'bg-[#171412] text-[#FAF7F2]'
                : 'bg-[#F2ECE1] text-[#5C4332] hover:bg-[#E4D8C5]'
            }`}
          >
            Em Andamento ({ativos.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historico')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              subTab === 'historico'
                ? 'bg-[#171412] text-[#FAF7F2]'
                : 'bg-[#F2ECE1] text-[#5C4332] hover:bg-[#E4D8C5]'
            }`}
          >
            Histórico ({historico.length})
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#8C7A68] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar perfume, lote, casa..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs text-[#171412] focus:outline-none focus:border-[#B08D57]"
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
                    className="px-2.5 py-1.5 rounded-lg bg-[#9E3B33] text-white text-xs font-medium cursor-pointer"
                  >
                    Confirmar limpeza
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearHist(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] bg-white text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearHist(true)}
                  className="px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs text-[#7A2720] hover:bg-[#9E3B33]/5 cursor-pointer"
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
        <div className="py-12 text-center text-xs text-[#6E5A49]">
          Carregando lotes de maceração...
        </div>
      ) : filteredList.length === 0 ? (
        <div className="p-10 rounded-2xl border border-[#E4D8C5] bg-white text-center space-y-3">
          <FlaskConical className="w-8 h-8 text-[#B08D57] mx-auto" />
          <p className="font-serif text-2xl font-semibold text-[#171412]">
            {searchTerm
              ? 'Nenhum lote encontrado para esta busca'
              : subTab === 'ativos'
                ? 'Nenhum perfume em maceração no momento'
                : 'Seu histórico de macerações está vazio'}
          </p>
          <p className="text-xs text-[#6E5A49] max-w-md mx-auto">
            {subTab === 'ativos'
              ? 'Registre um lote informando essência, concentração, base e frascos para acompanhar os dias de descanso e os custos.'
              : 'Lotes concluídos aparecem aqui para consulta de ficha técnica, avaliação e duplicação.'}
          </p>
          {subTab === 'ativos' && !searchTerm && (
            <button
              type="button"
              onClick={onNewMaceracao}
              className="mt-2 px-4 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] cursor-pointer"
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
                className="p-5 rounded-xl border border-[#E4D8C5] bg-white flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top metadata line — clean dot separator, zero pill sandwiches */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-mono text-[#6E5A49]">
                        {m.numeroLote || 'LOTE'} · Inspirado em {m.insp} · {m.concentracao}%
                        {m.casaEssencia ? ` · ${m.casaEssencia}` : ''}
                      </p>
                      <h2 className="font-serif text-2xl font-semibold text-[#171412] mt-0.5">
                        {m.nome}
                      </h2>
                      <p className="text-xs text-[#5C4332] mt-0.5">
                        {m.baseNome || m.baseId}
                        {m.resultado === 'aprovado' && ' · Aprovado'}
                        {m.resultado === 'reprovado' && ' · Em ajuste'}
                      </p>
                    </div>
                    {m.notaMedia > 0 && (
                      <div className="text-right shrink-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#6E5A49] block">
                          Nota
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#B08D57]">
                          {m.notaMedia.toFixed(1)}/10
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 4-column telemetry grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E4D8C5] text-xs">
                    <div>
                      <span className="text-[11px] text-[#6E5A49] block">Progresso</span>
                      <span className="font-mono font-semibold text-[#171412] tabular-nums">
                        {m.arquivadoHistorico
                          ? `${m.diasMaceradosFinal ?? calc.decorridos}d`
                          : `${calc.decorridos}/${m.diasTotais}d`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#6E5A49] block">Previsão</span>
                      <span className="font-mono font-semibold text-[#171412] tabular-nums">
                        {dataFim.formatted}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#6E5A49] block">Rendimento</span>
                      <span className="font-mono font-semibold text-[#171412] tabular-nums">
                        {custo.custoLote ? `${formatVolumeMl(custo.custoLote.volumeMl)}ml` : '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#6E5A49] block">
                        Custo {tamPrincipal}ml
                      </span>
                      <span className="font-mono font-semibold text-[#171412] tabular-nums">
                        {custo.tamanhos[tamPrincipal].total > 0
                          ? formatCurrency(custo.tamanhos[tamPrincipal].total)
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 rounded-full bg-[#F2ECE1] overflow-hidden">
                      <div
                        className={`h-full ${
                          m.arquivadoHistorico || calc.pronto
                            ? 'bg-[#3F6A47]'
                            : 'bg-[#B08D57]'
                        }`}
                        style={{ width: `${m.arquivadoHistorico ? 100 : calc.pct}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#5C4332]">{situacao}</p>
                  </div>

                  {/* Ready banner for active items */}
                  {!m.arquivadoHistorico && calc.pronto && (
                    <div className="p-2.5 rounded-lg border border-[#3F6A47]/30 bg-[#3F6A47]/5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#2E5235]">
                        Meta atingida! Pronto para envase ou histórico.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleConclude(m)}
                        disabled={busyId === m.id}
                        className="px-2.5 py-1 rounded bg-[#3F6A47] text-white text-[11px] font-medium hover:bg-[#315538] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Concluir Lote
                      </button>
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-[#E4D8C5] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenFicha(m)}
                      className="px-3 py-1.5 rounded-lg bg-[#F2ECE1] text-[#171412] text-xs font-medium hover:bg-[#E4D8C5] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Ficha Técnica
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMaceracao(m)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#5C4332] hover:bg-[#FAF7F2] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateMaceracao(m)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#5C4332] hover:bg-[#FAF7F2] cursor-pointer"
                    >
                      Duplicar
                    </button>
                    {m.arquivadoHistorico && (
                      <button
                        type="button"
                        onClick={() => handleReopen(m)}
                        disabled={busyId === m.id}
                        className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#171412] hover:bg-[#FAF7F2] inline-flex items-center gap-1 cursor-pointer"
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
                        className="px-2.5 py-1 rounded bg-[#9E3B33] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Sim, excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded border border-[#D8CBB8] text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="p-1.5 text-[#8C7A68] hover:text-[#9E3B33] cursor-pointer"
                      aria-label={`Excluir ${m.nome}`}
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
