import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Calculator, Plus, TrendingUp, X } from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  calcularPrecificacaoPerfume,
  calcularSimulacaoComFrascosCustom,
  combinarQuantidadeUnidade,
  construirIndiceItensInsumo,
  extrairNumeroEUnidade,
  formatCurrency,
  formatMlCost,
  formatUnitCost,
  formatVolumeMl,
  limparNomeEssenciaSelect,
  listarEssenciasInsumos,
  listarFrascosInsumos,
  normalizarTexto,
  parseDecimalInput,
  sanitizeDecimalInput,
} from '../lib/costEngine';
import {
  CostProductionConfig,
  InsumoCompra,
  MissingPriceAction,
  SimulatorSeedPayload,
  TamanhoML,
} from '../types/atelier';

interface SimuladorCustosViewProps {
  uid?: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  onGoToCustos: (target?: { key: string; label?: string }) => void;
  onUseInNewMaceracao: (seed: SimulatorSeedPayload) => void;
}

interface CustomFrascoSimItem {
  tam: number;
  qtd: number;
  itemKey: string;
  manualCusto: number;
}

function loadPricingPrefs(storageKey: string): { lucro: string; taxa: string } {
  if (typeof window === 'undefined') return { lucro: '100', taxa: '0' };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { lucro: '100', taxa: '0' };
    const parsed = JSON.parse(raw);
    return {
      lucro: typeof parsed?.lucro === 'string' ? parsed.lucro : '100',
      taxa: typeof parsed?.taxa === 'string' ? parsed.taxa : '0',
    };
  } catch {
    return { lucro: '100', taxa: '0' };
  }
}

export const SimuladorCustosView: React.FC<SimuladorCustosViewProps> = ({
  uid,
  compras,
  costConfig,
  onGoToCustos,
  onUseInNewMaceracao,
}) => {
  const pricingStorageKey = `macerapro_pricing_prefs_${uid || 'guest'}`;
  const [lucroInput, setLucroInput] = useState<string>(
    () => loadPricingPrefs(`macerapro_pricing_prefs_${uid || 'guest'}`).lucro
  );
  const [taxaInput, setTaxaInput] = useState<string>(
    () => loadPricingPrefs(`macerapro_pricing_prefs_${uid || 'guest'}`).taxa
  );

  useEffect(() => {
    const prefs = loadPricingPrefs(pricingStorageKey);
    setLucroInput(prefs.lucro);
    setTaxaInput(prefs.taxa);
  }, [pricingStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        pricingStorageKey,
        JSON.stringify({ lucro: lucroInput, taxa: taxaInput })
      );
    } catch {
      // ignore storage errors
    }
  }, [pricingStorageKey, lucroInput, taxaInput]);

  const lucroDesejadoPct = useMemo(
    () => Math.max(0, parseDecimalInput(lucroInput)),
    [lucroInput]
  );
  const taxaVendaPct = useMemo(
    () => Math.max(0, Math.min(95, parseDecimalInput(taxaInput))),
    [taxaInput]
  );

  const [baseId, setBaseId] = useState('turbo-nickson-v2');
  const [concentracao, setConcentracao] = useState('26');
  const [essenciaValorPago, setEssenciaValorPago] = useState(120);
  const [essenciaQtdCompradaInput, setEssenciaQtdCompradaInput] = useState('100');
  const [essenciaQtdCompradaUnidade, setEssenciaQtdCompradaUnidade] = useState<'ml' | 'g'>('ml');
  const [selectedInsumoKey, setSelectedInsumoKey] = useState('');
  const [essenciaNome, setEssenciaNome] = useState('');

  const [essenciaUsadaLoteInput, setEssenciaUsadaLoteInput] = useState('100');
  const [essenciaUsadaLoteUnidade, setEssenciaUsadaLoteUnidade] = useState<'ml' | 'g'>('ml');
  const [tamanhosAtivos, setTamanhosAtivos] = useState<TamanhoML[]>([30, 50, 100]);
  const [frascosLote, setFrascosLote] = useState<Record<'30' | '50' | '100', number>>({
    '30': 0,
    '50': 0,
    '100': 0,
  });
  const [frascosCustom, setFrascosCustom] = useState<Record<'30' | '50' | '100', string>>({
    '30': '',
    '50': '',
    '100': '',
  });
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [customFrascos, setCustomFrascos] = useState<CustomFrascoSimItem[]>([]);
  const [absorverSobraCusto, setAbsorverSobraCusto] = useState(false);

  const indice = useMemo(
    () => construirIndiceItensInsumo(compras, costConfig),
    [compras, costConfig]
  );
  const essenciasDisponiveis = useMemo(
    () => listarEssenciasInsumos(compras, costConfig),
    [compras, costConfig]
  );
  const frascosDisponiveis = useMemo(
    () => listarFrascosInsumos(indice),
    [indice]
  );

  const essenciaQtdCompradaMl = useMemo(
    () => parseDecimalInput(essenciaQtdCompradaInput),
    [essenciaQtdCompradaInput]
  );
  const essenciaUsadaLoteMl = useMemo(
    () => parseDecimalInput(essenciaUsadaLoteInput),
    [essenciaUsadaLoteInput]
  );

  const essenciaCustoPorMl = useMemo(() => {
    if (essenciaQtdCompradaMl <= 0 || essenciaValorPago <= 0) return 0;
    return essenciaValorPago / essenciaQtdCompradaMl;
  }, [essenciaValorPago, essenciaQtdCompradaMl]);

  const simulacao = useMemo(() => {
    return calcularCustoPerfumeCatalogo(
      {
        baseId,
        concentracao,
        essenciaMlManual: essenciaCustoPorMl,
        volumeLote:
          combinarQuantidadeUnidade(
            essenciaUsadaLoteInput,
            essenciaUsadaLoteUnidade,
            true
          ) || '0',
        modoCalculoLote: 'essencia',
        essenciaLoteMl: essenciaUsadaLoteMl || 0,
        frascosLote,
        absorverSobraCusto,
        tamanhosCatalogo: tamanhosAtivos,
        frascosCustom,
      },
      compras,
      costConfig,
      indice
    );
  }, [
    baseId,
    concentracao,
    essenciaCustoPorMl,
    essenciaUsadaLoteInput,
    essenciaUsadaLoteUnidade,
    essenciaUsadaLoteMl,
    frascosLote,
    absorverSobraCusto,
    tamanhosAtivos,
    frascosCustom,
    compras,
    costConfig,
    indice,
  ]);

  const envaseCompleto = useMemo(() => {
    const customInputs = customFrascos.map((c) => {
      const matched = c.itemKey
        ? frascosDisponiveis.find((f) => f.itemKey === c.itemKey)
        : undefined;
      return {
        tam: c.tam,
        qtd: c.qtd,
        custoFrascoUnit: matched ? matched.custoUnit : c.manualCusto,
      };
    });

    return calcularSimulacaoComFrascosCustom(simulacao, {
      tamanhosAtivos,
      frascosLote,
      customFrascos: customInputs,
      absorverSobraCusto,
    });
  }, [
    simulacao,
    tamanhosAtivos,
    frascosLote,
    customFrascos,
    frascosDisponiveis,
    absorverSobraCusto,
  ]);

  const handleImportarEssencia = (itemKey: string) => {
    setSelectedInsumoKey(itemKey);
    const found = essenciasDisponiveis.find((x) => x.itemKey === itemKey);
    if (!found) return;
    setEssenciaNome(limparNomeEssenciaSelect(found.nome));
    if (found.custoEfetivo > 0) {
      setEssenciaValorPago(Number(found.custoEfetivo.toFixed(2)));
    }
    const parsedFound = extrairNumeroEUnidade(found.quantidade, 'ml');
    const unitFound: 'ml' | 'g' = parsedFound.unidade === 'g' ? 'g' : 'ml';
    setEssenciaQtdCompradaUnidade(unitFound);
    setEssenciaUsadaLoteUnidade(unitFound);
    const numFound = parseDecimalInput(parsedFound.numero);
    if (numFound > 0) {
      setEssenciaQtdCompradaInput(parsedFound.numero);
      setEssenciaUsadaLoteInput(parsedFound.numero);
    } else if (found.temMedida && found.custoUnit > 0) {
      const mlAprox = Math.round(found.custoEfetivo / found.custoUnit);
      if (mlAprox > 0) {
        setEssenciaQtdCompradaInput(String(mlAprox));
        setEssenciaUsadaLoteInput(String(mlAprox));
      }
    }
  };

  const handleToggleTamanho = (tam: TamanhoML) => {
    setTamanhosAtivos((prev) => {
      if (prev.includes(tam)) {
        if (prev.length === 1 && customFrascos.length === 0) return prev;
        return prev.filter((t) => t !== tam);
      }
      return [...prev, tam].sort((a, b) => a - b);
    });
  };

  const handleAddCustomSize = () => {
    const parsed = parseDecimalInput(customSizeInput);
    const cleanTam = Math.round(parsed * 100) / 100;
    if (!Number.isFinite(cleanTam) || cleanTam <= 0 || cleanTam > 5000) return;

    if (cleanTam === 30 || cleanTam === 50 || cleanTam === 100) {
      const stdTam = cleanTam as TamanhoML;
      setTamanhosAtivos((prev) =>
        prev.includes(stdTam) ? prev : [...prev, stdTam].sort((a, b) => a - b)
      );
      setCustomSizeInput('');
      return;
    }

    if (customFrascos.some((c) => Math.abs(c.tam - cleanTam) < 0.001)) {
      setCustomSizeInput('');
      return;
    }

    const tamStr = formatVolumeMl(cleanTam).replace(',', '.');
    const regexMatch = new RegExp(`\\b${tamStr.replace('.', '[.,]')}\\s*ml\\b`, 'i');
    const autoBottle = frascosDisponiveis.find((f) =>
      regexMatch.test(normalizarTexto(f.nome))
    );

    setCustomFrascos((prev) =>
      [
        ...prev,
        {
          tam: cleanTam,
          qtd: 0,
          itemKey: autoBottle?.itemKey || '',
          manualCusto: 0,
        },
      ].sort((a, b) => a.tam - b.tam)
    );
    setCustomSizeInput('');
  };

  const handleRemoveCustomSize = (tam: number) => {
    setCustomFrascos((prev) => prev.filter((c) => Math.abs(c.tam - tam) >= 0.001));
  };

  const handleMaxFrasco = (tam: TamanhoML) => {
    const volLote = simulacao.custoLote?.volumeMl || 0;
    if (volLote <= 0) return;
    const customMl = customFrascos.reduce((sum, c) => sum + c.tam * c.qtd, 0);
    const outrosMl =
      (tam === 30 ? 0 : frascosLote['30'] * 30) +
      (tam === 50 ? 0 : frascosLote['50'] * 50) +
      (tam === 100 ? 0 : frascosLote['100'] * 100) +
      customMl;
    const restante = Math.max(0, volLote - outrosMl);
    const maxQtd = Math.floor((restante + 0.01) / tam);
    setFrascosLote((prev) => ({ ...prev, [String(tam)]: maxQtd }));
  };

  const handleMaxCustomFrasco = (tam: number) => {
    const volLote = simulacao.custoLote?.volumeMl || 0;
    if (volLote <= 0) return;
    const stdMl =
      frascosLote['30'] * 30 + frascosLote['50'] * 50 + frascosLote['100'] * 100;
    const outrosCustomMl = customFrascos.reduce(
      (sum, c) => (Math.abs(c.tam - tam) < 0.001 ? sum : sum + c.tam * c.qtd),
      0
    );
    const restante = Math.max(0, volLote - stdMl - outrosCustomMl);
    const maxQtd = Math.floor((restante + 0.01) / tam);
    setCustomFrascos((prev) =>
      prev.map((c) => (Math.abs(c.tam - tam) < 0.001 ? { ...c, qtd: maxQtd } : c))
    );
  };

  const handleEnviarParaMaceracao = () => {
    onUseInNewMaceracao({
      baseId,
      concentracao,
      volumeLote:
        combinarQuantidadeUnidade(
          essenciaUsadaLoteInput,
          essenciaUsadaLoteUnidade,
          true
        ) || `100${essenciaUsadaLoteUnidade}`,
      essenciaInsumoKey: selectedInsumoKey,
      essenciaNome: essenciaNome || '',
      essenciaCustoMl: Number(essenciaCustoPorMl.toFixed(4)),
      essenciaModoCusto: selectedInsumoKey ? 'auto' : 'manual',
      tamanhosCatalogo: tamanhosAtivos.length > 0 ? tamanhosAtivos : [50],
      frascosCustom,
      frascosLote,
      absorverSobraCusto,
    });
  };

  const [highlightedLocalField, setHighlightedLocalField] = useState<string | null>(null);

  const missingActions = useMemo<MissingPriceAction[]>(() => {
    const list: MissingPriceAction[] = [...(simulacao.faltasDetalhadas || [])];
    customFrascos.forEach((cf) => {
      if (!cf.itemKey && cf.manualCusto <= 0) {
        list.push({
          kind: 'local',
          field: `customFrasco:${cf.tam}`,
          label: `Frasco ${formatVolumeMl(cf.tam)}ml`,
        });
      }
    });
    return list;
  }, [simulacao.faltasDetalhadas, customFrascos]);

  const handleMissingAction = (item: MissingPriceAction) => {
    if (item.kind === 'custos') {
      onGoToCustos({ key: item.targetKey, label: item.label });
      return;
    }
    setHighlightedLocalField(item.field);
    setTimeout(() => {
      setHighlightedLocalField((cur) => (cur === item.field ? null : cur));
    }, 2600);
    setTimeout(() => {
      const target = document.querySelector(
        `[data-sim-field="${item.field}"]`
      ) as HTMLElement | null;
      if (!target) return;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const inp = target.querySelector(
        'input, select'
      ) as HTMLInputElement | HTMLSelectElement | null;
      if (inp) {
        inp.focus({ preventScroll: true });
        if ('select' in inp && typeof inp.select === 'function') {
          inp.select();
        }
      }
    }, 40);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d4af37]/25 pb-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
            Projeção de Rendimento & Custo Unitário
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#f5d97a] mt-1">
            Simulador de Custos
          </h1>
        </div>
        <button
          type="button"
          onClick={handleEnviarParaMaceracao}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center gap-2 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Usar em Nova Maceração</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Warning banner for missing config prices */}
      {missingActions.length > 0 && (
        <div className="p-4 rounded-xl border border-[#ff9800]/60 bg-[#ff9800]/10 space-y-2.5 text-xs text-[#ffb74d]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#ff9800] shrink-0" />
              <span className="font-semibold">
                Itens sem preço (clique direto no item para preencher):
              </span>
            </div>
            <button
              type="button"
              onClick={() => onGoToCustos()}
              className="px-3 py-1.5 rounded-lg border border-[#c9a227]/60 bg-[#151515] text-[#f5d97a] text-[11px] font-semibold hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer transition-all duration-150"
            >
              Ver todos em Insumos → Custos
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {missingActions.map((item, idx) => (
              <button
                key={`${item.kind}_${item.kind === 'custos' ? item.targetKey : item.field}_${idx}`}
                type="button"
                onClick={() => handleMissingAction(item)}
                className="px-2.5 py-1.5 rounded-lg border border-[#ff9800]/75 bg-[#151515] text-[#f5d97a] text-[11px] font-bold hover:border-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer transition-all duration-150"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Formula & Essence */}
        <div className="lg:col-span-6 p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#c9a227]" />
            <h2 className="font-serif text-xl font-bold text-[#f5d97a]">
              Essência, Base & Concentração
            </h2>
          </div>

          {essenciasDisponiveis.length > 0 && (
            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Importar essência já comprada (opcional)
              </label>
              <select
                value={selectedInsumoKey}
                onChange={(e) => handleImportarEssencia(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white focus:outline-none focus:border-[#c9a227]"
              >
                <option value="">Preencher valores manualmente...</option>
                {essenciasDisponiveis.map((es) => {
                  const esUnit = extrairNumeroEUnidade(es.quantidade, 'ml').unidade;
                  return (
                    <option key={es.itemKey} value={es.itemKey}>
                      {es.nome} ({es.quantidade || 'sem qtd'} ·{' '}
                      {es.temMedida
                        ? formatUnitCost(es.custoUnit, esUnit)
                        : formatCurrency(es.custoEfetivo)}
                      )
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div
            data-sim-field="essencia"
            className={`grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl transition-all ${
              highlightedLocalField === 'essencia'
                ? 'p-2 -m-2 bg-[#c9a227]/10 ring-2 ring-[#f5d97a]'
                : ''
            }`}
          >
            <div className="sm:col-span-4">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Valor pago na essência
              </label>
              <CurrencyInput value={essenciaValorPago} onChange={setEssenciaValorPago} />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Qtd comprada
              </label>
              <div className="flex items-stretch gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={essenciaQtdCompradaInput}
                  onChange={(e) =>
                    setEssenciaQtdCompradaInput(sanitizeDecimalInput(e.target.value))
                  }
                  placeholder="Ex.: 100"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                />
                <select
                  value={essenciaQtdCompradaUnidade}
                  onChange={(e) =>
                    setEssenciaQtdCompradaUnidade(e.target.value === 'g' ? 'g' : 'ml')
                  }
                  aria-label="Unidade da quantidade comprada"
                  className="w-[66px] shrink-0 px-2 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs font-semibold text-[#f5d97a] focus:outline-none focus:border-[#c9a227] cursor-pointer"
                >
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                </select>
              </div>
            </div>
            <div className="sm:col-span-3 p-2.5 rounded-lg border border-[#2a2a2a] bg-[#111111] flex flex-col justify-center">
              <span className="text-[10px] uppercase tracking-wider text-[#888888] font-semibold">
                Custo por {essenciaQtdCompradaUnidade}
              </span>
              <span className="font-mono text-sm font-bold text-[#25D366] tabular-nums">
                {formatUnitCost(essenciaCustoPorMl, essenciaQtdCompradaUnidade)}
              </span>
            </div>
          </div>

          <div
            data-sim-field="baseId"
            className={`rounded-xl transition-all ${
              highlightedLocalField === 'baseId'
                ? 'p-2 -m-2 bg-[#c9a227]/10 ring-2 ring-[#f5d97a]'
                : ''
            }`}
          >
            <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
              Base utilizada
            </label>
            <select
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
            >
              {BASES_MAC.filter((b) => b.id !== 'propria').map((b) => {
                const c = calcularCustoBaseMac(b.id, costConfig, indice, null);
                return (
                  <option key={b.id} value={b.id}>
                    {b.nome} · {formatMlCost(c.custoPorMl)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div
              data-sim-field="concentracao"
              className={`rounded-xl transition-all ${
                highlightedLocalField === 'concentracao'
                  ? 'p-2 -m-2 bg-[#c9a227]/10 ring-2 ring-[#f5d97a]'
                  : ''
              }`}
            >
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Concentração (%)
              </label>
              <div className="flex items-center gap-1.5">
                {['25', '26', '27'].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setConcentracao(pct)}
                    className={`px-3 py-2 rounded-xl border font-mono text-xs font-semibold cursor-pointer transition-all duration-150 ${
                      concentracao === pct
                        ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                        : 'bg-[#111111] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
                <input
                  type="text"
                  inputMode="decimal"
                  value={concentracao}
                  onChange={(e) => setConcentracao(sanitizeDecimalInput(e.target.value))}
                  placeholder="26"
                  className="w-20 px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Essência usada neste lote
              </label>
              <div className="flex items-stretch gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={essenciaUsadaLoteInput}
                  onChange={(e) =>
                    setEssenciaUsadaLoteInput(sanitizeDecimalInput(e.target.value))
                  }
                  placeholder="Ex.: 100"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                />
                <select
                  value={essenciaUsadaLoteUnidade}
                  onChange={(e) =>
                    setEssenciaUsadaLoteUnidade(e.target.value === 'g' ? 'g' : 'ml')
                  }
                  aria-label="Unidade da essência usada no lote"
                  className="w-[68px] shrink-0 px-2 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs font-semibold text-[#f5d97a] focus:outline-none focus:border-[#c9a227] cursor-pointer"
                >
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Yield + Bottle Allocator */}
        <div className="lg:col-span-6 p-5 rounded-xl border border-[#333333] bg-[#151515] space-y-4">
          <h2 className="font-serif text-xl font-bold text-[#f5d97a]">
            Rendimento do Lote & Envase
          </h2>

          {simulacao.custoLote ? (
            <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-gradient-to-br from-[#c9a227]/10 to-[#111111] grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#999999] block font-semibold">
                  Perfume total
                </span>
                <span className="font-mono text-lg font-bold text-[#f5d97a] tabular-nums">
                  {formatVolumeMl(simulacao.custoLote.volumeMl)}ml
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#999999] block font-semibold">
                  Base necessária
                </span>
                <span className="font-mono text-lg font-bold text-[#eeeeee] tabular-nums">
                  {formatVolumeMl(simulacao.custoLote.volBaseLote)}ml
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#999999] block font-semibold">
                  Custo líquido
                </span>
                <span className="font-mono text-lg font-bold text-[#25D366] tabular-nums">
                  {formatCurrency(simulacao.custoLote.totalLiquido)}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[#2a2a2a] bg-[#111111] text-xs text-[#999999]">
              Informe concentração e quantidade de essência para ver o rendimento do lote.
            </div>
          )}

          {/* Custom Bottle Size Creator */}
          <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-2">
            <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
              Tamanho de frasco personalizado
            </label>
            <div className="flex items-center gap-2">
              <div className="flex flex-1 min-w-0 items-stretch">
                <input
                  type="text"
                  inputMode="decimal"
                  value={customSizeInput}
                  onChange={(e) => setCustomSizeInput(sanitizeDecimalInput(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSize();
                    }
                  }}
                  placeholder="Ex.: 15, 60, 120"
                  className="flex-1 min-w-0 px-3 py-2 rounded-l-lg border border-r-0 border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#f5d97a] placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
                />
                <span className="px-2.5 py-2 rounded-r-lg border border-[#3a3a3a] bg-[#161616] font-mono text-xs font-semibold text-[#c9a227] flex items-center shrink-0">
                  ml
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddCustomSize}
                className="px-3.5 py-2 rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar frasco</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {([30, 50, 100] as TamanhoML[]).map((tam) => {
              const key = String(tam) as '30' | '50' | '100';
              return (
                <div
                  key={tam}
                  className="p-3 rounded-lg border border-[#2a2a2a] bg-[#111111] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#f5d97a]">
                      {tam}ml
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMaxFrasco(tam)}
                      className="px-2.5 py-1 rounded-lg border border-[#c9a227]/60 bg-[#c9a227]/15 text-[10px] font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer transition-all duration-150"
                    >
                      Máx
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={frascosLote[key] === 0 ? '' : String(frascosLote[key])}
                    onChange={(e) =>
                      setFrascosLote((prev) => ({
                        ...prev,
                        [key]: Math.max(
                          0,
                          parseInt(e.target.value.replace(/\D/g, '') || '0', 10) || 0
                        ),
                      }))
                    }
                    className="w-full px-2 py-1.5 rounded border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                  />
                  {frascosDisponiveis.length > 0 && (
                    <select
                      value={frascosCustom[key]}
                      onChange={(e) =>
                        setFrascosCustom((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full px-1.5 py-1.5 rounded border border-[#3a3a3a] bg-[#0d0d0d] text-[10px] text-[#cccccc] focus:outline-none focus:border-[#c9a227]"
                    >
                      <option value="">Padrão {tam}ml</option>
                      {frascosDisponiveis.map((f) => (
                        <option key={f.itemKey} value={f.itemKey}>
                          {f.nome} ({formatCurrency(f.custoUnit)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}

            {customFrascos.map((cf) => (
              <div
                key={`custom-${cf.tam}`}
                className="p-3 rounded-lg border border-[#c9a227]/50 bg-[#111111] space-y-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-xs font-bold text-[#f5d97a] truncate">
                    {formatVolumeMl(cf.tam)}ml
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMaxCustomFrasco(cf.tam)}
                      className="px-2 py-1 rounded-lg border border-[#c9a227]/60 bg-[#c9a227]/15 text-[10px] font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer transition-all duration-150"
                    >
                      Máx
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomSize(cf.tam)}
                      aria-label={`Remover frasco ${formatVolumeMl(cf.tam)}ml`}
                      title="Remover tamanho personalizado"
                      className="p-1 rounded-lg text-[#888888] hover:text-[#ff6b6b] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={cf.qtd === 0 ? '' : String(cf.qtd)}
                  onChange={(e) => {
                    const qtd = Math.max(
                      0,
                      parseInt(e.target.value.replace(/\D/g, '') || '0', 10) || 0
                    );
                    setCustomFrascos((prev) =>
                      prev.map((item) =>
                        Math.abs(item.tam - cf.tam) < 0.001 ? { ...item, qtd } : item
                      )
                    );
                  }}
                  className="w-full px-2 py-1.5 rounded border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                />
                {frascosDisponiveis.length > 0 && (
                  <select
                    value={cf.itemKey}
                    onChange={(e) =>
                      setCustomFrascos((prev) =>
                        prev.map((item) =>
                          Math.abs(item.tam - cf.tam) < 0.001
                            ? { ...item, itemKey: e.target.value }
                            : item
                        )
                      )
                    }
                    className="w-full px-1.5 py-1.5 rounded border border-[#3a3a3a] bg-[#0d0d0d] text-[10px] text-[#cccccc] focus:outline-none focus:border-[#c9a227]"
                  >
                    <option value="">Valor do frasco (manual)</option>
                    {frascosDisponiveis.map((f) => (
                      <option key={f.itemKey} value={f.itemKey}>
                        {f.nome} ({formatCurrency(f.custoUnit)})
                      </option>
                    ))}
                  </select>
                )}
                {!cf.itemKey && (
                  <div
                    data-sim-field={`customFrasco:${cf.tam}`}
                    className={`rounded-lg transition-all ${
                      highlightedLocalField === `customFrasco:${cf.tam}`
                        ? 'p-1.5 -m-1.5 bg-[#c9a227]/12 ring-2 ring-[#f5d97a]'
                        : ''
                    }`}
                  >
                    <span className="block text-[9px] uppercase tracking-wider text-[#888888] mb-0.5">
                      Custo frasco (un)
                    </span>
                    <CurrencyInput
                      compact
                      value={cf.manualCusto}
                      onChange={(val) =>
                        setCustomFrascos((prev) =>
                          prev.map((item) =>
                            Math.abs(item.tam - cf.tam) < 0.001
                              ? { ...item, manualCusto: val }
                              : item
                          )
                        )
                      }
                    />
                  </div>
                )}
              </div>
            ))}
          </div>

          {envaseCompleto.volumeEnvasado > 0 && (
            <div className="p-3 rounded-lg border border-[#2a2a2a] bg-[#111111] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
                <span className="text-[#cccccc]">
                  Envasado:{' '}
                  <strong className="text-[#f5d97a]">
                    {formatVolumeMl(envaseCompleto.volumeEnvasado)}ml
                  </strong>
                </span>
                <span
                  className={
                    envaseCompleto.sobraMl < 0
                      ? 'text-[#ff6b6b] font-bold'
                      : 'text-[#25D366] font-semibold'
                  }
                >
                  Sobra: {formatVolumeMl(envaseCompleto.sobraMl)}ml (
                  {formatCurrency(envaseCompleto.custoSobra)})
                </span>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#eeeeee]">
                <input
                  type="checkbox"
                  checked={absorverSobraCusto}
                  onChange={(e) => setAbsorverSobraCusto(e.target.checked)}
                  className="accent-[#c9a227]"
                />
                <span>Jogar sobra do líquido no custo dos frascos</span>
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span className="text-[#999999]">Exibir tamanhos padrão:</span>
            {([30, 50, 100] as TamanhoML[]).map((tam) => (
              <label key={tam} className="inline-flex items-center gap-1.5 cursor-pointer text-[#eeeeee]">
                <input
                  type="checkbox"
                  checked={tamanhosAtivos.includes(tam)}
                  onChange={() => handleToggleTamanho(tam)}
                  className="accent-[#c9a227]"
                />
                <span className="font-mono">{tam}ml</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Pricing & Profit Controls */}
      <section className="p-4 sm:p-5 rounded-xl border border-[#c9a227]/40 bg-[#151515] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#25D366]" />
            <h2 className="font-serif text-xl font-bold text-[#f5d97a]">
              Preço de Venda Sugerido &amp; Margem de Lucro
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#aaaaaa]">
            Taxa descontada por dentro (sem corroer o lucro)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
              Lucro desejado sobre o custo (%)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { val: '100', label: '2x (+100%)' },
                { val: '150', label: '2,5x (+150%)' },
                { val: '200', label: '3x (+200%)' },
                { val: '300', label: '4x (+300%)' },
              ].map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => setLucroInput(p.val)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-mono text-xs font-semibold cursor-pointer transition-all ${
                    lucroInput === p.val
                      ? 'border-[#25D366] bg-[#25D366]/15 text-[#7ef3a8]'
                      : 'border-[#3a3a3a] bg-[#111111] text-[#aaaaaa] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <div className="flex items-stretch w-28">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Percentual de lucro desejado"
                  value={lucroInput}
                  onChange={(e) => setLucroInput(sanitizeDecimalInput(e.target.value))}
                  className="w-full min-w-0 px-2.5 py-2 rounded-l-lg border border-r-0 border-[#3a3a3a] bg-[#111111] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                />
                <span className="px-2 rounded-r-lg border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#c9a227] flex items-center">
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
              Taxa de pagamento / marketplace (%)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { val: '0', label: '0% PIX' },
                { val: '5', label: '5% Cartão' },
                { val: '15', label: '15% Marketplace' },
              ].map((t) => (
                <button
                  key={t.val}
                  type="button"
                  onClick={() => setTaxaInput(t.val)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-mono text-xs font-semibold cursor-pointer transition-all ${
                    taxaInput === t.val
                      ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                      : 'border-[#3a3a3a] bg-[#111111] text-[#aaaaaa] hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <div className="flex items-stretch w-24">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label="Percentual de taxa de venda"
                  value={taxaInput}
                  onChange={(e) => setTaxaInput(sanitizeDecimalInput(e.target.value))}
                  className="w-full min-w-0 px-2.5 py-2 rounded-l-lg border border-r-0 border-[#3a3a3a] bg-[#111111] font-mono text-xs text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                />
                <span className="px-2 rounded-r-lg border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs text-[#c9a227] flex items-center">
                  %
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Breakdown Cards per Size (Standard + Custom sorted ascending) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {envaseCompleto.cards.map((b) => {
          const pricing = calcularPrecificacaoPerfume(
            b.total,
            lucroDesejadoPct,
            taxaVendaPct
          );

          return (
            <div
              key={`${b.isCustom ? 'custom' : 'std'}-${b.tam}`}
              className={`p-5 rounded-xl border bg-[#151515] space-y-3 ${
                b.isCustom ? 'border-[#c9a227]/55' : 'border-[#333333]'
              }`}
            >
              <div className="flex items-baseline justify-between border-b border-[#2a2a2a] pb-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#c9a227] font-semibold">
                    {b.isCustom ? 'Frasco Personalizado' : 'Frasco Final'}
                  </p>
                  <h3 className="font-serif text-2xl font-bold text-[#f5d97a]">
                    {formatVolumeMl(b.tam)} ml
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-semibold">
                    Custo total
                  </span>
                  <span className="font-mono text-2xl font-bold text-[#25D366] tabular-nums">
                    {formatCurrency(b.total)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-[#bbbbbb]">
                  <span>Essência ({formatVolumeMl(b.volEss)}ml)</span>
                  <span>{formatCurrency(b.custoEss)}</span>
                </div>
                <div className="flex justify-between text-[#bbbbbb]">
                  <span>Base ({formatVolumeMl(b.volBase)}ml)</span>
                  <span>{formatCurrency(b.custoBase)}</span>
                </div>
                {b.custoRateioSobra > 0 && (
                  <div className="flex justify-between text-[#ff9800]">
                    <span>Rateio da sobra</span>
                    <span>{formatCurrency(b.custoRateioSobra)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-[#f5d97a] pt-1.5 border-t border-[#2a2a2a]">
                  <span>Total líquido</span>
                  <span>{formatCurrency(b.custoLiquido)}</span>
                </div>
                <div className="flex justify-between text-[#bbbbbb] pt-1">
                  <span>Frasco {formatVolumeMl(b.tam)}ml</span>
                  <span>{formatCurrency(b.custoFrasco)}</span>
                </div>
                <div className="flex justify-between text-[#bbbbbb]">
                  <span>Caixa</span>
                  <span>{formatCurrency(b.custoCaixa)}</span>
                </div>
                <div className="flex justify-between text-[#bbbbbb]">
                  <span>Etiqueta</span>
                  <span>{formatCurrency(b.custoEtiqueta)}</span>
                </div>
                <div className="flex justify-between text-[#bbbbbb]">
                  <span>Sacola</span>
                  <span>{formatCurrency(b.custoSacola)}</span>
                </div>
                {b.extras.map((ex) => (
                  <div key={ex.itemKey} className="flex justify-between text-[#bbbbbb]">
                    <span>{ex.nome}</span>
                    <span>{formatCurrency(ex.custoUn)}</span>
                  </div>
                ))}
              </div>

              {/* Suggested Selling Price & Profit Block */}
              <div className="p-3 rounded-xl border border-[#25D366]/40 bg-gradient-to-br from-[#25D366]/10 to-[#111111] space-y-1.5 text-xs font-mono tabular-nums">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-sans text-[11px] uppercase tracking-wider text-[#cccccc] font-semibold">
                    Preço sugerido
                  </span>
                  <span className="font-serif text-xl font-bold text-[#f5d97a]">
                    {formatCurrency(pricing.precoSugerido)}
                  </span>
                </div>
                {pricing.taxaVendaPct > 0 && (
                  <div className="flex justify-between text-[#ffb74d]">
                    <span>Taxa ({pricing.taxaVendaPct.toFixed(1).replace('.0', '')}%)</span>
                    <span>-{formatCurrency(pricing.valorTaxa)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#7ef3a8] font-bold">
                  <span>Lucro líq./un</span>
                  <span>+{formatCurrency(pricing.lucroLiquido)}</span>
                </div>
                <div className="flex justify-between text-[#aaaaaa] text-[11px]">
                  <span>Margem líquida</span>
                  <span>
                    {pricing.margemLiquidaPct.toFixed(1).replace('.', ',')}% ({pricing.multiplicador.toFixed(2).replace('.', ',')}x)
                  </span>
                </div>
                {b.qtd > 0 && (
                  <div className="pt-1.5 mt-1 border-t border-[#25D366]/25 text-[11px] text-[#dddddd] flex flex-wrap items-center justify-between gap-1">
                    <span>Lote ({b.qtd} un):</span>
                    <span className="text-[#7ef3a8] font-bold">
                      {formatCurrency(pricing.precoSugerido * b.qtd)} (lucro {formatCurrency(pricing.lucroLiquido * b.qtd)})
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
