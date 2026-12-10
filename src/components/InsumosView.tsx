import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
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
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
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
  mostrarValores: boolean;
  onToggleMostrarValores: () => void;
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
  mostrarValores,
  onToggleMostrarValores,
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
    a.download = `bancada-insumos-${new Date().toISOString().slice(0, 10)}.csv`;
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleMostrarValores}
            aria-label={
              mostrarValores ? 'Ocultar valores gastos' : 'Mostrar valores gastos'
            }
            title={
              mostrarValores ? 'Ocultar valores gastos' : 'Mostrar valores gastos'
            }
            className="px-3.5 py-2.5 rounded-xl border border-[#c9a227]/45 bg-[#151515] text-[#f5d97a] hover:border-[#c9a227] hover:bg-[#c9a227]/12 text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            {mostrarValores ? (
              <>
                <EyeOff className="w-4 h-4" />
                <span>Ocultar valores</span>
              </>
            ) : (
              <>
                <Eye className="w-4 h-4" />
                <span>Mostrar valores</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onNewCompra}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nova Compra
          </button>
        </div>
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
                {mostrarValores
                  ? formatCurrency(subtotaisPorCategoria.geral)
                  : 'R$ •••••'}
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
                {mostrarValores
                  ? comprasNoPeriodo.length > 0
                    ? formatCurrency(
                        subtotaisPorCategoria.geral / comprasNoPeriodo.length
                      )
                    : formatCurrency(0)
                  : 'R$ •••••'}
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
                Todas ·{' '}
                {mostrarValores
                  ? formatCurrency(subtotaisPorCategoria.geral)
                  : 'R$ •••••'}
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
                    {cat.curto} · {mostrarValores ? formatCurrency(sub) : 'R$ •••••'}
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
                          {mostrarValores ? formatCurrency(total) : 'R$ •••••'}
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
                              <span>
                                {mostrarValores ? formatCurrency(it.valor) : 'R$ •••••'}
                              </span>
                              {mostrarValores && unitCost > 0 && parsed && (
                                <span className="text-[11px] text-[#999999] ml-2">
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
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#999999]">
                        <div className="font-mono tabular-nums">
                          {frete > 0 && (
                            <span>
                              Frete: {mostrarValores ? formatCurrency(frete) : 'R$ •••••'}
                            </span>
                          )}
                          {frete > 0 && desconto > 0 && <span className="mx-2">·</span>}
                          {desconto > 0 && (
                            <span className="text-[#25D366]">
                              Desconto:{' '}
                              {mostrarValores
                                ? `-${formatCurrency(desconto)}`
                                : '-R$ •••••'}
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

      {/* SUB-TAB B: CUSTOS DE BASES & PRODUÇÃO */}
      {activeSubTab === 'custos' && (
        <div className="space-y-6">
          {/* Rateio toggle + Save bar */}
          <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-[#151515] flex flex-wrap items-center justify-between gap-3">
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
              {basesResumo.map(({ def, calc }) => (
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
                  {calc.faltando > 0 && (
                    <p className="text-[11px] text-[#ff9800] font-semibold">
                      {calc.faltando} ingrediente(s) sem preço
                    </p>
                  )}
                </div>
              ))}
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

                return (
                  <div
                    key={ing.slug}
                    className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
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

                    <div className="lg:col-span-2 text-right font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
                      {formatMlCost(resolved.custoMl)}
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

                return (
                  <div
                    key={slot.key}
                    className="py-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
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

                    <div className="lg:col-span-2 text-right font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
                      {formatCurrency(resolved.custoUn)}/un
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
