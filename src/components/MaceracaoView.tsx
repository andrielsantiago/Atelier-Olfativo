import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Copy,
  Edit3,
  FileText,
  FlaskConical,
  GitCompare,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Trophy,
  Users,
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
  gerarArquivoIcsMaceracao,
  normalizarTexto,
} from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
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
  onOpenEtiqueta?: (record: MaceracaoRecord) => void;
  onShareCommunity?: (record: MaceracaoRecord) => void;
  sharedCommunityMacIds?: Set<string>;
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
  onOpenEtiqueta,
  onShareCommunity,
  sharedCommunityMacIds,
}) => {
  const [subTab, setSubTab] = useState<'ativos' | 'historico' | 'comparar'>('ativos');
  const [searchTerm, setSearchTerm] = useState('');
  const [compareIds, setCompareIds] = useState<[string, string, string]>(['', '', '']);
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

  const formulaFamilies = useMemo(() => {
    const groups = new Map<string, { label: string; items: MaceracaoRecord[] }>();
    maceracoes.forEach((m) => {
      const label = (m.insp || m.nome || '').trim();
      const key = normalizarTexto(label);
      if (!key || key === 'criacao autoral' || key === 'autoral') return;
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(m);
      } else {
        groups.set(key, { label, items: [m] });
      }
    });
    return Array.from(groups.entries())
      .map(([key, val]) => ({
        key,
        label: val.label,
        items: [...val.items].sort((a, b) =>
          String(a.dataInicio || '').localeCompare(String(b.dataInicio || ''))
        ),
      }))
      .filter((g) => g.items.length >= 2)
      .sort((a, b) => b.items.length - a.items.length);
  }, [maceracoes]);

  const effectiveCompareIds = useMemo<[string, string, string]>(() => {
    const validIds = new Set(maceracoes.map((m) => m.id));
    let [v1, v2, v3] = compareIds;
    if (v1 && !validIds.has(v1)) v1 = '';
    if (v2 && !validIds.has(v2)) v2 = '';
    if (v3 && !validIds.has(v3)) v3 = '';
    if (!v1 && !v2 && maceracoes.length >= 2) {
      const seed = formulaFamilies[0]?.items || maceracoes;
      v1 = seed[0]?.id || '';
      v2 = seed[1]?.id || '';
      v3 = seed[2]?.id || '';
    }
    return [v1, v2, v3];
  }, [compareIds, maceracoes, formulaFamilies]);

  const comparedItems = useMemo(() => {
    const slots = [
      { slot: 'V1', id: effectiveCompareIds[0] },
      { slot: 'V2', id: effectiveCompareIds[1] },
      { slot: 'V3', id: effectiveCompareIds[2] },
    ];
    return slots
      .map((s) => {
        const rec = maceracoes.find((m) => m.id === s.id);
        if (!rec) return null;
        const calc = calcularDiasMac(rec.dataInicio, rec.diasTotais);
        const custo = calcularCustoPerfumeCatalogo(
          {
            baseId: rec.baseId,
            ingredientesCustom: rec.ingredientesCustom,
            concentracao: rec.concentracao,
            essenciaInsumoKey: rec.essenciaInsumoKey,
            essenciaModoCusto: rec.essenciaModoCusto,
            essenciaCustoMl: rec.essenciaCustoMl,
            volumeLote: rec.volumeLote,
            modoCalculoLote: rec.modoCalculoLote,
            essenciaLoteMl: rec.essenciaLoteMl,
            frascosLote: rec.frascosLote,
            absorverSobraCusto: rec.absorverSobraCusto,
            tamanhosCatalogo: rec.tamanhosCatalogo,
            frascosCustom: rec.frascosCustom,
          },
          compras,
          costConfig,
          indice
        );
        const concFrac = Math.max(0, Math.min(1, (parseFloat(String(rec.concentracao).replace(',', '.')) || 0) / 100));
        const custoLiq100 =
          custo.essenciaMl > 0 || custo.baseInfo.custoPorMl > 0
            ? 100 * concFrac * custo.essenciaMl + 100 * (1 - concFrac) * custo.baseInfo.custoPorMl
            : 0;
        return { slot: s.slot, rec, calc, custo, custoLiq100 };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [effectiveCompareIds, maceracoes, compras, costConfig, indice]);

  const compareBest = useMemo(() => {
    if (comparedItems.length < 2) {
      return {
        maxSim: 0,
        maxProj: 0,
        maxFix: 0,
        maxMedia: 0,
        minLiq100: 0,
        min50: 0,
      };
    }
    const maxOf = (fn: (x: (typeof comparedItems)[number]) => number) =>
      Math.max(...comparedItems.map(fn));
    const minPosOf = (fn: (x: (typeof comparedItems)[number]) => number) => {
      const vals = comparedItems.map(fn).filter((v) => v > 0);
      return vals.length > 0 ? Math.min(...vals) : 0;
    };
    return {
      maxSim: maxOf((x) => x.rec.notaSimilaridade || 0),
      maxProj: maxOf((x) => x.rec.notaProjecao || 0),
      maxFix: maxOf((x) => x.rec.notaFixacao || 0),
      maxMedia: maxOf((x) => x.rec.notaMedia || 0),
      minLiq100: minPosOf((x) => x.custoLiq100),
      min50: minPosOf((x) => x.custo.tamanhos[50]?.total || 0),
    };
  }, [comparedItems]);

  const handleDownloadIcs = (m: MaceracaoRecord) => {
    try {
      const ics = gerarArquivoIcsMaceracao(m);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = (m.numeroLote || m.nome || m.insp || 'maceracao')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');
      a.href = url;
      a.download = `lembrete-${slug}.ics`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notifyAppToast('Lembrete de calendário (.ics) baixado!');
    } catch {
      notifyAppToast('Não foi possível gerar o arquivo .ics.', 'error');
    }
  };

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
      notifyAppToast('Maceração concluída e salva no histórico!');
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
      notifyAppToast('Maceração reaberta e salva com sucesso!');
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
      notifyAppToast('Lote excluído.', 'info');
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
      notifyAppToast('Histórico limpo.', 'info');
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível limpar o histórico.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">

      {actionError && (
        <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
          {actionError}
        </div>
      )}

      {/* 3-Column Sub-Tabs + Search */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ativos')}
            className={`min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 flex items-center justify-center gap-1.5 tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
              subTab === 'ativos'
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[0_4px_14px_rgba(201,162,39,0.14)]'
                : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
            }`}
          >
            <span aria-hidden="true">⏳</span>
            <span>Em Andamento ({ativos.length})</span>
            {prontosCount > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded-md bg-[#25D366] text-[#0d0d0d] text-[10px] font-bold">
                {prontosCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('historico')}
            className={`min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 flex items-center justify-center gap-1.5 tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
              subTab === 'historico'
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[0_4px_14px_rgba(201,162,39,0.14)]'
                : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
            }`}
          >
            <span aria-hidden="true">📜</span>
            <span>Histórico ({historico.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('comparar')}
            className={`min-h-[42px] py-2.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 flex items-center justify-center gap-1.5 tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] ${
              subTab === 'comparar'
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[0_4px_14px_rgba(201,162,39,0.14)]'
                : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span>Comparar Versões</span>
          </button>
        </div>

        {subTab !== 'comparar' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoCapitalize="words"
                value={searchTerm}
                onChange={(e) => onTitleCaseChange(e, setSearchTerm)}
                placeholder="Buscar por lote, nome, inspiração, essência, base..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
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
        )}
      </div>

      {/* Comparador de Versões V1 / V2 / V3 */}
      {subTab === 'comparar' ? (
        <div className="space-y-4">
          {maceracoes.length < 2 ? (
            <div className="p-10 rounded-xl border border-[#333333] bg-[#151515] text-center space-y-3">
              <GitCompare className="w-8 h-8 text-[#c9a227] mx-auto" />
              <p className="font-serif text-2xl font-bold text-[#f5d97a]">
                Registre pelo menos 2 lotes para comparar
              </p>
              <p className="text-xs text-[#999999] max-w-md mx-auto">
                Duplique uma maceração mudando a concentração, base ou tempo de descanso e compare lado a lado notas, projeção, fixação e custo unitário.
              </p>
            </div>
          ) : (
            <>
              <div className="p-4 sm:p-5 rounded-xl border border-[#c9a227]/40 bg-[#151515] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-xl font-bold text-[#f5d97a]">
                      Comparador de Versões da Fórmula
                    </h2>
                    <p className="text-xs text-[#999999]">
                      Compare até 3 lotes lado a lado para escolher a melhor versão em notas, desempenho e custo.
                    </p>
                  </div>
                </div>

                {formulaFamilies.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                      Fórmulas com múltiplas versões detectadas
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {formulaFamilies.map((fam) => (
                        <button
                          key={fam.key}
                          type="button"
                          onClick={() =>
                            setCompareIds([
                              fam.items[0]?.id || '',
                              fam.items[1]?.id || '',
                              fam.items[2]?.id || '',
                            ])
                          }
                          className="px-3 py-1.5 rounded-xl border border-[#c9a227]/50 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer transition-all"
                        >
                          {fam.label} ({fam.items.length} versões)
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(['Versão 1 (V1)', 'Versão 2 (V2)', 'Versão 3 (V3 opcional)'] as const).map(
                    (label, idx) => (
                      <div key={label}>
                        <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                          {label}
                        </label>
                        <select
                          value={effectiveCompareIds[idx]}
                          onChange={(e) => {
                            const val = e.target.value;
                            setCompareIds((prev) => {
                              const base =
                                prev[0] || prev[1] || prev[2] ? [...prev] : [...effectiveCompareIds];
                              base[idx] = val;
                              return [base[0] || '', base[1] || '', base[2] || ''];
                            });
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white focus:outline-none focus:border-[#c9a227]"
                        >
                          <option value="">
                            {idx === 2 ? 'Nenhuma (comparar 2 lotes)' : 'Selecionar lote...'}
                          </option>
                          {maceracoes.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.numeroLote || 'LOTE'} · {m.nome || m.insp} ({m.concentracao}%)
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  )}
                </div>
              </div>

              {comparedItems.length < 2 ? (
                <div className="p-6 rounded-xl border border-[#333333] bg-[#151515] text-center text-xs text-[#999999]">
                  Selecione pelo menos 2 lotes acima para visualizar a comparação.
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 gap-4 ${
                    comparedItems.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
                  }`}
                >
                  {comparedItems.map(({ slot, rec, calc, custo, custoLiq100 }) => {
                    const titulo = rec.nome || rec.essenciaNome || rec.insp || rec.numeroLote;
                    const isBestMedia =
                      compareBest.maxMedia > 0 && rec.notaMedia === compareBest.maxMedia;
                    const isBestCost100 =
                      compareBest.minLiq100 > 0 &&
                      Math.abs(custoLiq100 - compareBest.minLiq100) < 0.01;
                    const isBest50 =
                      compareBest.min50 > 0 &&
                      custo.tamanhos[50]?.total > 0 &&
                      Math.abs(custo.tamanhos[50].total - compareBest.min50) < 0.01;

                    return (
                      <article
                        key={`${slot}-${rec.id}`}
                        className={`p-4 sm:p-5 rounded-2xl border bg-[#151515] flex flex-col justify-between gap-4 ${
                          isBestMedia ? 'border-[#c9a227]' : 'border-[#333333]'
                        }`}
                      >
                        <div className="space-y-3.5">
                          <div className="flex items-start justify-between gap-2 border-b border-[#2a2a2a] pb-3">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#c9a227]/45 bg-[#c9a227]/12 text-[10px] font-mono font-bold text-[#f5d97a]">
                                {slot} · {rec.numeroLote || 'LOTE'}
                              </span>
                              <h3 className="font-serif text-xl font-bold text-[#f5d97a] mt-1 break-words">
                                {titulo}
                              </h3>
                              {rec.insp && (
                                <p className="text-xs italic text-[#999999]">
                                  Inspirado em &ldquo;{rec.insp}&rdquo;
                                </p>
                              )}
                            </div>
                            {isBestMedia && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#25D366]/60 bg-[#25D366]/15 text-[10px] font-bold text-[#7ef3a8] shrink-0">
                                <Trophy className="w-3 h-3" />
                                Melhor Nota
                              </span>
                            )}
                          </div>

                          {/* Formula Params */}
                          <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between gap-2 text-[#cccccc]">
                              <span className="text-[#888888]">Concentração</span>
                              <strong className="font-mono text-[#f5d97a]">{rec.concentracao}%</strong>
                            </div>
                            <div className="flex justify-between gap-2 text-[#cccccc]">
                              <span className="text-[#888888]">Base</span>
                              <strong className="text-right truncate max-w-[65%]">
                                {(rec.baseNome || rec.baseId).replace('⭐ ', '')}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-2 text-[#cccccc]">
                              <span className="text-[#888888]">Manipulação</span>
                              <span>{rec.manipulado === 'peso' ? 'Peso (g)' : 'Volume (ml)'}</span>
                            </div>
                            <div className="flex justify-between gap-2 text-[#cccccc]">
                              <span className="text-[#888888]">Início / Tempo</span>
                              <span className="font-mono tabular-nums">
                                {formatPtBrDateUTC(rec.dataInicio)} ·{' '}
                                {rec.arquivadoHistorico
                                  ? `${rec.diasMaceradosFinal ?? calc.decorridos}d`
                                  : `${calc.decorridos}/${rec.diasTotais}d`}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2 text-[#cccccc]">
                              <span className="text-[#888888]">Resultado</span>
                              <span className="font-semibold">
                                {rec.resultado === 'aprovado'
                                  ? '✅ Aprovado'
                                  : rec.resultado === 'reprovado'
                                    ? '❌ Reprovado'
                                    : '⏳ Em Teste'}
                              </span>
                            </div>
                          </div>

                          {/* Scores */}
                          <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-1.5 text-xs font-mono tabular-nums">
                            <p className="font-sans text-[10px] uppercase tracking-wider text-[#aaaaaa] font-bold">
                              Desempenho Olfativo
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              <div className="flex justify-between">
                                <span className="text-[#888888]">Simil.:</span>
                                <strong
                                  className={
                                    compareBest.maxSim > 0 && rec.notaSimilaridade === compareBest.maxSim
                                      ? 'text-[#25D366]'
                                      : 'text-[#eeeeee]'
                                  }
                                >
                                  {rec.notaSimilaridade > 0 ? `${rec.notaSimilaridade}/10` : '—'}
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#888888]">Proj.:</span>
                                <strong
                                  className={
                                    compareBest.maxProj > 0 && rec.notaProjecao === compareBest.maxProj
                                      ? 'text-[#25D366]'
                                      : 'text-[#eeeeee]'
                                  }
                                >
                                  {rec.notaProjecao > 0 ? `${rec.notaProjecao}/10` : '—'}
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#888888]">Fix.:</span>
                                <strong
                                  className={
                                    compareBest.maxFix > 0 && rec.notaFixacao === compareBest.maxFix
                                      ? 'text-[#25D366]'
                                      : 'text-[#eeeeee]'
                                  }
                                >
                                  {rec.notaFixacao > 0 ? `${rec.notaFixacao}/10` : '—'}
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#888888]">Média:</span>
                                <strong
                                  className={
                                    isBestMedia ? 'text-[#f5d97a]' : 'text-[#eeeeee]'
                                  }
                                >
                                  {rec.notaMedia > 0 ? `${rec.notaMedia.toFixed(1)}/10` : '—'}
                                </strong>
                              </div>
                            </div>
                          </div>

                          {/* Costs */}
                          <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-1.5 text-xs font-mono tabular-nums">
                            <p className="font-sans text-[10px] uppercase tracking-wider text-[#aaaaaa] font-bold">
                              Custo Estimado
                            </p>
                            <div className="flex justify-between">
                              <span className="text-[#888888]">Líquido (100ml)</span>
                              <strong className={isBestCost100 ? 'text-[#25D366]' : 'text-[#eeeeee]'}>
                                {custoLiq100 > 0 ? formatCurrency(custoLiq100) : '—'}
                              </strong>
                            </div>
                            {([30, 50, 100] as const).map((t) => {
                              const val = custo.tamanhos[t]?.total || 0;
                              const highlight = t === 50 && isBest50;
                              return (
                                <div key={t} className="flex justify-between">
                                  <span className="text-[#888888]">Frasco {t}ml</span>
                                  <strong className={highlight ? 'text-[#25D366]' : 'text-[#f5d97a]'}>
                                    {val > 0 ? formatCurrency(val) : '—'}
                                  </strong>
                                </div>
                              );
                            })}
                          </div>

                          {(rec.notasOlfativas.length > 0 || rec.feedback) && (
                            <div className="space-y-1 text-xs text-[#bbbbbb]">
                              {rec.notasOlfativas.length > 0 && (
                                <p>
                                  <strong className="text-[#cccccc]">Notas:</strong>{' '}
                                  {rec.notasOlfativas.join(' · ')}
                                </p>
                              )}
                              {rec.feedback && (
                                <p className="line-clamp-3 italic text-[#999999]">
                                  &ldquo;{rec.feedback}&rdquo;
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenFicha(rec)}
                          className="min-h-[40px] w-full px-3 py-2 rounded-xl border border-[#4a90e2]/70 bg-[#4a90e2]/15 text-[#7bb4f5] text-xs font-semibold hover:bg-[#4a90e2] hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Abrir Ficha ({rec.numeroLote || slot})</span>
                        </button>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      ) : loading ? (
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
              className="mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 transition-all duration-150 cursor-pointer"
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
                      <h2 className="font-serif text-lg sm:text-xl font-bold text-[#f5d97a] leading-snug break-words">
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
                        className="px-3.5 py-1.5 rounded-xl bg-[#25D366] text-[#0d0d0d] text-[11px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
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
                        className="px-3 py-1.5 rounded-xl bg-[#c94a4a] text-white text-xs font-semibold cursor-pointer"
                      >
                        Sim, excluir
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1.5 rounded-xl border border-[#444444] text-[#cccccc] text-xs font-medium cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenFicha(m)}
                      className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#4a90e2]/70 bg-[#4a90e2]/15 text-[#7bb4f5] text-xs font-semibold hover:bg-[#4a90e2] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      Ficha
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMaceracao(m)}
                      className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#c9a227]/70 bg-[#c9a227]/15 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      Editar
                    </button>
                    {onOpenEtiqueta && (
                      <button
                        type="button"
                        onClick={() => onOpenEtiqueta(m)}
                        className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#d4af37]/55 bg-[#d4af37]/10 text-xs font-semibold text-[#f5d97a] hover:bg-[#d4af37] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                      >
                        <Tag className="w-3.5 h-3.5 shrink-0" />
                        Etiqueta
                      </button>
                    )}
                    {onShareCommunity && (
                      <button
                        type="button"
                        onClick={() => onShareCommunity(m)}
                        className={`min-h-[42px] px-2.5 py-2 rounded-xl border text-xs font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap ${
                          sharedCommunityMacIds?.has(m.id)
                            ? 'border-[#25D366]/70 bg-[#25D366]/15 text-[#7ef3a8] hover:bg-[#25D366] hover:text-[#0d0d0d]'
                            : 'border-[#c9a227]/60 bg-[#1c1a13] text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        {sharedCommunityMacIds?.has(m.id) ? 'Na Comunidade' : 'Comunidade'}
                      </button>
                    )}
                    {!m.arquivadoHistorico && (
                      <button
                        type="button"
                        onClick={() => handleDownloadIcs(m)}
                        className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#25D366]/60 bg-[#25D366]/10 text-xs font-semibold text-[#7ef3a8] hover:bg-[#25D366] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                      >
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        Agenda .ics
                      </button>
                    )}
                    {m.arquivadoHistorico && (
                      <>
                        <button
                          type="button"
                          onClick={() => onDuplicateMaceracao(m)}
                          className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#9c27b0]/70 bg-[#9c27b0]/15 text-xs font-semibold text-[#ce93d8] hover:bg-[#9c27b0] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          Duplicar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReopen(m)}
                          disabled={busyId === m.id}
                          className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#25D366]/70 bg-[#25D366]/15 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          Reabrir
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(m.id)}
                      className="min-h-[42px] px-2.5 py-2 rounded-xl border border-[#c94a4a]/70 bg-[#c94a4a]/15 text-[#ff6b6b] text-xs font-semibold hover:bg-[#c94a4a] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap"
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
