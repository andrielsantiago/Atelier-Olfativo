import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Sparkles, Trash2, X } from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  BASES_MAC_LEGADO,
  CASAS_FIXAS_MAC,
  NOTAS_SUGERIDAS_MAC,
  buscarBaseMacPorId,
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatVolumeMl,
  gerarProximoNumeroLoteMac,
  limparNomeEssenciaSelect,
  listarEssenciasInsumos,
  listarFrascosInsumos,
} from '../lib/costEngine';
import { saveMaceracao } from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  GeneroPerfume,
  IngredienteCustom,
  InsumoCompra,
  MaceracaoRecord,
  ManipuladoPor,
  ResultadoMac,
  SimulatorSeedPayload,
  TamanhoML,
  TipoFornecedor,
} from '../types/atelier';

interface MaceracaoModalProps {
  open: boolean;
  uid: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  maceracoes: MaceracaoRecord[];
  editingRecord: MaceracaoRecord | null;
  duplicateSource: MaceracaoRecord | null;
  simulatorSeed: SimulatorSeedPayload | null;
  onClose: () => void;
  onSaved: () => void;
  onOpenCustos?: () => void;
}

const DEFAULT_CUSTOM_INGREDIENTS: IngredienteCustom[] = [
  { nome: 'Álcool 96 GL', pct: 92 },
  { nome: 'Água Deionizada', pct: 4 },
  { nome: 'Propanediol (Propilenoglicol)', pct: 4 },
];

export const MaceracaoModal: React.FC<MaceracaoModalProps> = ({
  open,
  uid,
  compras,
  costConfig,
  maceracoes,
  editingRecord,
  duplicateSource,
  simulatorSeed,
  onClose,
  onSaved,
  onOpenCustos,
}) => {
  const [numeroLote, setNumeroLote] = useState('');
  const [nome, setNome] = useState('');
  const [insp, setInsp] = useState('');
  const [genero, setGenero] = useState<GeneroPerfume>('compartilhado');
  const [manipulado, setManipulado] = useState<ManipuladoPor>('volume');

  const [essenciaModoCusto, setEssenciaModoCusto] = useState<'auto' | 'manual'>('auto');
  const [essenciaInsumoKey, setEssenciaInsumoKey] = useState('');
  const [essenciaNome, setEssenciaNome] = useState('');
  const [essenciaCustoMl, setEssenciaCustoMl] = useState(0);
  const [casaEssencia, setCasaEssencia] = useState('');

  const [concentracao, setConcentracao] = useState('26');
  const [modoCalculoLote, setModoCalculoLote] = useState<'essencia' | 'lote'>('essencia');
  const [volumeLote, setVolumeLote] = useState('100');

  const [baseId, setBaseId] = useState('turbo-nickson-v2');
  const [ingredientesCustom, setIngredientesCustom] = useState<IngredienteCustom[]>(
    DEFAULT_CUSTOM_INGREDIENTS
  );

  const [tamanhosCatalogo, setTamanhosCatalogo] = useState<TamanhoML[]>([30, 50, 100]);
  const [frascosCustom, setFrascosCustom] = useState<Record<'30' | '50' | '100', string>>({
    '30': '',
    '50': '',
    '100': '',
  });
  const [frascosLote, setFrascosLote] = useState<Record<'30' | '50' | '100', number>>({
    '30': 0,
    '50': 0,
    '100': 0,
  });
  const [absorverSobraCusto, setAbsorverSobraCusto] = useState(false);

  const [tipoOnde, setTipoOnde] = useState<TipoFornecedor>('');
  const [linkSite, setLinkSite] = useState('');
  const [nomeVendedor, setNomeVendedor] = useState('');
  const [whatsappVendedor, setWhatsappVendedor] = useState('');

  const [dataInicio, setDataInicio] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [diasTotais, setDiasTotais] = useState(30);
  const [notasOlfativas, setNotasOlfativas] = useState<string[]>([]);
  const [notaInput, setNotaInput] = useState('');

  const [resultado, setResultado] = useState<ResultadoMac>('');
  const [notaSimilaridade, setNotaSimilaridade] = useState(0);
  const [notaProjecao, setNotaProjecao] = useState(0);
  const [notaFixacao, setNotaFixacao] = useState(0);
  const [feedback, setFeedback] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingRecord) {
      setNumeroLote(editingRecord.numeroLote || gerarProximoNumeroLoteMac(maceracoes));
      setNome(editingRecord.nome);
      setInsp(editingRecord.insp);
      setGenero(editingRecord.genero);
      setManipulado(editingRecord.manipulado);
      setEssenciaModoCusto(
        editingRecord.essenciaInsumoKey && editingRecord.essenciaModoCusto !== 'manual'
          ? 'auto'
          : 'manual'
      );
      setEssenciaInsumoKey(editingRecord.essenciaInsumoKey);
      setEssenciaNome(editingRecord.essenciaNome);
      setEssenciaCustoMl(editingRecord.essenciaCustoMl);
      setCasaEssencia(editingRecord.casaEssencia);
      setConcentracao(editingRecord.concentracao || '26');
      setModoCalculoLote(editingRecord.modoCalculoLote || 'essencia');
      setVolumeLote(
        editingRecord.volumeLote ||
          (editingRecord.essenciaLoteMl > 0 ? String(editingRecord.essenciaLoteMl) : '100')
      );
      setBaseId(editingRecord.baseId || 'turbo-nickson-v2');
      setIngredientesCustom(
        editingRecord.ingredientesCustom && editingRecord.ingredientesCustom.length > 0
          ? editingRecord.ingredientesCustom
          : DEFAULT_CUSTOM_INGREDIENTS
      );
      setTamanhosCatalogo(
        editingRecord.tamanhosCatalogo.length > 0 ? editingRecord.tamanhosCatalogo : [50]
      );
      setFrascosCustom({
        '30': editingRecord.frascosCustom?.['30'] || '',
        '50': editingRecord.frascosCustom?.['50'] || '',
        '100': editingRecord.frascosCustom?.['100'] || '',
      });
      setFrascosLote({
        '30': editingRecord.frascosLote?.['30'] || 0,
        '50': editingRecord.frascosLote?.['50'] || 0,
        '100': editingRecord.frascosLote?.['100'] || 0,
      });
      setAbsorverSobraCusto(Boolean(editingRecord.absorverSobraCusto));
      setTipoOnde(editingRecord.tipoOnde || '');
      setLinkSite(editingRecord.linkSite || '');
      setNomeVendedor(editingRecord.nomeVendedor || '');
      setWhatsappVendedor(editingRecord.whatsappVendedor || '');
      setDataInicio(editingRecord.dataInicio || new Date().toISOString().slice(0, 10));
      setDiasTotais(editingRecord.diasTotais || 30);
      setNotasOlfativas(editingRecord.notasOlfativas || []);
      setResultado(editingRecord.resultado || '');
      setNotaSimilaridade(editingRecord.notaSimilaridade || 0);
      setNotaProjecao(editingRecord.notaProjecao || 0);
      setNotaFixacao(editingRecord.notaFixacao || 0);
      setFeedback(editingRecord.feedback || '');
      return;
    }

    if (duplicateSource) {
      setNumeroLote(gerarProximoNumeroLoteMac(maceracoes));
      setNome(`${duplicateSource.nome}`);
      setInsp(duplicateSource.insp);
      setGenero(duplicateSource.genero);
      setManipulado(duplicateSource.manipulado);
      setEssenciaModoCusto(
        duplicateSource.essenciaInsumoKey && duplicateSource.essenciaModoCusto !== 'manual'
          ? 'auto'
          : 'manual'
      );
      setEssenciaInsumoKey(duplicateSource.essenciaInsumoKey);
      setEssenciaNome(duplicateSource.essenciaNome);
      setEssenciaCustoMl(duplicateSource.essenciaCustoMl);
      setCasaEssencia(duplicateSource.casaEssencia);
      setConcentracao(duplicateSource.concentracao || '26');
      setModoCalculoLote(duplicateSource.modoCalculoLote || 'essencia');
      setVolumeLote(duplicateSource.volumeLote || '100');
      setBaseId(duplicateSource.baseId || 'turbo-nickson-v2');
      setIngredientesCustom(
        duplicateSource.ingredientesCustom?.length
          ? duplicateSource.ingredientesCustom
          : DEFAULT_CUSTOM_INGREDIENTS
      );
      setTamanhosCatalogo(
        duplicateSource.tamanhosCatalogo.length > 0
          ? duplicateSource.tamanhosCatalogo
          : [30, 50, 100]
      );
      setFrascosCustom({
        '30': duplicateSource.frascosCustom?.['30'] || '',
        '50': duplicateSource.frascosCustom?.['50'] || '',
        '100': duplicateSource.frascosCustom?.['100'] || '',
      });
      setFrascosLote({
        '30': duplicateSource.frascosLote?.['30'] || 0,
        '50': duplicateSource.frascosLote?.['50'] || 0,
        '100': duplicateSource.frascosLote?.['100'] || 0,
      });
      setAbsorverSobraCusto(Boolean(duplicateSource.absorverSobraCusto));
      setTipoOnde(duplicateSource.tipoOnde || '');
      setLinkSite(duplicateSource.linkSite || '');
      setNomeVendedor(duplicateSource.nomeVendedor || '');
      setWhatsappVendedor(duplicateSource.whatsappVendedor || '');
      setDataInicio(new Date().toISOString().slice(0, 10));
      setDiasTotais(duplicateSource.diasTotais || 30);
      setNotasOlfativas(duplicateSource.notasOlfativas || []);
      setResultado('');
      setNotaSimilaridade(0);
      setNotaProjecao(0);
      setNotaFixacao(0);
      setFeedback('');
      return;
    }

    if (simulatorSeed) {
      setNumeroLote(gerarProximoNumeroLoteMac(maceracoes));
      setNome(simulatorSeed.essenciaNome || '');
      setInsp('');
      setGenero('compartilhado');
      setManipulado('volume');
      setEssenciaModoCusto(simulatorSeed.essenciaModoCusto || 'manual');
      setEssenciaInsumoKey(simulatorSeed.essenciaInsumoKey || '');
      setEssenciaNome(simulatorSeed.essenciaNome || '');
      setEssenciaCustoMl(simulatorSeed.essenciaCustoMl || 0);
      setCasaEssencia('');
      setConcentracao(simulatorSeed.concentracao || '26');
      setModoCalculoLote('essencia');
      setVolumeLote(simulatorSeed.volumeLote || '100');
      setBaseId(simulatorSeed.baseId || 'turbo-nickson-v2');
      setIngredientesCustom(DEFAULT_CUSTOM_INGREDIENTS);
      setTamanhosCatalogo(
        simulatorSeed.tamanhosCatalogo.length > 0
          ? simulatorSeed.tamanhosCatalogo
          : [30, 50, 100]
      );
      setFrascosCustom({
        '30': simulatorSeed.frascosCustom?.['30'] || '',
        '50': simulatorSeed.frascosCustom?.['50'] || '',
        '100': simulatorSeed.frascosCustom?.['100'] || '',
      });
      setFrascosLote({
        '30': simulatorSeed.frascosLote?.['30'] || 0,
        '50': simulatorSeed.frascosLote?.['50'] || 0,
        '100': simulatorSeed.frascosLote?.['100'] || 0,
      });
      setAbsorverSobraCusto(Boolean(simulatorSeed.absorverSobraCusto));
      setTipoOnde('');
      setLinkSite('');
      setNomeVendedor('');
      setWhatsappVendedor('');
      setDataInicio(new Date().toISOString().slice(0, 10));
      setDiasTotais(30);
      setNotasOlfativas([]);
      setResultado('');
      setNotaSimilaridade(0);
      setNotaProjecao(0);
      setNotaFixacao(0);
      setFeedback('');
      return;
    }

    setNumeroLote(gerarProximoNumeroLoteMac(maceracoes));
    setNome('');
    setInsp('');
    setGenero('compartilhado');
    setManipulado('volume');
    setEssenciaModoCusto(essenciasDisponiveis.length > 0 ? 'auto' : 'manual');
    setEssenciaInsumoKey('');
    setEssenciaNome('');
    setEssenciaCustoMl(0);
    setCasaEssencia('');
    setConcentracao('26');
    setModoCalculoLote('essencia');
    setVolumeLote('100');
    setBaseId('turbo-nickson-v2');
    setIngredientesCustom(DEFAULT_CUSTOM_INGREDIENTS);
    setTamanhosCatalogo([30, 50, 100]);
    setFrascosCustom({ '30': '', '50': '', '100': '' });
    setFrascosLote({ '30': 0, '50': 0, '100': 0 });
    setAbsorverSobraCusto(false);
    setTipoOnde('');
    setLinkSite('');
    setNomeVendedor('');
    setWhatsappVendedor('');
    setDataInicio(new Date().toISOString().slice(0, 10));
    setDiasTotais(30);
    setNotasOlfativas([]);
    setResultado('');
    setNotaSimilaridade(0);
    setNotaProjecao(0);
    setNotaFixacao(0);
    setFeedback('');
  }, [open, editingRecord, duplicateSource, simulatorSeed, maceracoes, essenciasDisponiveis.length]);

  const notaMediaCalc = useMemo(() => {
    const vals = [notaSimilaridade, notaProjecao, notaFixacao].filter((v) => v > 0);
    if (vals.length === 0) return 0;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
  }, [notaSimilaridade, notaProjecao, notaFixacao]);

  const somaCustomPct = useMemo(
    () => ingredientesCustom.reduce((s, it) => s + Number(it.pct || 0), 0),
    [ingredientesCustom]
  );

  const previewCusto = useMemo(() => {
    return calcularCustoPerfumeCatalogo(
      {
        baseId,
        ingredientesCustom: baseId === 'propria' ? ingredientesCustom : null,
        concentracao,
        essenciaInsumoKey: essenciaModoCusto === 'auto' ? essenciaInsumoKey : '',
        essenciaModoCusto,
        essenciaCustoMl,
        volumeLote,
        modoCalculoLote,
        frascosLote,
        absorverSobraCusto,
        tamanhosCatalogo,
        frascosCustom,
      },
      compras,
      costConfig,
      indice
    );
  }, [
    baseId,
    ingredientesCustom,
    concentracao,
    essenciaModoCusto,
    essenciaInsumoKey,
    essenciaCustoMl,
    volumeLote,
    modoCalculoLote,
    frascosLote,
    absorverSobraCusto,
    tamanhosCatalogo,
    frascosCustom,
    compras,
    costConfig,
    indice,
  ]);

  const baseCostInfo = useMemo(
    () =>
      calcularCustoBaseMac(
        baseId,
        costConfig,
        indice,
        baseId === 'propria' ? ingredientesCustom : null
      ),
    [baseId, costConfig, indice, ingredientesCustom]
  );

  const dataFinalPreview = useMemo(
    () => calcularDataFinalMac(dataInicio, diasTotais),
    [dataInicio, diasTotais]
  );

  if (!open) return null;

  const handleSelectEssenciaInsumo = (key: string) => {
    setEssenciaInsumoKey(key);
    const found = essenciasDisponiveis.find((x) => x.itemKey === key);
    if (found) {
      const cleaned = limparNomeEssenciaSelect(found.nome);
      setEssenciaNome(cleaned);
      if (!nome.trim()) setNome(cleaned);
      if (found.custoUnit > 0) setEssenciaCustoMl(Number(found.custoUnit.toFixed(4)));
      if (found.fornecedor && !casaEssencia.trim()) setCasaEssencia(found.fornecedor);
    }
  };

  const handleToggleTamanho = (tam: TamanhoML) => {
    setTamanhosCatalogo((prev) => {
      if (prev.includes(tam)) {
        if (prev.length === 1) return prev;
        return prev.filter((t) => t !== tam);
      }
      return [...prev, tam].sort((a, b) => a - b);
    });
  };

  const handleMaxFrasco = (tam: TamanhoML) => {
    const volLote = previewCusto.custoLote?.volumeMl || 0;
    if (volLote <= 0) return;
    const outrosMl =
      (tam === 30 ? 0 : frascosLote['30'] * 30) +
      (tam === 50 ? 0 : frascosLote['50'] * 50) +
      (tam === 100 ? 0 : frascosLote['100'] * 100);
    const restante = Math.max(0, volLote - outrosMl);
    const maxQtd = Math.floor((restante + 0.01) / tam);
    setFrascosLote((prev) => ({ ...prev, [String(tam)]: maxQtd }));
  };

  const handleToggleNota = (nota: string) => {
    setNotasOlfativas((prev) =>
      prev.includes(nota) ? prev.filter((n) => n !== nota) : [...prev, nota]
    );
  };

  const handleAddNotaCustom = () => {
    const clean = notaInput.trim();
    if (!clean) return;
    if (!notasOlfativas.includes(clean)) {
      setNotasOlfativas((prev) => [...prev, clean]);
    }
    setNotaInput('');
  };

  const handleAddIngCustom = () => {
    setIngredientesCustom((prev) => [...prev, { nome: '', pct: 0 }]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nome.trim()) {
      setError('Informe o nome do perfume.');
      return;
    }
    if (!insp.trim()) {
      setError('Informe em qual fragrância este lote foi inspirado (ou "Criação Autoral").');
      return;
    }
    if (!baseId) {
      setError('Selecione uma base para a maceração.');
      return;
    }
    if (baseId === 'propria' && Math.abs(somaCustomPct - 100) > 0.2) {
      setError(
        `A soma da Base Própria está em ${somaCustomPct.toFixed(1)}%. Ajuste para fechar 100%.`
      );
      return;
    }

    const baseDef = buscarBaseMacPorId(baseId);
    const baseNomeFinal =
      baseId === 'propria'
        ? 'Base Própria'
        : baseDef?.nomeFicha || baseDef?.nome || baseId;
    const baseDetalhesFinal =
      baseId === 'propria'
        ? ingredientesCustom
            .filter((i) => i.nome.trim() && i.pct > 0)
            .map((i) => `${i.pct}% ${i.nome.trim()}`)
            .join('\n')
        : baseDef?.detalhes || '';

    setSaving(true);
    try {
      await saveMaceracao(
        uid,
        {
          numeroLote: numeroLote.trim() || gerarProximoNumeroLoteMac(maceracoes),
          nome: nome.trim(),
          insp: insp.trim(),
          genero,
          essenciaInsumoKey: essenciaModoCusto === 'auto' ? essenciaInsumoKey : '',
          essenciaNome: essenciaNome.trim() || nome.trim(),
          essenciaCustoMl:
            essenciaModoCusto === 'auto' && previewCusto.essenciaMl > 0
              ? previewCusto.essenciaMl
              : essenciaCustoMl,
          essenciaModoCusto,
          casaEssencia: casaEssencia.trim(),
          concentracao: concentracao.trim() || '26',
          volumeLote: volumeLote.trim() || '100',
          essenciaLoteMl: previewCusto.custoLote?.volEssLote || 0,
          modoCalculoLote,
          manipulado,
          tipoOnde,
          linkSite,
          nomeVendedor,
          whatsappVendedor,
          baseId,
          baseNome: baseNomeFinal,
          baseDetalhes: baseDetalhesFinal,
          ingredientesCustom: baseId === 'propria' ? ingredientesCustom : null,
          tamanhosCatalogo,
          frascosCustom,
          frascosLote,
          absorverSobraCusto,
          dataInicio,
          diasTotais: Math.max(1, Number(diasTotais || 30)),
          notasOlfativas,
          resultado,
          notaSimilaridade,
          notaProjecao,
          notaFixacao,
          notaMedia: notaMediaCalc,
          feedback,
        },
        editingRecord
      );
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível salvar o lote de maceração.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#1a1a1a] border border-[#c9a227] rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-[#eeeeee]">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#d4af37]/25 bg-[#151515] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
              {editingRecord
                ? 'Editar Lote'
                : duplicateSource
                  ? 'Duplicar Lote'
                  : simulatorSeed
                    ? 'Lote a partir do Simulador'
                    : 'Novo Lote de Maceração'}
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#f5d97a]">
              {editingRecord ? editingRecord.nome : 'Registrar Maceração'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#3a3a3a] text-[#f5d97a] hover:bg-[#222222] cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6">
          {error && (
            <div className="p-3 rounded-lg border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
              {error}
            </div>
          )}

          {/* 1. Identificação */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              1. Identificação do Lote
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Nº do Lote
                </label>
                <input
                  type="text"
                  value={numeroLote}
                  onChange={(e) => setNumeroLote(e.target.value)}
                  placeholder="LOTE-001"
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Nome do Perfume *
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Elysium Intense"
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Inspirado em *
                </label>
                <input
                  type="text"
                  required
                  value={insp}
                  onChange={(e) => setInsp(e.target.value)}
                  placeholder="Ex.: Sauvage Elixir / Autoral"
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Gênero
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'masculino', label: 'Masculino' },
                      { id: 'feminino', label: 'Feminino' },
                      { id: 'compartilhado', label: 'Compartilhado' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGenero(g.id)}
                      className={`py-2 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        genero === g.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Manipulado por
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'volume', label: 'Volume (ml)' },
                      { id: 'peso', label: 'Peso / Balança (g)' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setManipulado(m.id)}
                      className={`py-2 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                        manipulado === m.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Essência & Origem */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                2. Essência & Fornecedor
              </h3>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setEssenciaModoCusto('auto')}
                  disabled={essenciasDisponiveis.length === 0}
                  className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer disabled:opacity-40 ${
                    essenciaModoCusto === 'auto'
                      ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                      : 'bg-[#111111] text-[#aaaaaa] border-[#333333]'
                  }`}
                >
                  Puxar dos Insumos ({essenciasDisponiveis.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEssenciaModoCusto('manual')}
                  className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                    essenciaModoCusto === 'manual'
                      ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                      : 'bg-[#111111] text-[#aaaaaa] border-[#333333]'
                  }`}
                >
                  Informar Manual
                </button>
              </div>
            </div>

            {essenciaModoCusto === 'auto' && essenciasDisponiveis.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Essência Cadastrada em Insumos
                  </label>
                  <select
                    value={essenciaInsumoKey}
                    onChange={(e) => handleSelectEssenciaInsumo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                  >
                    <option value="">Selecione uma essência...</option>
                    {essenciasDisponiveis.map((es) => (
                      <option key={es.itemKey} value={es.itemKey}>
                        {es.nome} ({es.quantidade || 'sem qtd'} ·{' '}
                        {es.temMedida ? formatMlCost(es.custoUnit) : formatCurrency(es.custoEfetivo)}
                        )
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Casa / Origem
                  </label>
                  <input
                    type="text"
                    list="casas-essencia-list"
                    value={casaEssencia}
                    onChange={(e) => setCasaEssencia(e.target.value)}
                    placeholder="Ex.: Symrise, Atenas"
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Nome da Essência
                  </label>
                  <input
                    type="text"
                    value={essenciaNome}
                    onChange={(e) => setEssenciaNome(e.target.value)}
                    placeholder="Ex.: Essência Bleu"
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Custo por ml
                  </label>
                  <CurrencyInput value={essenciaCustoMl} onChange={setEssenciaCustoMl} />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Casa / Origem
                  </label>
                  <input
                    type="text"
                    list="casas-essencia-list"
                    value={casaEssencia}
                    onChange={(e) => setCasaEssencia(e.target.value)}
                    placeholder="Ex.: Az Fragrâncias"
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
              </div>
            )}

            <datalist id="casas-essencia-list">
              {CASAS_FIXAS_MAC.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Canal do fornecedor (opcional)
                </label>
                <select
                  value={tipoOnde}
                  onChange={(e) => setTipoOnde(e.target.value as TipoFornecedor)}
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                >
                  <option value="">Não informado</option>
                  <option value="site">Site / Loja Online</option>
                  <option value="vendedor">Vendedor / WhatsApp</option>
                </select>
              </div>
              {tipoOnde === 'site' && (
                <div className="sm:col-span-8">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Link do Site
                  </label>
                  <input
                    type="text"
                    value={linkSite}
                    onChange={(e) => setLinkSite(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
              )}
              {tipoOnde === 'vendedor' && (
                <>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Nome do Vendedor
                    </label>
                    <input
                      type="text"
                      value={nomeVendedor}
                      onChange={(e) => setNomeVendedor(e.target.value)}
                      placeholder="Contato"
                      className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      WhatsApp
                    </label>
                    <input
                      type="text"
                      value={whatsappVendedor}
                      onChange={(e) => setWhatsappVendedor(e.target.value)}
                      placeholder="11999999999"
                      className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-white focus:outline-none focus:border-[#c9a227]"
                    />
                  </div>
                </>
              )}
            </div>
          </section>

          {/* 3. Concentração, Base e Rendimento */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              3. Fórmula, Base e Rendimento do Lote
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Concentração de Essência (%)
                </label>
                <div className="flex items-center gap-1.5">
                  {['25', '26', '27'].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setConcentracao(pct)}
                      className={`px-2.5 py-2 rounded-lg border font-mono text-xs font-bold cursor-pointer ${
                        concentracao === pct
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333]'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="text"
                    value={concentracao}
                    onChange={(e) => setConcentracao(e.target.value)}
                    placeholder="26"
                    className="w-20 px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Calcular lote por
                </label>
                <select
                  value={modoCalculoLote}
                  onChange={(e) =>
                    setModoCalculoLote(e.target.value === 'lote' ? 'lote' : 'essencia')
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                >
                  <option value="essencia">Qtd. de essência usada</option>
                  <option value="lote">Volume final desejado</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  {modoCalculoLote === 'essencia' ? 'Essência (ml ou g)' : 'Total do Lote (ml)'}
                </label>
                <input
                  type="text"
                  value={volumeLote}
                  onChange={(e) => setVolumeLote(e.target.value)}
                  placeholder="100"
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            </div>

            {previewCusto.custoLote && (
              <div className="p-3.5 rounded-xl border border-[#d4af37]/35 bg-[#101010] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[#999999]">Rendimento do lote: </span>
                  <strong className="font-mono text-[#f5d97a]">
                    {formatVolumeMl(previewCusto.custoLote.volumeMl)}ml
                  </strong>
                  <span className="text-[#999999] ml-2">
                    ({formatVolumeMl(previewCusto.custoLote.volEssLote)}ml essência +{' '}
                    {formatVolumeMl(previewCusto.custoLote.volBaseLote)}ml base)
                  </span>
                </div>
                <div className="font-mono font-bold text-[#25D366]">
                  Líquido: {formatCurrency(previewCusto.custoLote.totalLiquido)}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Base Utilizada *
              </label>
              <select
                value={baseId}
                onChange={(e) => setBaseId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
              >
                {BASES_MAC.map((b) => {
                  const calc = calcularCustoBaseMac(
                    b.id,
                    costConfig,
                    indice,
                    b.id === 'propria' ? ingredientesCustom : null
                  );
                  return (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                      {calc.custoPorMl > 0 ? ` · ${formatMlCost(calc.custoPorMl)}` : ''}
                    </option>
                  );
                })}
                {BASES_MAC_LEGADO.some((b) => b.id === baseId) &&
                  BASES_MAC_LEGADO.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nome}
                    </option>
                  ))}
              </select>
              {baseCostInfo.custoPorMl > 0 && (
                <p className="text-[11px] text-[#25D366] mt-1 font-mono">
                  Custo da base: {formatMlCost(baseCostInfo.custoPorMl)} · 1L ={' '}
                  {formatCurrency(baseCostInfo.custoPorLitro)}
                </p>
              )}
            </div>

            {baseId === 'propria' && (
              <div className="p-3.5 rounded-xl border border-[#333333] bg-[#111111] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#f5d97a]">
                    Ingredientes da Base Própria
                  </span>
                  <span
                    className={`font-mono text-xs font-bold ${
                      Math.abs(somaCustomPct - 100) <= 0.2
                        ? 'text-[#25D366]'
                        : 'text-[#ff6b6b]'
                    }`}
                  >
                    Soma: {somaCustomPct.toFixed(1)}%
                  </span>
                </div>
                {ingredientesCustom.map((ing, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ing.nome}
                      onChange={(e) =>
                        setIngredientesCustom((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, nome: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Ingrediente"
                      className="flex-1 px-2.5 py-1.5 rounded-md border border-[#3a3a3a] bg-[#151515] text-xs text-white"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={ing.pct}
                        onChange={(e) =>
                          setIngredientesCustom((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, pct: Number(e.target.value || 0) } : row
                            )
                          )
                        }
                        className="w-20 px-2.5 py-1.5 rounded-md border border-[#3a3a3a] bg-[#151515] font-mono text-xs text-[#f5d97a]"
                      />
                      <span className="text-xs text-[#888888]">%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setIngredientesCustom((prev) => prev.filter((_, i) => i !== idx))
                      }
                      disabled={ingredientesCustom.length <= 1}
                      className="p-1.5 text-[#ff6b6b] hover:bg-[#c94a4a]/15 rounded disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleAddIngCustom}
                  className="inline-flex items-center gap-1 text-xs text-[#f5d97a] hover:underline font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar ingrediente
                </button>
              </div>
            )}
          </section>

          {/* 4. Envase, Frascos e Sobra */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              4. Frascos do Lote e Custos por Tamanho
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {([30, 50, 100] as TamanhoML[]).map((tam) => {
                const key = String(tam) as '30' | '50' | '100';
                const ativo = tamanhosCatalogo.includes(tam);
                const breakdown = previewCusto.tamanhos[tam];
                return (
                  <div
                    key={tam}
                    className={`p-3 rounded-xl border transition-colors ${
                      ativo
                        ? 'bg-[#111111] border-[#c9a227]/70'
                        : 'bg-[#101010] border-[#2a2a2a] opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-[#eeeeee] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ativo}
                          onChange={() => handleToggleTamanho(tam)}
                          className="accent-[#c9a227]"
                        />
                        <span>Frasco {tam}ml</span>
                      </label>
                      <span className="font-mono text-xs font-bold text-[#25D366]">
                        {formatCurrency(breakdown.total)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mb-2">
                      <span className="text-[11px] text-[#999999]">Qtd lote:</span>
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
                        className="w-16 px-2 py-1 rounded border border-[#3a3a3a] font-mono text-xs bg-[#0b0b0b] text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleMaxFrasco(tam)}
                        className="px-2 py-1 rounded border border-[#c9a227]/45 bg-[#c9a227]/10 text-[10px] font-bold text-[#f5d97a] hover:bg-[#c9a227]/20 cursor-pointer"
                      >
                        Máx
                      </button>
                    </div>

                    {frascosDisponiveis.length > 0 && (
                      <select
                        value={frascosCustom[key]}
                        onChange={(e) =>
                          setFrascosCustom((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full px-2 py-1 rounded border border-[#333333] text-[11px] text-[#cccccc] bg-[#161616]"
                      >
                        <option value="">Frasco padrão ({tam}ml)</option>
                        {frascosDisponiveis.map((f) => (
                          <option key={f.itemKey} value={f.itemKey}>
                            {f.nome} ({formatCurrency(f.custoUnit)}/un)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}
            </div>

            {previewCusto.custoLote && previewCusto.volumeEnvasado > 0 && (
              <div className="p-3 rounded-xl border border-[#2c2c2c] bg-[#111111] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[#999999]">Envasado: </span>
                  <strong className="font-mono text-white">
                    {formatVolumeMl(previewCusto.volumeEnvasado)}ml
                  </strong>
                  <span className="mx-2 text-[#555555]">·</span>
                  <span className="text-[#999999]">Sobra: </span>
                  <strong
                    className={`font-mono ${
                      previewCusto.sobraMl < 0 ? 'text-[#ff6b6b]' : 'text-[#f5d97a]'
                    }`}
                  >
                    {formatVolumeMl(previewCusto.sobraMl)}ml
                  </strong>
                  {previewCusto.custoSobra > 0 && (
                    <span className="text-[#999999] ml-1">
                      ({formatCurrency(previewCusto.custoSobra)})
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#25D366] font-semibold">
                  <input
                    type="checkbox"
                    checked={absorverSobraCusto}
                    onChange={(e) => setAbsorverSobraCusto(e.target.checked)}
                    className="accent-[#25D366]"
                  />
                  <span>Jogar sobra do líquido no custo dos frascos</span>
                </label>
              </div>
            )}

            {previewCusto.faltas.length > 0 && (
              <div className="p-3 rounded-lg border border-[#ff9800]/45 bg-[#ff9800]/10 text-xs text-[#ffb74d] flex flex-wrap items-center justify-between gap-2">
                <span>Itens sem preço: {previewCusto.faltas.join(' · ')}</span>
                {onOpenCustos && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCustos();
                    }}
                    className="underline font-bold text-[#f5d97a] cursor-pointer"
                  >
                    Configurar em Insumos → Custos
                  </button>
                )}
              </div>
            )}
          </section>

          {/* 5. Cronograma de Maceração */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              5. Cronograma e Pirâmide / Notas Olfativas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Data de Início
                </label>
                <input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Meta de Dias (Maceração)
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={diasTotais}
                  onChange={(e) => setDiasTotais(Math.max(1, Number(e.target.value || 30)))}
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a]"
                />
              </div>
              <div className="p-2.5 rounded-lg border border-[#d4af37]/35 bg-[#101010] flex flex-col justify-center">
                <span className="text-[11px] text-[#999999]">Previsão de Término</span>
                <span className="font-mono text-sm font-bold text-[#f5d97a]">
                  {dataFinalPreview.formatted}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1.5">
                Notas Olfativas
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {NOTAS_SUGERIDAS_MAC.map((nota) => {
                  const sel = notasOlfativas.includes(nota);
                  return (
                    <button
                      key={nota}
                      type="button"
                      onClick={() => handleToggleNota(nota)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                        sel
                          ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227]'
                          : 'bg-[#111111] text-[#cccccc] border-[#333333] hover:border-[#c9a227]'
                      }`}
                    >
                      {nota}
                    </button>
                  );
                })}
                {notasOlfativas
                  .filter((n) => !NOTAS_SUGERIDAS_MAC.includes(n))
                  .map((nota) => (
                    <button
                      key={nota}
                      type="button"
                      onClick={() => handleToggleNota(nota)}
                      className="px-2.5 py-1 rounded-md text-xs font-semibold border bg-[#f5d97a] text-[#0d0d0d] border-[#f5d97a] cursor-pointer"
                    >
                      {nota} ×
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={notaInput}
                  onChange={(e) => setNotaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNotaCustom();
                    }
                  }}
                  placeholder="Adicionar outra nota olfativa..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleAddNotaCustom}
                  className="px-3 py-1.5 rounded-lg border border-[#c9a227]/50 bg-[#151515] text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227]/15 cursor-pointer"
                >
                  Adicionar
                </button>
              </div>
            </div>
          </section>

          {/* 6. Avaliação / Feedback */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                6. Avaliação & Impressões (opcional)
              </h3>
              {notaMediaCalc > 0 && (
                <span className="font-mono text-xs font-bold text-[#f5d97a] inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#c9a227]" />
                  Média: {notaMediaCalc.toFixed(1)}/10
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'Similaridade', value: notaSimilaridade, setter: setNotaSimilaridade },
                { label: 'Projeção', value: notaProjecao, setter: setNotaProjecao },
                { label: 'Fixação', value: notaFixacao, setter: setNotaFixacao },
              ].map((s) => (
                <div key={s.label} className="p-2.5 rounded-lg border border-[#2c2c2c] bg-[#111111]">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#aaaaaa]">{s.label}</span>
                    <span className="font-mono font-bold text-[#f5d97a]">{s.value}/10</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={s.value}
                    onChange={(e) => s.setter(Number(e.target.value))}
                    className="w-full accent-[#c9a227]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Veredito
                </label>
                <select
                  value={resultado}
                  onChange={(e) => setResultado(e.target.value as ResultadoMac)}
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white"
                >
                  <option value="">Em avaliação</option>
                  <option value="aprovado">Aprovado</option>
                  <option value="reprovado">Reprovado / Ajustar</option>
                </select>
              </div>
              <div className="sm:col-span-8">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Observações da formulação
                </label>
                <textarea
                  rows={2}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Notas sobre saída, corpo, cor do líquido ou ajustes futuros..."
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
              </div>
            </div>
          </section>
        </form>

        {/* Footer */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#d4af37]/25 bg-[#151515] flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#555555] text-xs font-bold text-[#bbbbbb] hover:text-white cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-6 py-2.5 rounded-full bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? 'Salvando...'
              : editingRecord
                ? 'Salvar Alterações'
                : 'Salvar Maceração'}
          </button>
        </div>
      </div>
    </div>
  );
};
