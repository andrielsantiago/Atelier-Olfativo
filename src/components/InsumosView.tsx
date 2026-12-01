import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Receipt,
  Repeat,
  Search,
  Sliders,
  Trash2,
} from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  CATEGORIAS_INSUMO,
  EMBALAGENS_PADRAO_SLOTS,
  calcularCustoBaseMac,
  calcularTotaisCompra,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatPtBrDateUTC,
  garantirConfigCustos,
  gerarCsvInsumos,
  infoCategoriaInsumo,
  listarEmbalagensExtrasInsumos,
  listarTodosIngredientesBaseConhecidos,
  normalizarTexto,
  parseDateUTC,
  parseQuantidadeInsumo,
  resolverCustoEmbalagem,
  resolverCustoEmbalagemExtra,
  resolverCustoIngredienteBase,
  safeExternalUrl,
  textoPagamentoCompra,
} from '../lib/costEngine';
import { deleteInsumoCompra, saveCostConfig } from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  InsumoCategoriaId,
  InsumoCompra,
  MaceracaoRecord,
} from '../types/atelier';

interface InsumosViewProps {
  uid: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  maceracoes: MaceracaoRecord[];
  loading: boolean;
  activeSubTab: 'compras' | 'custos';
  onChangeSubTab: (tab: 'compras' | 'custos') => void;
  onNewCompra: () => void;
  onEditCompra: (c: InsumoCompra) => void;
  onRepeatCompra: (c: InsumoCompra) => void;
}

type PeriodoFiltro = 'todos' | 'mes' | '30d' | '90d' | 'ano';

export const InsumosView: React.FC<InsumosViewProps> = ({
  uid,
  compras,
  costConfig,
  maceracoes,
  loading,
  activeSubTab,
  onChangeSubTab,
  onNewCompra,
  onEditCompra,
  onRepeatCompra,
}) => {
  const [periodo, setPeriodo] = useState<PeriodoFiltro>('todos');
  const [categoriaFiltro, setCategoriaFiltro] = useState<'todas' | InsumoCategoriaId>(
    'todas'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Local editable draft for Custos de Bases & Produção
  const [draftConfig, setDraftConfig] = useState<CostProductionConfig>(() =>
    garantirConfigCustos(costConfig)
  );
  const [dirtyConfig, setDirtyConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (!dirtyConfig) {
      setDraftConfig(garantirConfigCustos(costConfig));
    }
  }, [costConfig, dirtyConfig]);

  // --- Compras & Gastos calculations ---
  const comprasNoPeriodo = useMemo(() => {
    const now = new Date();
    const curYear = now.getUTCFullYear();
    const curMonth = now.getUTCMonth();
    const nowMs = Date.UTC(curYear, curMonth, now.getUTCDate());

    return compras.filter((c) => {
      if (periodo === 'todos') return true;
      const d = parseDateUTC(c.dataCompra);
      if (!d) return false;
      const ms = d.getTime();
      if (periodo === 'mes') {
        return d.getUTCFullYear() === curYear && d.getUTCMonth() === curMonth;
      }
      if (periodo === 'ano') {
        return d.getUTCFullYear() === curYear;
      }
      if (periodo === '30d') return nowMs - ms <= 30 * 86400000;
      if (periodo === '90d') return nowMs - ms <= 90 * 86400000;
      return true;
    });
  }, [compras, periodo]);

  const subtotaisPorCategoria = useMemo(() => {
    const totals: Record<string, number> = {
      essencia: 0,
      base: 0,
      frasco: 0,
      embalagem: 0,
      equipamento: 0,
      outros: 0,
      frete: 0,
    };
    let geral = 0;

    comprasNoPeriodo.forEach((c) => {
      const { itens, frete, desconto, subtotalItens, total } = calcularTotaisCompra(c);
      geral += total;
      const fator = subtotalItens > 0 ? Math.max(0, subtotalItens - desconto) / subtotalItens : 1;
      itens.forEach((it) => {
        const cat = it.categoria || 'outros';
        totals[cat] = (totals[cat] || 0) + Number(it.valor || 0) * fator;
      });
      totals.frete += frete;
    });

    return { totals, geral };
  }, [comprasNoPeriodo]);

  const comprasFiltradas = useMemo(() => {
    const q = normalizarTexto(searchTerm);
    return comprasNoPeriodo.filter((c) => {
      const { itens, frete } = calcularTotaisCompra(c);
      if (categoriaFiltro !== 'todas') {
        if (categoriaFiltro === 'frete') {
          if (frete <= 0) return false;
        } else if (!itens.some((i) => i.categoria === categoriaFiltro)) {
          return false;
        }
      }
      if (!q) return true;
      const hay = normalizarTexto(
        `${c.fornecedor} ${c.obs} ${itens.map((i) => `${i.nome} ${i.quantidade}`).join(' ')}`
      );
      return hay.includes(q);
    });
  }, [comprasNoPeriodo, categoriaFiltro, searchTerm]);

  const maiorCategoriaInfo = useMemo(() => {
    let bestId: InsumoCategoriaId = 'essencia';
    let bestVal = 0;
    CATEGORIAS_INSUMO.forEach((cat) => {
      const val = subtotaisPorCategoria.totals[cat.id] || 0;
      if (val > bestVal) {
        bestVal = val;
        bestId = cat.id;
      }
    });
    return { label: infoCategoriaInsumo(bestId).curto, valor: bestVal };
  }, [subtotaisPorCategoria]);

  const handleExportCsv = () => {
    const csv = gerarCsvInsumos(comprasFiltradas);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atelier-insumos-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDeleteCompra = async (id: string) => {
    setActionError(null);
    setBusyId(id);
    try {
      await deleteInsumoCompra(uid, id);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setActionError(err?.message || 'Erro ao excluir compra.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Custos de Bases & Produção calculations ---
  const indiceDraft = useMemo(
    () => construirIndiceItensInsumo(compras, draftConfig),
    [compras, draftConfig]
  );

  const ingredientesConhecidos = useMemo(
    () => listarTodosIngredientesBaseConhecidos(maceracoes),
    [maceracoes]
  );

  const itensLiquidos = useMemo(
    () => indiceDraft.lista.filter((x) => x.tipo === 'volume' || x.tipo === 'peso'),
    [indiceDraft]
  );

  const itensUnitarios = useMemo(
    () => indiceDraft.lista.filter((x) => x.tipo === 'unidade'),
    [indiceDraft]
  );

  const basesResumo = useMemo(
    () =>
      BASES_MAC.filter((b) => b.id !== 'propria').map((b) => ({
        def: b,
        calc: calcularCustoBaseMac(b.id, draftConfig, indiceDraft, null),
      })),
    [draftConfig, indiceDraft]
  );

  const embalagensExtras = useMemo(() => {
    const usedKeys = new Set<string>();
    EMBALAGENS_PADRAO_SLOTS.forEach((slot) => {
      const res = resolverCustoEmbalagem(slot.key, draftConfig, indiceDraft);
      if (res.itemInfo?.itemKey) usedKeys.add(res.itemInfo.itemKey);
    });
    return listarEmbalagensExtrasInsumos(compras, draftConfig, usedKeys).map((info) =>
      resolverCustoEmbalagemExtra(info, draftConfig)
    );
  }, [compras, draftConfig, indiceDraft]);

  const handleToggleRateio = async (checked: boolean) => {
    const next = { ...draftConfig, ratearFreteDesconto: checked };
    setDraftConfig(next);
    setSavingConfig(true);
    setActionError(null);
    try {
      await saveCostConfig(uid, next);
      setDirtyConfig(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível salvar configuração de rateio.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveCostConfig = async () => {
    setSavingConfig(true);
    setActionError(null);
    try {
      await saveCostConfig(uid, draftConfig);
      setDirtyConfig(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível salvar os custos de produção.');
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#6E5A49] font-medium">
            Notas, Estoque de Preços & Bases
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#171412] mt-1">
            Insumos
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewCompra}
          className="px-4 py-2.5 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Nova Compra
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E4D8C5] pb-3">
        <button
          type="button"
          onClick={() => onChangeSubTab('compras')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeSubTab === 'compras'
              ? 'bg-[#171412] text-[#FAF7F2]'
              : 'bg-[#F2ECE1] text-[#5C4332] hover:bg-[#E4D8C5]'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Compras & Gastos ({compras.length})
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('custos')}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeSubTab === 'custos'
              ? 'bg-[#171412] text-[#FAF7F2]'
              : 'bg-[#F2ECE1] text-[#5C4332] hover:bg-[#E4D8C5]'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Custos de Bases & Produção
        </button>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl border border-[#9E3B33]/30 bg-[#9E3B33]/5 text-xs text-[#7A2720]">
          {actionError}
        </div>
      )}

      {/* SUB-TAB A: COMPRAS & GASTOS */}
      {activeSubTab === 'compras' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
              <p className="text-xs text-[#6E5A49]">Investido no período</p>
              <p className="font-serif text-3xl font-semibold text-[#171412] tabular-nums mt-1">
                {formatCurrency(subtotaisPorCategoria.geral)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
              <p className="text-xs text-[#6E5A49]">Compras registradas</p>
              <p className="font-serif text-3xl font-semibold text-[#171412] tabular-nums mt-1">
                {comprasNoPeriodo.length}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
              <p className="text-xs text-[#6E5A49]">Ticket médio</p>
              <p className="font-serif text-3xl font-semibold text-[#171412] tabular-nums mt-1">
                {comprasNoPeriodo.length > 0
                  ? formatCurrency(
                      subtotaisPorCategoria.geral / comprasNoPeriodo.length
                    )
                  : formatCurrency(0)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white">
              <p className="text-xs text-[#6E5A49]">Maior categoria</p>
              <p className="font-serif text-2xl font-semibold text-[#B08D57] mt-1 truncate">
                {maiorCategoriaInfo.valor > 0 ? maiorCategoriaInfo.label : '—'}
              </p>
            </div>
          </div>

          {/* Filter toolbar */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'todos', label: 'Todo período' },
                    { id: 'mes', label: 'Este mês' },
                    { id: '30d', label: 'Últimos 30d' },
                    { id: '90d', label: '90d' },
                    { id: 'ano', label: 'Este ano' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodo(p.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      periodo === p.id
                        ? 'bg-[#171412] text-[#FAF7F2] border-[#171412]'
                        : 'bg-white text-[#5C4332] border-[#D8CBB8] hover:bg-[#F2ECE1]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-60">
                  <Search className="w-3.5 h-3.5 text-[#8C7A68] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar item ou fornecedor..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs text-[#171412]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={comprasFiltradas.length === 0}
                  className="px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#171412] hover:bg-[#F2ECE1] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>

            {/* Category subtotals strip */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoriaFiltro('todas')}
                className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  categoriaFiltro === 'todas'
                    ? 'bg-[#171412] text-white border-[#171412]'
                    : 'bg-white text-[#5C4332] border-[#E4D8C5]'
                }`}
              >
                Todas · {formatCurrency(subtotaisPorCategoria.geral)}
              </button>
              {CATEGORIAS_INSUMO.map((cat) => {
                const sub = subtotaisPorCategoria.totals[cat.id] || 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoriaFiltro(cat.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono cursor-pointer ${
                      categoriaFiltro === cat.id
                        ? 'bg-[#171412] text-white border-[#171412]'
                        : 'bg-white text-[#5C4332] border-[#E4D8C5]'
                    }`}
                  >
                    {cat.curto} · {formatCurrency(sub)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Purchases list */}
          {loading ? (
            <div className="py-12 text-center text-xs text-[#6E5A49]">
              Carregando compras registradas...
            </div>
          ) : comprasFiltradas.length === 0 ? (
            <div className="p-10 rounded-2xl border border-[#E4D8C5] bg-white text-center space-y-3">
              <Receipt className="w-8 h-8 text-[#B08D57] mx-auto" />
              <p className="font-serif text-2xl font-semibold text-[#171412]">
                Nenhuma compra encontrada
              </p>
              <p className="text-xs text-[#6E5A49] max-w-md mx-auto">
                Cadastre suas notas fiscais de essências, álcool, aditivos, frascos e
                embalagens para calcular automaticamente os custos das bases e simulações.
              </p>
              <button
                type="button"
                onClick={onNewCompra}
                className="px-4 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] cursor-pointer"
              >
                Registrar primeira compra
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {comprasFiltradas.map((c) => {
                const { itens, frete, desconto, subtotalItens, total } =
                  calcularTotaisCompra(c);
                const fator =
                  costConfig.ratearFreteDesconto && subtotalItens > 0
                    ? total / subtotalItens
                    : 1;
                const extLink = safeExternalUrl(c.link);
                const pgtoTexto = textoPagamentoCompra(c);

                return (
                  <article
                    key={c.id}
                    className="p-4 sm:p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono text-[#6E5A49]">
                          {formatPtBrDateUTC(c.dataCompra)}
                          {pgtoTexto ? ` · ${pgtoTexto}` : ''}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          <h2 className="font-serif text-xl font-semibold text-[#171412]">
                            {c.fornecedor}
                          </h2>
                          {extLink && (
                            <a
                              href={extLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-[#B08D57] hover:underline inline-flex items-center gap-0.5"
                            >
                              Link <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[11px] text-[#6E5A49] block">Total</span>
                        <span className="font-mono text-lg font-semibold text-[#171412] tabular-nums">
                          {formatCurrency(total)}
                        </span>
                      </div>
                    </div>

                    {/* Items lines */}
                    <div className="divide-y divide-[#E4D8C5]/70 border-t border-b border-[#E4D8C5] py-1">
                      {itens.map((it, idx) => {
                        const parsed = parseQuantidadeInsumo(it.quantidade, it.categoria);
                        const efetivo = Number(it.valor || 0) * fator;
                        const unitCost =
                          parsed && parsed.qtdBase > 0 && efetivo > 0
                            ? efetivo / parsed.qtdBase
                            : 0;
                        return (
                          <div
                            key={idx}
                            className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-medium text-[#171412]">{it.nome}</span>
                              <span className="text-[#6E5A49] ml-2">
                                {infoCategoriaInsumo(it.categoria).curto}
                                {it.quantidade ? ` · ${it.quantidade}` : ''}
                              </span>
                            </div>
                            <div className="font-mono text-right text-[#171412] tabular-nums">
                              <span>{formatCurrency(it.valor)}</span>
                              {unitCost > 0 && parsed && (
                                <span className="text-[11px] text-[#6E5A49] ml-2">
                                  (
                                  {parsed.tipo === 'unidade'
                                    ? `${formatCurrency(unitCost)}/un`
                                    : formatMlCost(unitCost)}
                                  )
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(frete > 0 || desconto > 0 || c.obs) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E5A49]">
                        <div className="font-mono">
                          {frete > 0 && <span>Frete: {formatCurrency(frete)}</span>}
                          {frete > 0 && desconto > 0 && <span className="mx-2">·</span>}
                          {desconto > 0 && (
                            <span className="text-[#3F6A47]">
                              Desconto: -{formatCurrency(desconto)}
                            </span>
                          )}
                        </div>
                        {c.obs && <span className="italic">{c.obs}</span>}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditCompra(c)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#5C4332] hover:bg-[#FAF7F2] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRepeatCompra(c)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#5C4332] hover:bg-[#FAF7F2] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          Repetir Compra
                        </button>
                      </div>

                      {confirmDeleteId === c.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeleteCompra(c.id)}
                            disabled={busyId === c.id}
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
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="p-1.5 text-[#8C7A68] hover:text-[#9E3B33] cursor-pointer"
                          aria-label={`Excluir compra ${c.fornecedor}`}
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
      )}

      {/* SUB-TAB B: CUSTOS DE BASES & PRODUÇÃO */}
      {activeSubTab === 'custos' && (
        <div className="space-y-6">
          {/* Rateio toggle + Save bar */}
          <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[#171412] cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.ratearFreteDesconto}
                onChange={(e) => handleToggleRateio(e.target.checked)}
                className="accent-[#171412] w-4 h-4"
              />
              <span>
                Ratear frete e desconto proporcionalmente no custo unitário dos itens
              </span>
            </label>

            <div className="flex items-center gap-2">
              {savedToast && (
                <span className="inline-flex items-center gap-1 text-xs text-[#3F6A47] font-medium">
                  <Check className="w-3.5 h-3.5" />
                  Salvo
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveCostConfig}
                disabled={savingConfig || !dirtyConfig}
                className="px-4 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] disabled:opacity-45 cursor-pointer"
              >
                {savingConfig
                  ? 'Salvando...'
                  : dirtyConfig
                    ? 'Salvar Custos'
                    : 'Custos Sincronizados'}
              </button>
            </div>
          </div>

          {/* Base Summary Cards */}
          <section className="space-y-3">
            <h2 className="font-serif text-2xl font-semibold text-[#171412]">
              Custo Atual das Bases
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {basesResumo.map(({ def, calc }) => (
                <div
                  key={def.id}
                  className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-2"
                >
                  <p className="text-xs font-semibold text-[#171412]">{def.nome}</p>
                  <p className="font-mono text-xl font-semibold text-[#171412] tabular-nums">
                    {formatMlCost(calc.custoPorMl)}
                  </p>
                  <p className="text-[11px] font-mono text-[#6E5A49]">
                    100ml: {formatCurrency(calc.custoPor100ml)} · 1L:{' '}
                    {formatCurrency(calc.custoPorLitro)}
                  </p>
                  {calc.faltando > 0 && (
                    <p className="text-[11px] text-[#9E3B33]">
                      {calc.faltando} ingrediente(s) sem preço
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Ingredients Mapping */}
          <section className="p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
            <div>
              <h3 className="font-serif text-xl font-semibold text-[#171412]">
                Ingredientes das Bases (R$/ml)
              </h3>
              <p className="text-xs text-[#6E5A49]">
                Vincule automaticamente a um item comprado ou informe um valor manual por ml.
              </p>
            </div>

            <div className="divide-y divide-[#E4D8C5]">
              {ingredientesConhecidos.map((ing) => {
                const resolved = resolverCustoIngredienteBase(
                  ing.slug,
                  ing.nome,
                  draftConfig,
                  indiceDraft
                );
                const reg = resolved.reg;

                return (
                  <div
                    key={ing.slug}
                    className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                  >
                    <div className="lg:col-span-4">
                      <p className="text-xs font-semibold text-[#171412]">{ing.nome}</p>
                      <p className="text-[11px] font-mono text-[#6E5A49]">
                        {formatMlCost(resolved.custoMl)} · origem:{' '}
                        {resolved.origem === 'auto'
                          ? `Auto (${resolved.itemInfo?.nome || 'insumo'})`
                          : resolved.origem === 'vinculado'
                            ? `Vinculado (${resolved.itemInfo?.nome || 'insumo'})`
                            : resolved.origem === 'manual' || resolved.origem === 'manual-fallback'
                              ? 'Manual'
                              : 'Sem preço'}
                      </p>
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={reg.modo}
                        onChange={(e) => {
                          const modo = e.target.value === 'manual' ? 'manual' : 'auto';
                          setDraftConfig((prev) => ({
                            ...prev,
                            ingredientesBase: {
                              ...prev.ingredientesBase,
                              [ing.slug]: { ...reg, modo },
                            },
                          }));
                          setDirtyConfig(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                      >
                        <option value="auto">Automático / Vínculo</option>
                        <option value="manual">Manual (R$/ml)</option>
                      </select>
                    </div>

                    <div className="lg:col-span-4">
                      {reg.modo === 'auto' ? (
                        <select
                          value={reg.itemKey}
                          onChange={(e) => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              ingredientesBase: {
                                ...prev.ingredientesBase,
                                [ing.slug]: { ...reg, itemKey: e.target.value },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs bg-white"
                        >
                          <option value="">Auto-detectar nas compras</option>
                          {itensLiquidos.map((it) => (
                            <option key={it.itemKey} value={it.itemKey}>
                              {it.nome} ({formatMlCost(it.custoUnit)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <CurrencyInput
                          compact
                          value={reg.custoManualMl}
                          onChange={(val) => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              ingredientesBase: {
                                ...prev.ingredientesBase,
                                [ing.slug]: { ...reg, custoManualMl: val },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                        />
                      )}
                    </div>

                    <div className="lg:col-span-2 text-right font-mono text-xs font-semibold text-[#171412]">
                      {formatMlCost(resolved.custoMl)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Standard Packaging Slots */}
          <section className="p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
            <div>
              <h3 className="font-serif text-xl font-semibold text-[#171412]">
                Frascos & Embalagens Padrão (R$/un)
              </h3>
              <p className="text-xs text-[#6E5A49]">
                Estes valores alimentam o Simulador de Custos e todas as Fichas Técnicas.
              </p>
            </div>

            <div className="divide-y divide-[#E4D8C5]">
              {EMBALAGENS_PADRAO_SLOTS.map((slot) => {
                const resolved = resolverCustoEmbalagem(
                  slot.key,
                  draftConfig,
                  indiceDraft
                );
                const reg = resolved.reg;

                return (
                  <div
                    key={slot.key}
                    className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                  >
                    <div className="lg:col-span-4">
                      <p className="text-xs font-semibold text-[#171412]">{slot.nome}</p>
                      <p className="text-[11px] font-mono text-[#6E5A49]">
                        {formatCurrency(resolved.custoUn)}/un ·{' '}
                        {resolved.origem === 'auto'
                          ? `Auto (${resolved.itemInfo?.nome || 'insumo'})`
                          : resolved.origem === 'vinculado'
                            ? `Vinculado (${resolved.itemInfo?.nome || 'insumo'})`
                            : resolved.origem === 'manual' || resolved.origem === 'manual-fallback'
                              ? 'Manual'
                              : 'Sem preço'}
                      </p>
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        value={reg.modo}
                        onChange={(e) => {
                          const modo = e.target.value === 'manual' ? 'manual' : 'auto';
                          setDraftConfig((prev) => ({
                            ...prev,
                            embalagens: {
                              ...prev.embalagens,
                              [slot.key]: { ...reg, modo },
                            },
                          }));
                          setDirtyConfig(true);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                      >
                        <option value="auto">Automático / Vínculo</option>
                        <option value="manual">Manual (R$/un)</option>
                      </select>
                    </div>

                    <div className="lg:col-span-4">
                      {reg.modo === 'auto' ? (
                        <select
                          value={reg.itemKey}
                          onChange={(e) => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              embalagens: {
                                ...prev.embalagens,
                                [slot.key]: { ...reg, itemKey: e.target.value },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs bg-white"
                        >
                          <option value="">Auto-detectar nas compras</option>
                          {itensUnitarios.map((it) => (
                            <option key={it.itemKey} value={it.itemKey}>
                              {it.nome} ({formatCurrency(it.custoUnit)}/un)
                            </option>
                          ))}
                        </select>
                      ) : (
                        <CurrencyInput
                          compact
                          value={reg.custoManualUn}
                          onChange={(val) => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              embalagens: {
                                ...prev.embalagens,
                                [slot.key]: { ...reg, custoManualUn: val },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                        />
                      )}
                    </div>

                    <div className="lg:col-span-2 text-right font-mono text-xs font-semibold text-[#171412]">
                      {formatCurrency(resolved.custoUn)}/un
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Extra Packaging Items */}
          {embalagensExtras.length > 0 && (
            <section className="p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#171412]">
                  Embalagens Extras (Fitas, Lacres, Cartões, Amostras)
                </h3>
                <p className="text-xs text-[#6E5A49]">
                  Ative os itens adicionais que devem compor o custo de cada perfume envasado.
                </p>
              </div>

              <div className="divide-y divide-[#E4D8C5]">
                {embalagensExtras.map((ex) => {
                  const reg = ex.reg;
                  return (
                    <div
                      key={ex.itemKey}
                      className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                    >
                      <div className="lg:col-span-5 flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={ex.ativo}
                          onChange={(e) => {
                            setDraftConfig((prev) => ({
                              ...prev,
                              embalagensExtras: {
                                ...prev.embalagensExtras,
                                [ex.itemKey]: { ...reg, ativo: e.target.checked },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                          className="accent-[#171412] w-4 h-4"
                        />
                        <div>
                          <p className="text-xs font-semibold text-[#171412]">{ex.nome}</p>
                          <p className="text-[11px] font-mono text-[#6E5A49]">
                            {ex.itemInfo.quantidade || 'sem qtd'} · {formatCurrency(ex.custoUn)}/un
                          </p>
                        </div>
                      </div>

                      <div className="lg:col-span-3">
                        <select
                          value={reg.modo}
                          onChange={(e) => {
                            const modo = e.target.value === 'manual' ? 'manual' : 'auto';
                            setDraftConfig((prev) => ({
                              ...prev,
                              embalagensExtras: {
                                ...prev.embalagensExtras,
                                [ex.itemKey]: { ...reg, modo },
                              },
                            }));
                            setDirtyConfig(true);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                        >
                          <option value="auto">Auto da compra</option>
                          <option value="manual">Manual (R$/un)</option>
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        {reg.modo === 'manual' && (
                          <CurrencyInput
                            compact
                            value={reg.custoManualUn}
                            onChange={(val) => {
                              setDraftConfig((prev) => ({
                                ...prev,
                                embalagensExtras: {
                                  ...prev.embalagensExtras,
                                  [ex.itemKey]: { ...reg, custoManualUn: val },
                                },
                              }));
                              setDirtyConfig(true);
                            }}
                          />
                        )}
                      </div>

                      <div className="lg:col-span-2 text-right font-mono text-xs font-semibold text-[#171412]">
                        {ex.ativo ? formatCurrency(ex.custoUn) : 'Inativo'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
