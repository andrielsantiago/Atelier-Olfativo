import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, AlertCircle } from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatVolumeMl,
  limparNomeEssenciaSelect,
  listarEssenciasInsumos,
  listarFrascosInsumos,
} from '../lib/costEngine';
import {
  CostProductionConfig,
  InsumoCompra,
  SimulatorSeedPayload,
  TamanhoML,
} from '../types/atelier';

interface SimuladorCustosViewProps {
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  onGoToCustos: () => void;
  onUseInNewMaceracao: (seed: SimulatorSeedPayload) => void;
}

export const SimuladorCustosView: React.FC<SimuladorCustosViewProps> = ({
  compras,
  costConfig,
  onGoToCustos,
  onUseInNewMaceracao,
}) => {
  const [baseId, setBaseId] = useState('turbo-nickson-v2');
  const [concentracao, setConcentracao] = useState('26');
  const [essenciaValorPago, setEssenciaValorPago] = useState(120);
  const [essenciaQtdCompradaMl, setEssenciaQtdCompradaMl] = useState(100);
  const [selectedInsumoKey, setSelectedInsumoKey] = useState('');
  const [essenciaNome, setEssenciaNome] = useState('');

  const [essenciaUsadaLoteMl, setEssenciaUsadaLoteMl] = useState(100);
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
        volumeLote: String(essenciaUsadaLoteMl || 0),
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
    essenciaUsadaLoteMl,
    frascosLote,
    absorverSobraCusto,
    tamanhosAtivos,
    frascosCustom,
    compras,
    costConfig,
    indice,
  ]);

  const handleImportarEssencia = (itemKey: string) => {
    setSelectedInsumoKey(itemKey);
    const found = essenciasDisponiveis.find((x) => x.itemKey === itemKey);
    if (!found) return;
    setEssenciaNome(limparNomeEssenciaSelect(found.nome));
    if (found.custoEfetivo > 0) {
      setEssenciaValorPago(Number(found.custoEfetivo.toFixed(2)));
    }
    if (found.temMedida && found.custoUnit > 0) {
      const mlAprox = Math.round(found.custoEfetivo / found.custoUnit);
      if (mlAprox > 0) {
        setEssenciaQtdCompradaMl(mlAprox);
        setEssenciaUsadaLoteMl(mlAprox);
      }
    }
  };

  const handleToggleTamanho = (tam: TamanhoML) => {
    setTamanhosAtivos((prev) => {
      if (prev.includes(tam)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== tam);
      }
      return [...prev, tam].sort((a, b) => a - b);
    });
  };

  const handleMaxFrasco = (tam: TamanhoML) => {
    const volLote = simulacao.custoLote?.volumeMl || 0;
    if (volLote <= 0) return;
    const outrosMl =
      (tam === 30 ? 0 : frascosLote['30'] * 30) +
      (tam === 50 ? 0 : frascosLote['50'] * 50) +
      (tam === 100 ? 0 : frascosLote['100'] * 100);
    const restante = Math.max(0, volLote - outrosMl);
    const maxQtd = Math.floor((restante + 0.01) / tam);
    setFrascosLote((prev) => ({ ...prev, [String(tam)]: maxQtd }));
  };

  const handleEnviarParaMaceracao = () => {
    onUseInNewMaceracao({
      baseId,
      concentracao,
      volumeLote: String(essenciaUsadaLoteMl || 100),
      essenciaInsumoKey: selectedInsumoKey,
      essenciaNome: essenciaNome || '',
      essenciaCustoMl: Number(essenciaCustoPorMl.toFixed(4)),
      essenciaModoCusto: selectedInsumoKey ? 'auto' : 'manual',
      tamanhosCatalogo: tamanhosAtivos,
      frascosCustom,
      frascosLote,
      absorverSobraCusto,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#6E5A49] font-medium">
            Projeção de Rendimento & Custo Unitário
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#171412] mt-1">
            Simulador de Custos
          </h1>
        </div>
        <button
          type="button"
          onClick={handleEnviarParaMaceracao}
          className="px-4 py-2.5 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] inline-flex items-center gap-2 cursor-pointer"
        >
          <span>Usar em Nova Maceração</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Warning banner for missing config prices */}
      {simulacao.faltas.length > 0 && (
        <div className="p-4 rounded-xl border border-[#B08D57]/50 bg-[#B08D57]/10 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C4332]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#8C6239] shrink-0" />
            <span>Pendências de preço: {simulacao.faltas.join(' · ')}</span>
          </div>
          <button
            type="button"
            onClick={onGoToCustos}
            className="px-3 py-1.5 rounded-lg border border-[#B08D57] bg-white text-[#171412] font-medium hover:bg-[#FAF7F2] cursor-pointer"
          >
            Configurar em Insumos → Custos
          </button>
        </div>
      )}

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Formula & Essence */}
        <div className="lg:col-span-6 p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#B08D57]" />
            <h2 className="font-serif text-xl font-semibold text-[#171412]">
              Essência, Base & Concentração
            </h2>
          </div>

          {essenciasDisponiveis.length > 0 && (
            <div>
              <label className="block text-xs text-[#6E5A49] mb-1">
                Importar essência já comprada (opcional)
              </label>
              <select
                value={selectedInsumoKey}
                onChange={(e) => handleImportarEssencia(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-[#FAF7F2] text-xs text-[#171412]"
              >
                <option value="">Preencher valores manualmente...</option>
                {essenciasDisponiveis.map((es) => (
                  <option key={es.itemKey} value={es.itemKey}>
                    {es.nome} ({es.quantidade || 'sem qtd'} ·{' '}
                    {es.temMedida ? formatMlCost(es.custoUnit) : formatCurrency(es.custoEfetivo)}
                    )
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[#6E5A49] mb-1">
                Valor pago na essência
              </label>
              <CurrencyInput value={essenciaValorPago} onChange={setEssenciaValorPago} />
            </div>
            <div>
              <label className="block text-xs text-[#6E5A49] mb-1">
                Qtd comprada (ml ou g)
              </label>
              <input
                type="number"
                min={1}
                step="0.1"
                value={essenciaQtdCompradaMl}
                onChange={(e) =>
                  setEssenciaQtdCompradaMl(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white font-mono text-sm text-[#171412]"
              />
            </div>
            <div className="p-2.5 rounded-lg border border-[#E4D8C5] bg-[#FAF7F2] flex flex-col justify-center">
              <span className="text-[11px] text-[#6E5A49]">Custo por ml</span>
              <span className="font-mono text-sm font-semibold text-[#171412]">
                {formatMlCost(essenciaCustoPorMl)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#6E5A49] mb-1">Base utilizada</label>
            <select
              value={baseId}
              onChange={(e) => setBaseId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-sm text-[#171412]"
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
            <div>
              <label className="block text-xs text-[#6E5A49] mb-1">
                Concentração (%)
              </label>
              <div className="flex items-center gap-1.5">
                {['25', '26', '27'].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setConcentracao(pct)}
                    className={`px-2.5 py-2 rounded-lg border font-mono text-xs cursor-pointer ${
                      concentracao === pct
                        ? 'bg-[#171412] text-white border-[#171412]'
                        : 'bg-white text-[#5C4332] border-[#D8CBB8]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
                <input
                  type="text"
                  value={concentracao}
                  onChange={(e) => setConcentracao(e.target.value)}
                  className="w-20 px-2.5 py-2 rounded-lg border border-[#D8CBB8] font-mono text-sm text-[#171412]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#6E5A49] mb-1">
                Essência usada neste lote (ml)
              </label>
              <input
                type="number"
                min={1}
                step="1"
                value={essenciaUsadaLoteMl}
                onChange={(e) =>
                  setEssenciaUsadaLoteMl(Math.max(0, Number(e.target.value || 0)))
                }
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white font-mono text-sm text-[#171412]"
              />
            </div>
          </div>
        </div>

        {/* Right: Yield + Bottle Allocator */}
        <div className="lg:col-span-6 p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
          <h2 className="font-serif text-xl font-semibold text-[#171412]">
            Rendimento do Lote & Envase
          </h2>

          {simulacao.custoLote ? (
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-[#F2ECE1]/70 grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[#6E5A49] block">Perfume total</span>
                <span className="font-mono text-lg font-semibold text-[#171412] tabular-nums">
                  {formatVolumeMl(simulacao.custoLote.volumeMl)}ml
                </span>
              </div>
              <div>
                <span className="text-[#6E5A49] block">Base necessária</span>
                <span className="font-mono text-lg font-semibold text-[#171412] tabular-nums">
                  {formatVolumeMl(simulacao.custoLote.volBaseLote)}ml
                </span>
              </div>
              <div>
                <span className="text-[#6E5A49] block">Custo líquido</span>
                <span className="font-mono text-lg font-semibold text-[#171412] tabular-nums">
                  {formatCurrency(simulacao.custoLote.totalLiquido)}
                </span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-[#FAF7F2] text-xs text-[#6E5A49]">
              Informe concentração e quantidade de essência para ver o rendimento do lote.
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            {([30, 50, 100] as TamanhoML[]).map((tam) => {
              const key = String(tam) as '30' | '50' | '100';
              return (
                <div
                  key={tam}
                  className="p-3 rounded-lg border border-[#E4D8C5] bg-[#FAF7F2] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-[#171412]">
                      {tam}ml
                    </span>
                    <button
                      type="button"
                      onClick={() => handleMaxFrasco(tam)}
                      className="px-1.5 py-0.5 rounded border border-[#D8CBB8] bg-white text-[10px] font-medium text-[#5C4332] hover:bg-[#F2ECE1] cursor-pointer"
                    >
                      Máx
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={frascosLote[key]}
                    onChange={(e) =>
                      setFrascosLote((prev) => ({
                        ...prev,
                        [key]: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                      }))
                    }
                    className="w-full px-2 py-1 rounded border border-[#D8CBB8] bg-white font-mono text-xs"
                  />
                  {frascosDisponiveis.length > 0 && (
                    <select
                      value={frascosCustom[key]}
                      onChange={(e) =>
                        setFrascosCustom((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full px-1.5 py-1 rounded border border-[#D8CBB8] bg-white text-[10px] text-[#5C4332]"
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
          </div>

          {simulacao.volumeEnvasado > 0 && (
            <div className="p-3 rounded-lg border border-[#E4D8C5] bg-[#FAF7F2] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                <span>
                  Envasado: <strong>{formatVolumeMl(simulacao.volumeEnvasado)}ml</strong>
                </span>
                <span
                  className={
                    simulacao.sobraMl < 0 ? 'text-[#9E3B33] font-semibold' : ''
                  }
                >
                  Sobra: {formatVolumeMl(simulacao.sobraMl)}ml (
                  {formatCurrency(simulacao.custoSobra)})
                </span>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-[#171412]">
                <input
                  type="checkbox"
                  checked={absorverSobraCusto}
                  onChange={(e) => setAbsorverSobraCusto(e.target.checked)}
                  className="accent-[#171412]"
                />
                <span>Jogar sobra do líquido no custo dos frascos</span>
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <span className="text-[#6E5A49]">Exibir tamanhos:</span>
            {([30, 50, 100] as TamanhoML[]).map((tam) => (
              <label key={tam} className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tamanhosAtivos.includes(tam)}
                  onChange={() => handleToggleTamanho(tam)}
                  className="accent-[#171412]"
                />
                <span className="font-mono">{tam}ml</span>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Breakdown Cards per Size */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {tamanhosAtivos.map((tam) => {
          const b = simulacao.tamanhos[tam];
          return (
            <div
              key={tam}
              className="p-5 rounded-xl border border-[#E4D8C5] bg-white space-y-3"
            >
              <div className="flex items-baseline justify-between border-b border-[#E4D8C5] pb-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5A49]">
                    Frasco Final
                  </p>
                  <h3 className="font-serif text-2xl font-semibold text-[#171412]">
                    {tam} ml
                  </h3>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-[#6E5A49] block">Custo total</span>
                  <span className="font-mono text-2xl font-semibold text-[#171412] tabular-nums">
                    {formatCurrency(b.total)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 text-xs font-mono">
                <div className="flex justify-between text-[#5C4332]">
                  <span>Essência ({formatVolumeMl(b.volEss)}ml)</span>
                  <span>{formatCurrency(b.custoEss)}</span>
                </div>
                <div className="flex justify-between text-[#5C4332]">
                  <span>Base ({formatVolumeMl(b.volBase)}ml)</span>
                  <span>{formatCurrency(b.custoBase)}</span>
                </div>
                {b.custoRateioSobra > 0 && (
                  <div className="flex justify-between text-[#8C6239]">
                    <span>Rateio da sobra</span>
                    <span>{formatCurrency(b.custoRateioSobra)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-[#171412] pt-1 border-t border-[#E4D8C5]/60">
                  <span>Total líquido</span>
                  <span>{formatCurrency(b.custoLiquido)}</span>
                </div>
                <div className="flex justify-between text-[#5C4332] pt-1">
                  <span>Frasco {tam}ml</span>
                  <span>{formatCurrency(b.custoFrasco)}</span>
                </div>
                <div className="flex justify-between text-[#5C4332]">
                  <span>Caixa</span>
                  <span>{formatCurrency(b.custoCaixa)}</span>
                </div>
                <div className="flex justify-between text-[#5C4332]">
                  <span>Etiqueta</span>
                  <span>{formatCurrency(b.custoEtiqueta)}</span>
                </div>
                <div className="flex justify-between text-[#5C4332]">
                  <span>Sacola</span>
                  <span>{formatCurrency(b.custoSacola)}</span>
                </div>
                {b.extras.map((ex) => (
                  <div key={ex.itemKey} className="flex justify-between text-[#5C4332]">
                    <span>{ex.nome}</span>
                    <span>{formatCurrency(ex.custoUn)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
