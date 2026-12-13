import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Receipt,
  Repeat,
  Search,
  Sliders,
  Trash2,
  XCircle,
} from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  CATEGORIAS_INSUMO,
  EMBALAGENS_PADRAO_SLOTS,
  calcularCustoBaseMac,
  calcularEstoqueInsumos,
  calcularTotaisCompra,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatPtBrDateUTC,
  formatUnitCost,
  formatVolumeMl,
  garantirConfigCustos,
  gerarCsvInsumos,
  infoCategoriaInsumo,
  listarEmbalagensExtrasInsumos,
  listarTodosIngredientesBaseConhecidos,
  normalizarTexto,
  parseDateUTC,
  parseDecimalInput,
  parseQuantidadeInsumo,
  resolverCustoEmbalagem,
  resolverCustoEmbalagemExtra,
  resolverCustoIngredienteBase,
  safeExternalUrl,
  sanitizeDecimalInput,
  textoPagamentoCompra,
} from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import { deleteInsumoCompra, saveCostConfig } from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  InsumoCategoriaId,
  InsumoCompra,
  MaceracaoRecord,
  StockItemSummary,
} from '../types/atelier';

interface InsumosViewProps {
  uid: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  maceracoes: MaceracaoRecord[];
  loading: boolean;
  activeSubTab: 'compras' | 'estoque' | 'custos';
  onChangeSubTab: (tab: 'compras' | 'estoque' | 'custos') => void;
  focusCustosTarget?: { key: string; label?: string; seq: number } | null;
  onNewCompra: () => void;
  onEditCompra: (c: InsumoCompra) => void;
  onRepeatCompra: (c: InsumoCompra) => void;
}

type PeriodoFiltro = 'todos' | 'mes' | '30d' | '90d' | 'ano';
type StockFilter = 'todos' | 'alertas' | InsumoCategoriaId;

export const InsumosView: React.FC<InsumosViewProps> = ({
  uid,
  compras,
  costConfig,
  maceracoes,
  loading,
  activeSubTab,
  onChangeSubTab,
  focusCustosTarget,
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

  const [stockFilter, setStockFilter] = useState<StockFilter>('todos');
  const [stockSearch, setStockSearch] = useState('');
  const [editingStockKey, setEditingStockKey] = useState<string | null>(null);
  const [stockMinInput, setStockMinInput] = useState('');
  const [stockAdjSign, setStockAdjSign] = useState<'+' | '-'>('+');
  const [stockAdjMagInput, setStockAdjMagInput] = useState('0');
  const [savingStock, setSavingStock] = useState(false);

  const [draftConfig, setDraftConfig] = useState<CostProductionConfig>(() =>
    garantirConfigCustos(costConfig)
  );
  const [dirtyConfig, setDirtyConfig] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [highlightedCustosKey, setHighlightedCustosKey] = useState<string | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastHandledCustosSeqRef = useRef<number>(0);

  useEffect(() => {
    if (!dirtyConfig) {
      setDraftConfig(garantirConfigCustos(costConfig));
    }
  }, [costConfig, dirtyConfig]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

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
    a.download = `macerapro-insumos-${new Date().toISOString().slice(0, 10)}.csv`;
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
      notifyAppToast('Compra excluída.', 'info');
    } catch (err: any) {
      setActionError(err?.message || 'Erro ao excluir compra.');
    } finally {
      setBusyId(null);
    }
  };

  const indiceDraft = useMemo(
    () => construirIndiceItensInsumo(compras, draftConfig),
    [compras, draftConfig]
  );

  const ingredientesConhecidos = useMemo(() => {
    const base = listarTodosIngredientesBaseConhecidos(maceracoes);
    const knownSlugs = new Set(base.map((item) => item.slug));
    const targetSlug =
      focusCustosTarget?.key?.startsWith('ing:') ? focusCustosTarget.key.slice(4) : '';
    const extraSlugs = new Set([
      ...Object.keys(draftConfig.ingredientesBase || {}),
      ...(targetSlug ? [targetSlug] : []),
    ]);
    extraSlugs.forEach((slug) => {
      if (!slug || knownSlugs.has(slug)) return;
      knownSlugs.add(slug);
      const label =
        slug === targetSlug && focusCustosTarget?.label
          ? focusCustosTarget.label
          : slug
              .split('-')
              .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ''))
              .join(' ');
      base.push({
        slug,
        nome: label,
        keywords: [[normalizarTexto(label)]],
        custom: true,
      });
    });
    return base;
  }, [maceracoes, draftConfig.ingredientesBase, focusCustosTarget]);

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
      notifyAppToast('Configuração de rateio salva com sucesso!');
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
      notifyAppToast('Custos de produção salvos com sucesso!');
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível salvar os custos de produção.');
    } finally {
      setSavingConfig(false);
    }
  };

  const jumpToCustosItem = useCallback(
    (targetKey: string) => {
      if (!targetKey) return;

      if (targetKey.startsWith('ing:')) {
        const slug = targetKey.slice(4);
        const curReg = draftConfig.ingredientesBase[slug] || {
          itemKey: '',
          custoManualMl: 0,
          modo: 'auto' as const,
        };
        const resolved = resolverCustoIngredienteBase(slug, slug, draftConfig, indiceDraft);
        if (resolved.custoMl <= 0 && curReg.modo !== 'manual') {
          setDraftConfig((prev) => ({
            ...prev,
            ingredientesBase: {
              ...prev.ingredientesBase,
              [slug]: { ...curReg, modo: 'manual' },
            },
          }));
          setDirtyConfig(true);
        }
      } else if (targetKey.startsWith('emb:')) {
        const slotKey = targetKey.slice(4) as
          | 'frasco30'
          | 'frasco50'
          | 'frasco100'
          | 'caixa'
          | 'etiqueta'
          | 'sacola';
        const curReg = draftConfig.embalagens[slotKey] || {
          itemKey: '',
          custoManualUn: 0,
          modo: 'auto' as const,
        };
        const resolved = resolverCustoEmbalagem(slotKey, draftConfig, indiceDraft);
        if (resolved.custoUn <= 0 && curReg.modo !== 'manual') {
          setDraftConfig((prev) => ({
            ...prev,
            embalagens: {
              ...prev.embalagens,
              [slotKey]: { ...curReg, modo: 'manual' },
            },
          }));
          setDirtyConfig(true);
        }
      }

      setHighlightedCustosKey(targetKey);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedCustosKey(null);
      }, 3600);

      setTimeout(() => {
        const rowEl = document.querySelector(
          `[data-custos-target="${targetKey}"]`
        ) as HTMLElement | null;
        if (!rowEl) return;
        rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const priceInput = rowEl.querySelector(
          'input[inputmode="decimal"]'
        ) as HTMLInputElement | null;
        if (priceInput) {
          priceInput.focus({ preventScroll: true });
          priceInput.select();
        }
      }, 80);
    },
    [draftConfig, indiceDraft]
  );

  useEffect(() => {
    if (activeSubTab !== 'custos' || !focusCustosTarget) return;
    if (focusCustosTarget.seq === lastHandledCustosSeqRef.current) return;
    lastHandledCustosSeqRef.current = focusCustosTarget.seq;
    jumpToCustosItem(focusCustosTarget.key);
  }, [activeSubTab, focusCustosTarget, jumpToCustosItem]);

  const stockSummary = useMemo(
    () => calcularEstoqueInsumos(compras, maceracoes, draftConfig),
    [compras, maceracoes, draftConfig]
  );

  const stockFilteredItens = useMemo(() => {
    const q = normalizarTexto(stockSearch);
    return stockSummary.itens.filter((item) => {
      if (stockFilter === 'alertas') {
        if (item.status !== 'baixo' && item.status !== 'esgotado') return false;
      } else if (stockFilter !== 'todos') {
        if (item.categoria !== stockFilter) return false;
      }
      if (!q) return true;
      const hay = normalizarTexto(
        `${item.nome} ${item.ultimoFornecedor} ${infoCategoriaInsumo(item.categoria).curto}`
      );
      return hay.includes(q);
    });
  }, [stockSummary.itens, stockFilter, stockSearch]);

  const handleOpenStockEdit = (item: StockItemSummary) => {
    setEditingStockKey(item.itemKey);
    setStockMinInput(String(item.minimo).replace('.', ','));
    setStockAdjSign(item.ajusteManual < 0 ? '-' : '+');
    setStockAdjMagInput(String(Math.abs(item.ajusteManual)).replace('.', ','));
  };

  const handleSaveStockItem = async (item: StockItemSummary) => {
    setSavingStock(true);
    setActionError(null);
    const minVal = Math.max(0, Number(parseDecimalInput(stockMinInput).toFixed(2)));
    const adjMag = Math.max(0, Number(parseDecimalInput(stockAdjMagInput).toFixed(2)));
    const adjVal = stockAdjSign === '-' ? -adjMag : adjMag;

    const nextMinimos = { ...(draftConfig.estoqueMinimos || {}) };
    nextMinimos[item.itemKey] = minVal;

    const nextAjustes = { ...(draftConfig.estoqueAjustes || {}) };
    if (Math.abs(adjVal) < 0.001) {
      delete nextAjustes[item.itemKey];
    } else {
      nextAjustes[item.itemKey] = adjVal;
    }

    const nextConfig: CostProductionConfig = {
      ...draftConfig,
      estoqueMinimos: nextMinimos,
      estoqueAjustes: nextAjustes,
    };

    try {
      await saveCostConfig(uid, nextConfig);
      setDraftConfig(nextConfig);
      setDirtyConfig(false);
      setEditingStockKey(null);
      notifyAppToast('Ajuste de estoque salvo com sucesso!');
    } catch (err: any) {
      setActionError(err?.message || 'Não foi possível salvar ajuste de estoque.');
    } finally {
      setSavingStock(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d4af37]/25 pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
            Notas, Estoque de Preços & Bases
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#f5d97a] mt-1">
            Insumos & Custos
          </h1>
        </div>
        <button
          type="button"
          onClick={onNewCompra}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Compra
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#2a2a2a] pb-3">
        <button
          type="button"
          onClick={() => onChangeSubTab('compras')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 ${
            activeSubTab === 'compras'
              ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          Compras & Gastos ({compras.length})
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('estoque')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 ${
            activeSubTab === 'estoque'
              ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
          }`}
        >
          <Boxes className="w-3.5 h-3.5" />
          <span>Estoque & Reposição</span>
          {stockSummary.alertCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#ff9800] text-[#0d0d0d] text-[10px] font-bold tabular-nums">
              {stockSummary.alertCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onChangeSubTab('custos')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 ${
            activeSubTab === 'custos'
              ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
              : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:text-white'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Custos de Bases & Produção
        </button>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
          {actionError}
        </div>
      )}

      {/* SUB-TAB A: COMPRAS & GASTOS */}
      {activeSubTab === 'compras' && (
        <div className="space-y-5">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-gradient-to-br from-[#c9a227]/10 to-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Investido no período
              </p>
              <p className="font-serif text-3xl font-bold text-[#25D366] tabular-nums mt-1">
                {formatCurrency(subtotaisPorCategoria.geral)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Compras registradas
              </p>
              <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
                {comprasNoPeriodo.length}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Ticket médio
              </p>
              <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
                {comprasNoPeriodo.length > 0
                  ? formatCurrency(
                      subtotaisPorCategoria.geral / comprasNoPeriodo.length
                    )
                  : formatCurrency(0)}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Maior categoria
              </p>
              <p className="font-serif text-2xl font-bold text-[#ff9800] mt-1 truncate">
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
                    className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                      periodo === p.id
                        ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                        : 'bg-[#151515] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoCapitalize="words"
                    value={searchTerm}
                    onChange={(e) => onTitleCaseChange(e, setSearchTerm)}
                    placeholder="Buscar item ou fornecedor..."
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={comprasFiltradas.length === 0}
                  className="px-3.5 py-2 rounded-xl border border-[#4a90e2] bg-[#4a90e2]/10 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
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
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                  categoriaFiltro === 'todas'
                    ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                    : 'bg-[#151515] text-[#aaaaaa] border-[#333333] hover:text-white'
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
                    className={`px-3 py-1.5 rounded-xl border text-xs font-mono tabular-nums cursor-pointer transition-all duration-150 ${
                      categoriaFiltro === cat.id
                        ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227] font-bold'
                        : 'bg-[#151515] text-[#aaaaaa] border-[#333333] hover:text-white'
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
            <div className="py-12 text-center text-xs text-[#888888]">
              Carregando compras registradas...
            </div>
          ) : comprasFiltradas.length === 0 ? (
            <div className="p-10 rounded-xl border border-[#333333] bg-[#151515] text-center space-y-3">
              <Receipt className="w-8 h-8 text-[#c9a227] mx-auto" />
              <p className="font-serif text-2xl font-bold text-[#f5d97a]">
                Nenhuma compra encontrada
              </p>
              <p className="text-xs text-[#999999] max-w-md mx-auto">
                Cadastre suas notas fiscais de essências, álcool, aditivos, frascos e
                embalagens para calcular automaticamente os custos das bases e simulações.
              </p>
              <button
                type="button"
                onClick={onNewCompra}
                className="mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 transition-all duration-150 cursor-pointer"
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
                const cleanWhatsapp = String(c.whatsapp || '').replace(/\D/g, '');
                const pgtoTexto = textoPagamentoCompra(c);

                return (
                  <article
                    key={c.id}
                    className="p-4 sm:p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-mono text-[#999999]">
                          {formatPtBrDateUTC(c.dataCompra)}
                          {pgtoTexto ? ` · ${pgtoTexto}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                          <h2 className="font-serif text-xl font-bold text-[#f5d97a]">
                            {c.fornecedor}
                          </h2>
                          {extLink && (
                            <a
                              href={extLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-[#7bb4f5] hover:underline inline-flex items-center gap-0.5"
                            >
                              Site <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {cleanWhatsapp && (
                            <a
                              href={`https://wa.me/${cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-[#25D366] hover:underline inline-flex items-center gap-0.5"
                            >
                              WhatsApp <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                          Total
                        </span>
                        <span className="font-mono text-lg font-bold text-[#25D366] tabular-nums">
                          {formatCurrency(total)}
                        </span>
                      </div>
                    </div>

                    {/* Items lines */}
                    <div className="divide-y divide-[#2a2a2a] border-t border-b border-[#2a2a2a] py-1">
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
                            className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-semibold text-[#eeeeee]">{it.nome}</span>
                              <span className="text-[#999999] ml-2">
                                {infoCategoriaInsumo(it.categoria).curto}
                                {it.quantidade ? ` · ${it.quantidade}` : ''}
                              </span>
                            </div>
                            <div className="font-mono text-right text-[#f5d97a] tabular-nums">
                              <span>{formatCurrency(it.valor)}</span>
                              {unitCost > 0 && parsed && (
                                <span className="text-[11px] text-[#999999] ml-2">
                                  ({formatUnitCost(unitCost, parsed.unidade)})
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(frete > 0 || desconto > 0 || c.obs) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#999999]">
                        <div className="font-mono tabular-nums">
                          {frete > 0 && <span>Frete: {formatCurrency(frete)}</span>}
                          {frete > 0 && desconto > 0 && <span className="mx-2">·</span>}
                          {desconto > 0 && (
                            <span className="text-[#25D366]">
                              Desconto: -{formatCurrency(desconto)}
                            </span>
                          )}
                        </div>
                        {c.obs && <span className="italic text-[#aaaaaa]">{c.obs}</span>}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditCompra(c)}
                          className="px-3.5 py-2 rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRepeatCompra(c)}
                          className="px-3.5 py-2 rounded-xl border border-[#4a90e2] bg-[#4a90e2]/15 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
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
                            className="px-2.5 py-1 rounded bg-[#c94a4a] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Sim, excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-[#444444] text-[11px] text-[#cccccc] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(c.id)}
                          className="p-1.5 text-[#888888] hover:text-[#ff6b6b] cursor-pointer"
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

      {/* SUB-TAB B: ESTOQUE & REPOSIÇÃO */}
      {activeSubTab === 'estoque' && (
        <div className="space-y-5">
          {/* Stock KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-gradient-to-br from-[#c9a227]/10 to-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Itens Monitorados
              </p>
              <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
                {stockSummary.totalMonitorados}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#25D366]/40 bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Estoque OK
              </p>
              <p className="font-serif text-3xl font-bold text-[#25D366] tabular-nums mt-1">
                {stockSummary.okCount}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#ff9800]/50 bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Estoque Baixo
              </p>
              <p className="font-serif text-3xl font-bold text-[#ff9800] tabular-nums mt-1">
                {stockSummary.baixoCount}
              </p>
            </div>
            <div className="p-4 rounded-xl border border-[#c94a4a]/50 bg-[#151515]">
              <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                Esgotados
              </p>
              <p className="font-serif text-3xl font-bold text-[#ff6b6b] tabular-nums mt-1">
                {stockSummary.esgotadoCount}
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-[#2c2c2c] bg-[#111111] text-xs text-[#bbbbbb] leading-relaxed">
            O saldo é calculado automaticamente somando todas as suas <strong className="text-[#f5d97a]">Compras</strong> e descontando o consumo de essência, ingredientes de base, frascos e embalagens de cada <strong className="text-[#f5d97a]">Maceração</strong>. Use <strong className="text-white">Ajustar</strong> para calibrar perdas ou saldo inicial.
          </div>

          {/* Filters + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  {
                    id: 'alertas',
                    label: `Em Alerta (${stockSummary.alertCount})`,
                  },
                  { id: 'essencia', label: 'Essências' },
                  { id: 'base', label: 'Álcool & Bases' },
                  { id: 'frasco', label: 'Frascos' },
                  { id: 'embalagem', label: 'Embalagens' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStockFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                    stockFilter === f.id
                      ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227]'
                      : 'bg-[#151515] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoCapitalize="words"
                value={stockSearch}
                onChange={(e) => onTitleCaseChange(e, setStockSearch)}
                placeholder="Buscar insumo no estoque..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
              />
            </div>
          </div>

          {/* Stock Items List */}
          {stockFilteredItens.length === 0 ? (
            <div className="p-10 rounded-xl border border-[#333333] bg-[#151515] text-center space-y-3">
              <Boxes className="w-8 h-8 text-[#c9a227] mx-auto" />
              <p className="font-serif text-2xl font-bold text-[#f5d97a]">
                {stockSummary.itens.length === 0
                  ? 'Nenhum insumo em estoque ainda'
                  : 'Nenhum item encontrado com este filtro'}
              </p>
              <p className="text-xs text-[#999999] max-w-md mx-auto">
                {stockSummary.itens.length === 0
                  ? 'Cadastre suas compras de essências, álcool, aditivos, frascos e embalagens para acompanhar automaticamente o saldo e alertas de reposição.'
                  : 'Limpe a busca ou altere o filtro de categoria para visualizar outros insumos.'}
              </p>
              {stockSummary.itens.length === 0 && (
                <button
                  type="button"
                  onClick={onNewCompra}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 transition-all duration-150 cursor-pointer"
                >
                  Registrar Compra
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {stockFilteredItens.map((item) => {
                const isEditing = editingStockKey === item.itemKey;
                const badge =
                  item.status === 'esgotado'
                    ? {
                        label: 'Esgotado',
                        cls: 'border-[#c94a4a]/70 bg-[#c94a4a]/15 text-[#ff8585]',
                        barCls: 'bg-[#c94a4a]',
                        icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
                      }
                    : item.status === 'baixo'
                      ? {
                          label: 'Estoque Baixo',
                          cls: 'border-[#ff9800]/70 bg-[#ff9800]/15 text-[#ffb74d]',
                          barCls: 'bg-gradient-to-r from-[#ff9800] to-[#ffc107]',
                          icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
                        }
                      : item.status === 'ok'
                        ? {
                            label: 'Em Dia',
                            cls: 'border-[#25D366]/60 bg-[#25D366]/12 text-[#7ef3a8]',
                            barCls: 'bg-gradient-to-r from-[#25D366] to-[#4caf50]',
                            icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
                          }
                        : {
                            label: 'Sem Medida',
                            cls: 'border-[#444444] bg-[#222222] text-[#aaaaaa]',
                            barCls: 'bg-[#555555]',
                            icon: <Boxes className="w-3.5 h-3.5 shrink-0" />,
                          };

                const fmtQty = (v: number) =>
                  `${formatVolumeMl(v)}${item.unidade}`;

                return (
                  <article
                    key={item.itemKey}
                    className={`p-4 sm:p-5 rounded-xl border bg-[#151515] space-y-3 ${
                      item.status === 'esgotado'
                        ? 'border-[#c94a4a]/65'
                        : item.status === 'baixo'
                          ? 'border-[#ff9800]/60'
                          : 'border-[#333333]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#aaaaaa]">
                          {infoCategoriaInsumo(item.categoria).curto}
                          {item.ultimoFornecedor ? ` · ${item.ultimoFornecedor}` : ''}
                          {item.ultimaCompraData && item.ultimaCompraData !== '—'
                            ? ` · Última: ${item.ultimaCompraData}`
                            : ''}
                        </p>
                        <h3 className="font-serif text-lg sm:text-xl font-bold text-[#f5d97a] break-words mt-0.5">
                          {item.nome}
                        </h3>
                      </div>

                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${badge.cls}`}
                      >
                        {badge.icon}
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    {item.status !== 'sem-medida' && (
                      <div className="space-y-1.5">
                        <div className="h-2.5 rounded-full bg-[#111111] border border-[#2a2a2a] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${badge.barCls}`}
                            style={{ width: `${Math.max(item.percentualRestante, item.saldo > 0 ? 4 : 0)}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-4 gap-2 pt-1 text-xs font-mono tabular-nums">
                          <div className="p-2 rounded-lg border border-[#262626] bg-[#111111]">
                            <span className="block text-[10px] text-[#888888] font-sans">
                              Comprado
                            </span>
                            <strong className="text-[#eeeeee]">{fmtQty(item.comprado)}</strong>
                          </div>
                          <div className="p-2 rounded-lg border border-[#262626] bg-[#111111]">
                            <span className="block text-[10px] text-[#888888] font-sans">
                              Consumido
                            </span>
                            <strong className="text-[#ffb74d]">-{fmtQty(item.consumido)}</strong>
                          </div>
                          <div className="p-2 rounded-lg border border-[#262626] bg-[#111111]">
                            <span className="block text-[10px] text-[#888888] font-sans">
                              Ajuste
                            </span>
                            <strong className="text-[#7bb4f5]">
                              {item.ajusteManual > 0
                                ? `+${fmtQty(item.ajusteManual)}`
                                : item.ajusteManual < 0
                                  ? `-${fmtQty(Math.abs(item.ajusteManual))}`
                                  : '0'}
                            </strong>
                          </div>
                          <div className="p-2 rounded-lg border border-[#262626] bg-[#111111]">
                            <span className="block text-[10px] text-[#888888] font-sans">
                              Saldo
                            </span>
                            <strong
                              className={
                                item.status === 'esgotado'
                                  ? 'text-[#ff6b6b]'
                                  : item.status === 'baixo'
                                    ? 'text-[#ff9800]'
                                    : 'text-[#25D366]'
                              }
                            >
                              {fmtQty(item.saldo)}
                            </strong>
                          </div>
                        </div>
                        <p className="text-[11px] font-mono text-[#888888] tabular-nums">
                          Alerta mínimo configurado: {fmtQty(item.minimo)} ({item.percentualRestante}% disponível)
                        </p>
                      </div>
                    )}

                    {isEditing && item.status !== 'sem-medida' && (
                      <div className="p-3 rounded-xl border border-[#c9a227]/45 bg-[#111111] space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                              Mínimo para alerta ({item.unidade})
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={stockMinInput}
                              onChange={(e) =>
                                setStockMinInput(sanitizeDecimalInput(e.target.value))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                              Ajuste manual ({item.unidade})
                            </label>
                            <div className="flex items-stretch gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setStockAdjSign((s) => (s === '+' ? '-' : '+'))
                                }
                                className={`w-10 shrink-0 rounded-lg border font-mono text-sm font-bold cursor-pointer ${
                                  stockAdjSign === '+'
                                    ? 'border-[#25D366]/60 bg-[#25D366]/15 text-[#25D366]'
                                    : 'border-[#c94a4a]/60 bg-[#c94a4a]/15 text-[#ff8585]'
                                }`}
                                aria-label="Alternar sinal do ajuste"
                              >
                                {stockAdjSign}
                              </button>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={stockAdjMagInput}
                                onChange={(e) =>
                                  setStockAdjMagInput(sanitizeDecimalInput(e.target.value))
                                }
                                className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingStockKey(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#444444] text-xs text-[#cccccc] cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={savingStock}
                            onClick={() => handleSaveStockItem(item)}
                            className="px-4 py-1.5 rounded-lg bg-[#c9a227] text-[#0d0d0d] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {savingStock ? 'Salvando...' : 'Salvar Ajuste'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {item.status !== 'sem-medida' ? (
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? setEditingStockKey(null)
                              : handleOpenStockEdit(item)
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs font-semibold text-[#dddddd] hover:border-[#c9a227] hover:text-[#f5d97a] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                          <span>{isEditing ? 'Fechar Ajuste' : 'Ajustar Mínimo / Saldo'}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#888888]">
                          Informe a quantidade na compra para monitorar saldo.
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          item.ultimaCompra ? onRepeatCompra(item.ultimaCompra) : onNewCompra()
                        }
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                          item.status === 'esgotado' || item.status === 'baixo'
                            ? 'border-[#ff9800] bg-[#ff9800]/15 text-[#ffb74d] hover:bg-[#ff9800] hover:text-[#0d0d0d]'
                            : 'border-[#4a90e2]/70 bg-[#4a90e2]/15 text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white'
                        }`}
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Repor Compra</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB C: CUSTOS DE BASES & PRODUÇÃO */}
      {activeSubTab === 'custos' && (
        <div className="space-y-6">
          {/* Rateio toggle + Save bar */}
          <div
            className={`p-4 rounded-xl border border-[#c9a227]/40 bg-[#151515] flex flex-wrap items-center justify-between gap-3 transition-shadow ${
              dirtyConfig
                ? 'sticky top-16 z-20 shadow-[0_10px_28px_rgba(0,0,0,0.6)] border-[#c9a227]'
                : ''
            }`}
          >
            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm text-[#eeeeee] cursor-pointer">
              <input
                type="checkbox"
                checked={draftConfig.ratearFreteDesconto}
                onChange={(e) => handleToggleRateio(e.target.checked)}
                className="accent-[#c9a227] w-4 h-4"
              />
              <span>
                Ratear frete e desconto proporcionalmente no custo unitário dos itens
              </span>
            </label>

            <div className="flex items-center gap-2">
              {savedToast && (
                <span className="inline-flex items-center gap-1 text-xs text-[#25D366] font-bold">
                  <Check className="w-3.5 h-3.5" />
                  Salvo
                </span>
              )}
              <button
                type="button"
                onClick={handleSaveCostConfig}
                disabled={savingConfig || !dirtyConfig}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 disabled:opacity-45 transition-all duration-150 cursor-pointer"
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
            <h2 className="font-serif text-2xl font-bold text-[#f5d97a]">
              Custo Atual das Bases
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {basesResumo.map(({ def, calc }) => {
                const missingIngs = calc.detalhesLinhas.filter((l) => l.custoIngMl <= 0);
                return (
                  <div
                    key={def.id}
                    className="p-4 rounded-xl border border-[#333333] bg-[#151515] space-y-2"
                  >
                    <p className="text-xs font-bold text-[#eeeeee]">{def.nome}</p>
                    <p className="font-mono text-xl font-bold text-[#25D366] tabular-nums">
                      {formatMlCost(calc.custoPorMl)}
                    </p>
                    <p className="text-[11px] font-mono text-[#999999] tabular-nums">
                      100ml: {formatCurrency(calc.custoPor100ml)} · 1L:{' '}
                      {formatCurrency(calc.custoPorLitro)}
                    </p>
                    {missingIngs.length > 0 && (
                      <div className="pt-1 space-y-1">
                        <p className="text-[11px] text-[#ff9800] font-semibold">
                          Sem preço (clique para preencher):
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {missingIngs.map((ing) => (
                            <button
                              key={ing.slug}
                              type="button"
                              onClick={() => jumpToCustosItem(`ing:${ing.slug}`)}
                              className="px-2 py-1 rounded-md border border-[#ff9800]/65 bg-[#ff9800]/12 text-[10px] font-bold text-[#ffd28a] hover:bg-[#c9a227] hover:text-[#0d0d0d] hover:border-[#c9a227] inline-flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <span>{ing.nome}</span>
                              <ArrowRight className="w-2.5 h-2.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Ingredients Mapping */}
          <section className="p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-4">
            <div>
              <h3 className="font-serif text-xl font-bold text-[#f5d97a]">
                Ingredientes das Bases (R$/ml)
              </h3>
              <p className="text-xs text-[#999999]">
                Vincule automaticamente a um item comprado ou informe um valor manual por ml.
              </p>
            </div>

            <div className="divide-y divide-[#2a2a2a]">
              {ingredientesConhecidos.map((ing) => {
                const resolved = resolverCustoIngredienteBase(
                  ing.slug,
                  ing.nome,
                  draftConfig,
                  indiceDraft
                );
                const reg = resolved.reg;

                const targetKey = `ing:${ing.slug}`;
                const isHighlighted = highlightedCustosKey === targetKey;

                return (
                  <div
                    key={ing.slug}
                    data-custos-target={targetKey}
                    className={`py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center transition-colors ${
                      isHighlighted
                        ? 'rounded-xl px-3 -mx-3 bg-[#c9a227]/12 ring-2 ring-[#f5d97a]'
                        : ''
                    }`}
                  >
                    <div className="lg:col-span-4">
                      <p className="text-xs font-bold text-[#eeeeee]">{ing.nome}</p>
                      <p className="text-[11px] font-mono text-[#999999] tabular-nums">
                        {formatMlCost(resolved.custoMl)} · origem:{' '}
                        {resolved.origem === 'auto'
                          ? `Auto (${resolved.itemInfo?.nome || 'insumo'}${resolved.itemInfo?.dataStr ? ` · último preço ${resolved.itemInfo.dataStr}` : ''})`
                          : resolved.origem === 'vinculado'
                            ? `Vinculado (${resolved.itemInfo?.nome || 'insumo'}${resolved.itemInfo?.dataStr ? ` · último preço ${resolved.itemInfo.dataStr}` : ''})`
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
                        className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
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
                          className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
                        >
                          <option value="">Auto-detectar nas compras</option>
                          {itensLiquidos.map((it) => (
                            <option key={it.itemKey} value={it.itemKey}>
                              {it.nome} ({formatUnitCost(it.custoUnit, it.unidade)})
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

                    <div className="lg:col-span-2 flex items-center justify-end gap-2 font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
                      <span>{formatMlCost(resolved.custoMl)}</span>
                      {isHighlighted && dirtyConfig && (
                        <button
                          type="button"
                          onClick={handleSaveCostConfig}
                          disabled={savingConfig}
                          className="px-2.5 py-1 rounded-lg bg-[#25D366] text-[#0d0d0d] font-sans text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Salvar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Standard Packaging Slots */}
          <section className="p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-4">
            <div>
              <h3 className="font-serif text-xl font-bold text-[#f5d97a]">
                Frascos & Embalagens Padrão (R$/un)
              </h3>
              <p className="text-xs text-[#999999]">
                Estes valores alimentam o Simulador de Custos e todas as Fichas Técnicas.
              </p>
            </div>

            <div className="divide-y divide-[#2a2a2a]">
              {EMBALAGENS_PADRAO_SLOTS.map((slot) => {
                const resolved = resolverCustoEmbalagem(
                  slot.key,
                  draftConfig,
                  indiceDraft
                );
                const reg = resolved.reg;

                const targetKey = `emb:${slot.key}`;
                const isHighlighted = highlightedCustosKey === targetKey;

                return (
                  <div
                    key={slot.key}
                    data-custos-target={targetKey}
                    className={`py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center transition-colors ${
                      isHighlighted
                        ? 'rounded-xl px-3 -mx-3 bg-[#c9a227]/12 ring-2 ring-[#f5d97a]'
                        : ''
                    }`}
                  >
                    <div className="lg:col-span-4">
                      <p className="text-xs font-bold text-[#eeeeee]">{slot.nome}</p>
                      <p className="text-[11px] font-mono text-[#999999] tabular-nums">
                        {formatCurrency(resolved.custoUn)}/un ·{' '}
                        {resolved.origem === 'auto'
                          ? `Auto (${resolved.itemInfo?.nome || 'insumo'}${resolved.itemInfo?.dataStr ? ` · último preço ${resolved.itemInfo.dataStr}` : ''})`
                          : resolved.origem === 'vinculado'
                            ? `Vinculado (${resolved.itemInfo?.nome || 'insumo'}${resolved.itemInfo?.dataStr ? ` · último preço ${resolved.itemInfo.dataStr}` : ''})`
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
                        className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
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
                          className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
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

                    <div className="lg:col-span-2 flex items-center justify-end gap-2 font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
                      <span>{formatCurrency(resolved.custoUn)}/un</span>
                      {isHighlighted && dirtyConfig && (
                        <button
                          type="button"
                          onClick={handleSaveCostConfig}
                          disabled={savingConfig}
                          className="px-2.5 py-1 rounded-lg bg-[#25D366] text-[#0d0d0d] font-sans text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Salvar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Extra Packaging Items */}
          {embalagensExtras.length > 0 && (
            <section className="p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-4">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#f5d97a]">
                  Embalagens Extras (Fitas, Lacres, Cartões, Amostras)
                </h3>
                <p className="text-xs text-[#999999]">
                  Ative os itens adicionais que devem compor o custo de cada perfume envasado.
                </p>
              </div>

              <div className="divide-y divide-[#2a2a2a]">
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
                          className="accent-[#c9a227] w-4 h-4"
                        />
                        <div>
                          <p className="text-xs font-bold text-[#eeeeee]">{ex.nome}</p>
                          <p className="text-[11px] font-mono text-[#999999] tabular-nums">
                            {ex.itemInfo.quantidade || 'sem qtd'} · {formatCurrency(ex.custoUn)}/un
                            {ex.origem === 'auto' && ex.itemInfo.dataStr
                              ? ` · último preço ${ex.itemInfo.dataStr}`
                              : ''}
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
                          className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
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

                      <div className="lg:col-span-2 text-right font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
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
