import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, ChevronUp, Info, Plus, Sparkles, Trash2, X } from 'lucide-react';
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
  parseDecimalInput,
  parseQuantidadeInsumo,
  sanitizeDecimalInput,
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

interface IngredienteCustomDraft {
  nome: string;
  pctText: string;
}

const DEFAULT_CUSTOM_INGREDIENTS: IngredienteCustomDraft[] = [
  { nome: 'Álcool 96 GL', pctText: '92' },
  { nome: 'Água Deionizada', pctText: '4' },
  { nome: 'Propanediol (Propilenoglicol)', pctText: '4' },
];

function toCustomDrafts(items: IngredienteCustom[]): IngredienteCustomDraft[] {
  return items.map((it) => ({
    nome: it.nome || '',
    pctText: it.pct > 0 ? String(it.pct) : '',
  }));
}

const FIELD_LABELS: Record<string, string> = {
  numeroLote: 'Nº do Lote',
  insp: 'Inspirado em',
  genero: 'Gênero',
  manipulado: 'Manipulado por',
  essenciaInsumoKey: 'Essência em Insumos',
  essenciaNome: 'Nome da Essência',
  essenciaValorTotal: 'Valor pago na essência',
  essenciaQtdTotal: 'Qtd total da essência',
  casaEssencia: 'Casa / Origem',
  concentracao: 'Concentração (%)',
  volumeLote: 'Qtd / Volume do lote',
  baseId: 'Base Utilizada',
  basePropria: 'Ingredientes da Base Própria',
  tamanhosCatalogo: 'Frascos do Lote (Seção 4)',
  dataInicio: 'Data de Início',
  diasTotais: 'Meta de Dias',
};

function formatModalSaveError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        return `Não foi possível salvar no banco de dados (${parsed.error}). Recarregue a página e tente novamente.`;
      }
    } catch {
      // fallback below
    }
  }
  return raw || 'Não foi possível salvar o lote de maceração.';
}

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
  const formScrollRef = useRef<HTMLFormElement>(null);
  const initSessionRef = useRef('');

  const [numeroLote, setNumeroLote] = useState('');
  const [nome, setNome] = useState('');
  const [insp, setInsp] = useState('');
  const [genero, setGenero] = useState<GeneroPerfume | ''>('');
  const [manipulado, setManipulado] = useState<ManipuladoPor>('volume');

  const [essenciaModoCusto, setEssenciaModoCusto] = useState<'auto' | 'manual'>('auto');
  const [essenciaInsumoKey, setEssenciaInsumoKey] = useState('');
  const [essenciaNome, setEssenciaNome] = useState('');
  const [essenciaValorTotal, setEssenciaValorTotal] = useState(0);
  const [essenciaQtdTotalInput, setEssenciaQtdTotalInput] = useState('');
  const [casaEssencia, setCasaEssencia] = useState('');

  const [concentracao, setConcentracao] = useState('');
  const [modoCalculoLote, setModoCalculoLote] = useState<'essencia' | 'lote'>('essencia');
  const [volumeLote, setVolumeLote] = useState('100');

  const [baseId, setBaseId] = useState('clean-nickson');
  const [baseExpanded, setBaseExpanded] = useState(false);
  const [ingredientesDraft, setIngredientesDraft] = useState<IngredienteCustomDraft[]>(
    DEFAULT_CUSTOM_INGREDIENTS
  );

  const [frascosExpanded, setFrascosExpanded] = useState(false);
  const [tamanhosCatalogo, setTamanhosCatalogo] = useState<TamanhoML[]>([]);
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
  const [diasTotais, setDiasTotais] = useState('30');
  const [notasOlfativas, setNotasOlfativas] = useState<string[]>([]);
  const [notaInput, setNotaInput] = useState('');

  const [resultado, setResultado] = useState<ResultadoMac>('');
  const [notaSimilaridade, setNotaSimilaridade] = useState(0);
  const [notaProjecao, setNotaProjecao] = useState(0);
  const [notaFixacao, setNotaFixacao] = useState(0);
  const [feedback, setFeedback] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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

  const essenciaQtdTotal = useMemo(
    () => parseDecimalInput(essenciaQtdTotalInput),
    [essenciaQtdTotalInput]
  );

  // Automatic calculation for manual essence mode
  const essenciaCustoMlCalculado = useMemo(() => {
    if (essenciaValorTotal > 0 && essenciaQtdTotal > 0) {
      return essenciaValorTotal / essenciaQtdTotal;
    }
    return 0;
  }, [essenciaValorTotal, essenciaQtdTotal]);

  const disponivelPorTam = useMemo(() => {
    const baseSim = calcularCustoPerfumeCatalogo(
      { baseId: 'clean-nickson', tamanhosCatalogo: [30, 50, 100], frascosCustom },
      compras,
      costConfig,
      indice
    );
    return {
      30: baseSim.emb.frasco30.custoUn > 0 || frascosDisponiveis.length > 0,
      50: baseSim.emb.frasco50.custoUn > 0 || frascosDisponiveis.length > 0,
      100: baseSim.emb.frasco100.custoUn > 0 || frascosDisponiveis.length > 0,
      padrao30: baseSim.emb.frasco30.custoUn > 0,
      padrao50: baseSim.emb.frasco50.custoUn > 0,
      padrao100: baseSim.emb.frasco100.custoUn > 0,
    };
  }, [compras, costConfig, indice, frascosCustom, frascosDisponiveis.length]);

  const temAlgumFrascoCadastrado =
    disponivelPorTam[30] || disponivelPorTam[50] || disponivelPorTam[100];

  useEffect(() => {
    if (!open) {
      initSessionRef.current = '';
      return;
    }
    const sessionKey = editingRecord
      ? `edit:${editingRecord.id}`
      : duplicateSource
        ? `dup:${duplicateSource.id}`
        : simulatorSeed
          ? `sim:${simulatorSeed.baseId}:${simulatorSeed.volumeLote}`
          : 'new';
    if (initSessionRef.current === sessionKey) return;
    initSessionRef.current = sessionKey;

    setError(null);
    setFieldErrors({});
    setBaseExpanded(false);
    setFrascosExpanded(false);

    if (editingRecord) {
      setNumeroLote(editingRecord.numeroLote || gerarProximoNumeroLoteMac(maceracoes));
      setNome(editingRecord.nome || '');
      setInsp(editingRecord.insp || '');
      setGenero(editingRecord.genero || '');
      setManipulado(editingRecord.manipulado || 'volume');
      const insumoAindaExiste =
        Boolean(editingRecord.essenciaInsumoKey) &&
        essenciasDisponiveis.some((x) => x.itemKey === editingRecord.essenciaInsumoKey);
      const modo =
        insumoAindaExiste && editingRecord.essenciaModoCusto !== 'manual'
          ? 'auto'
          : 'manual';
      setEssenciaModoCusto(modo);
      setEssenciaInsumoKey(insumoAindaExiste ? editingRecord.essenciaInsumoKey : '');
      setEssenciaNome(editingRecord.essenciaNome || '');
      if (modo === 'manual' && editingRecord.essenciaCustoMl > 0) {
        setEssenciaQtdTotalInput('100');
        setEssenciaValorTotal(Number((editingRecord.essenciaCustoMl * 100).toFixed(2)));
      } else {
        setEssenciaQtdTotalInput('');
        setEssenciaValorTotal(0);
      }
      setCasaEssencia(editingRecord.casaEssencia || '');
      setConcentracao(editingRecord.concentracao || '');
      setModoCalculoLote(editingRecord.modoCalculoLote || 'essencia');
      setVolumeLote(
        editingRecord.volumeLote ||
          (editingRecord.essenciaLoteMl > 0 ? String(editingRecord.essenciaLoteMl) : '100')
      );
      setBaseId(editingRecord.baseId || 'clean-nickson');
      setIngredientesDraft(
        editingRecord.ingredientesCustom && editingRecord.ingredientesCustom.length > 0
          ? toCustomDrafts(editingRecord.ingredientesCustom)
          : DEFAULT_CUSTOM_INGREDIENTS
      );
      setTamanhosCatalogo(
        temAlgumFrascoCadastrado ? editingRecord.tamanhosCatalogo || [] : []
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
      setDiasTotais(String(editingRecord.diasTotais || 30));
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
      setNome(duplicateSource.nome || '');
      setInsp(duplicateSource.insp || '');
      setGenero(duplicateSource.genero || '');
      setManipulado(duplicateSource.manipulado || 'volume');
      const modo =
        duplicateSource.essenciaInsumoKey && duplicateSource.essenciaModoCusto !== 'manual'
          ? 'auto'
          : 'manual';
      setEssenciaModoCusto(modo);
      setEssenciaInsumoKey(duplicateSource.essenciaInsumoKey || '');
      setEssenciaNome(duplicateSource.essenciaNome || '');
      if (modo === 'manual' && duplicateSource.essenciaCustoMl > 0) {
        setEssenciaQtdTotalInput('100');
        setEssenciaValorTotal(Number((duplicateSource.essenciaCustoMl * 100).toFixed(2)));
      } else {
        setEssenciaQtdTotalInput('');
        setEssenciaValorTotal(0);
      }
      setCasaEssencia(duplicateSource.casaEssencia || '');
      setConcentracao(duplicateSource.concentracao || '');
      setModoCalculoLote(duplicateSource.modoCalculoLote || 'essencia');
      setVolumeLote(duplicateSource.volumeLote || '100');
      setBaseId(duplicateSource.baseId || 'clean-nickson');
      setIngredientesDraft(
        duplicateSource.ingredientesCustom?.length
          ? toCustomDrafts(duplicateSource.ingredientesCustom)
          : DEFAULT_CUSTOM_INGREDIENTS
      );
      setTamanhosCatalogo(
        temAlgumFrascoCadastrado ? duplicateSource.tamanhosCatalogo || [] : []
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
      setDiasTotais(String(duplicateSource.diasTotais || 30));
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
      setGenero('');
      setManipulado('volume');
      const modo = simulatorSeed.essenciaModoCusto || 'manual';
      setEssenciaModoCusto(modo);
      setEssenciaInsumoKey(simulatorSeed.essenciaInsumoKey || '');
      setEssenciaNome(simulatorSeed.essenciaNome || '');
      if (modo === 'manual' && (simulatorSeed.essenciaCustoMl || 0) > 0) {
        setEssenciaQtdTotalInput('100');
        setEssenciaValorTotal(
          Number(((simulatorSeed.essenciaCustoMl || 0) * 100).toFixed(2))
        );
      } else {
        setEssenciaQtdTotalInput('');
        setEssenciaValorTotal(0);
      }
      setCasaEssencia('');
      setConcentracao(simulatorSeed.concentracao || '');
      setModoCalculoLote('essencia');
      setVolumeLote(simulatorSeed.volumeLote || '100');
      setBaseId(simulatorSeed.baseId || 'clean-nickson');
      setIngredientesDraft(DEFAULT_CUSTOM_INGREDIENTS);
      setTamanhosCatalogo(
        temAlgumFrascoCadastrado ? simulatorSeed.tamanhosCatalogo || [] : []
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
      setDiasTotais('30');
      setNotasOlfativas([]);
      setResultado('');
      setNotaSimilaridade(0);
      setNotaProjecao(0);
      setNotaFixacao(0);
      setFeedback('');
      return;
    }

    // Default values for a brand-new maceration
    setNumeroLote(gerarProximoNumeroLoteMac(maceracoes));
    setNome('');
    setInsp('');
    setGenero('');
    setManipulado('volume');
    setEssenciaModoCusto(essenciasDisponiveis.length > 0 ? 'auto' : 'manual');
    setEssenciaInsumoKey('');
    setEssenciaNome('');
    setEssenciaValorTotal(0);
    setEssenciaQtdTotalInput('');
    setCasaEssencia('');
    setConcentracao('');
    setModoCalculoLote('essencia');
    setVolumeLote('100');
    setBaseId('clean-nickson');
    setIngredientesDraft(DEFAULT_CUSTOM_INGREDIENTS);
    const defaultTams: TamanhoML[] = [];
    if (temAlgumFrascoCadastrado) {
      if (disponivelPorTam.padrao30) defaultTams.push(30);
      if (disponivelPorTam.padrao50) defaultTams.push(50);
      if (disponivelPorTam.padrao100) defaultTams.push(100);
    }
    setTamanhosCatalogo(defaultTams);
    setFrascosCustom({ '30': '', '50': '', '100': '' });
    setFrascosLote({ '30': 0, '50': 0, '100': 0 });
    setAbsorverSobraCusto(false);
    setTipoOnde('');
    setLinkSite('');
    setNomeVendedor('');
    setWhatsappVendedor('');
    setDataInicio(new Date().toISOString().slice(0, 10));
    setDiasTotais('30');
    setNotasOlfativas([]);
    setResultado('');
    setNotaSimilaridade(0);
    setNotaProjecao(0);
    setNotaFixacao(0);
    setFeedback('');
  }, [
    open,
    editingRecord,
    duplicateSource,
    simulatorSeed,
    maceracoes,
    essenciasDisponiveis,
    temAlgumFrascoCadastrado,
    disponivelPorTam.padrao30,
    disponivelPorTam.padrao50,
    disponivelPorTam.padrao100,
  ]);

  const notaMediaCalc = useMemo(() => {
    const vals = [notaSimilaridade, notaProjecao, notaFixacao].filter((v) => v > 0);
    if (vals.length === 0) return 0;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
  }, [notaSimilaridade, notaProjecao, notaFixacao]);

  const ingredientesCustom = useMemo<IngredienteCustom[]>(
    () =>
      ingredientesDraft.map((d) => ({
        nome: d.nome,
        pct: parseDecimalInput(d.pctText),
      })),
    [ingredientesDraft]
  );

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
        essenciaCustoMl: essenciaCustoMlCalculado,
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
    essenciaCustoMlCalculado,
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

  const baseSelecionadaDef = useMemo(() => buscarBaseMacPorId(baseId), [baseId]);

  const formulaExpostaLinhas = useMemo(() => {
    if (baseId === 'propria') {
      return ingredientesCustom
        .filter((i) => i.nome.trim() && i.pct > 0)
        .map((i) => `${i.pct}% ${i.nome.trim()}`);
    }
    return (baseSelecionadaDef?.detalhes || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }, [baseId, baseSelecionadaDef, ingredientesCustom]);

  const diasTotaisNum = parseInt(diasTotais, 10) || 0;

  const dataFinalPreview = useMemo(
    () => calcularDataFinalMac(dataInicio, diasTotaisNum),
    [dataInicio, diasTotaisNum]
  );

  if (!open) return null;

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSelectEssenciaInsumo = (key: string) => {
    setEssenciaInsumoKey(key);
    clearFieldError('essenciaInsumoKey');
    const found = essenciasDisponiveis.find((x) => x.itemKey === key);
    if (found) {
      const cleaned = limparNomeEssenciaSelect(found.nome);
      setEssenciaNome(cleaned);
      if (found.custoUnit > 0) {
        setEssenciaQtdTotalInput('100');
        setEssenciaValorTotal(Number((found.custoUnit * 100).toFixed(2)));
      }
      if (found.fornecedor && !casaEssencia.trim()) {
        setCasaEssencia(found.fornecedor);
        clearFieldError('casaEssencia');
      }
    }
  };

  const handleToggleTamanho = (tam: TamanhoML) => {
    if (!temAlgumFrascoCadastrado) return;
    clearFieldError('tamanhosCatalogo');
    setTamanhosCatalogo((prev) => {
      if (prev.includes(tam)) {
        return prev.filter((t) => t !== tam);
      }
      return [...prev, tam].sort((a, b) => a - b);
    });
  };

  const handleMaxFrasco = (tam: TamanhoML) => {
    if (!temAlgumFrascoCadastrado) return;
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
    setIngredientesDraft((prev) => [...prev, { nome: '', pctText: '' }]);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);

    const errs: Record<string, string> = {};

    if (!numeroLote.trim()) {
      errs.numeroLote = 'Informe o número do lote.';
    }
    if (!insp.trim()) {
      errs.insp = 'Informe a fragrância inspirada (ou "Criação Autoral").';
    }
    if (!genero) {
      errs.genero = 'Selecione o gênero do perfume.';
    }
    if (!manipulado) {
      errs.manipulado = 'Selecione Volume ou Peso.';
    }

    if (essenciaModoCusto === 'auto' && essenciasDisponiveis.length > 0) {
      if (!essenciaInsumoKey) {
        errs.essenciaInsumoKey = 'Selecione uma essência cadastrada em Insumos.';
      }
    } else {
      if (!essenciaNome.trim()) {
        errs.essenciaNome = 'Informe o nome da essência.';
      }
      if (essenciaValorTotal <= 0) {
        errs.essenciaValorTotal = 'Informe o valor pago na essência.';
      }
      if (essenciaQtdTotal <= 0) {
        errs.essenciaQtdTotal = 'Informe a quantidade total (ml ou g).';
      }
    }
    if (!casaEssencia.trim()) {
      errs.casaEssencia = 'Informe a Casa / Origem da essência.';
    }

    const concNum = parseDecimalInput(concentracao);
    if (!concentracao.trim() || concNum <= 0 || concNum > 100) {
      errs.concentracao = 'Informe uma concentração (%) entre 0,1 e 100.';
    }

    const parsedLote = parseQuantidadeInsumo(volumeLote, 'essencia');
    const qtdLoteNum = parsedLote?.qtdBase || parseDecimalInput(volumeLote);
    if (!volumeLote.trim() || qtdLoteNum <= 0) {
      errs.volumeLote = 'Informe a quantidade de essência ou volume do lote.';
    }

    if (!baseId) {
      errs.baseId = 'Selecione uma base para a maceração.';
    }
    if (baseId === 'propria') {
      const hasEmptyIng = ingredientesCustom.some((i) => !i.nome.trim());
      if (hasEmptyIng) {
        errs.basePropria = 'Preencha o nome de todos os ingredientes da Base Própria.';
      } else if (Math.abs(somaCustomPct - 100) > 0.2) {
        errs.basePropria = `A soma da Base Própria está em ${somaCustomPct.toFixed(1)}%. Ajuste para fechar 100%.`;
      }
    }

    if (temAlgumFrascoCadastrado && tamanhosCatalogo.length === 0) {
      errs.tamanhosCatalogo = 'Selecione pelo menos 1 tamanho de frasco.';
    }

    if (!dataInicio) {
      errs.dataInicio = 'Informe a data de início da maceração.';
    }
    if (!diasTotais.trim() || diasTotaisNum < 1 || diasTotaisNum > 3650) {
      errs.diasTotais = 'Informe uma meta entre 1 e 3650 dias.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      if (errs.basePropria) setBaseExpanded(true);
      if (errs.tamanhosCatalogo) setFrascosExpanded(true);
      const missingNames = Object.keys(errs).map((k) => FIELD_LABELS[k] || k);
      setError(
        `Faltam ${missingNames.length} campo(s) obrigatório(s): ${missingNames.join(', ')}.`
      );
      const firstKey = Object.keys(errs)[0];
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = formScrollRef.current?.querySelector(
            `[data-field-key="${firstKey}"]`
          ) as HTMLElement | null;
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          } else {
            formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }
        });
      });
      return;
    }
    setFieldErrors({});
    if (!genero) return;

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

    const tamanhosParaSalvar = temAlgumFrascoCadastrado ? tamanhosCatalogo : [];

    setSaving(true);
    try {
      await saveMaceracao(
        uid,
        {
          numeroLote: numeroLote.trim(),
          nome: nome.trim(),
          insp: insp.trim(),
          genero,
          essenciaInsumoKey: essenciaModoCusto === 'auto' ? essenciaInsumoKey : '',
          essenciaNome: essenciaNome.trim() || nome.trim() || insp.trim(),
          essenciaCustoMl:
            essenciaModoCusto === 'auto' && previewCusto.essenciaMl > 0
              ? previewCusto.essenciaMl
              : essenciaCustoMlCalculado,
          essenciaModoCusto,
          casaEssencia: casaEssencia.trim(),
          concentracao: concentracao.trim(),
          volumeLote: volumeLote.trim(),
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
          tamanhosCatalogo: tamanhosParaSalvar,
          frascosCustom,
          frascosLote,
          absorverSobraCusto,
          dataInicio,
          diasTotais: Math.min(3650, Math.max(1, diasTotaisNum)),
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
    } catch (err: unknown) {
      setError(formatModalSaveError(err));
      formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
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
              {editingRecord
                ? editingRecord.nome || editingRecord.insp || editingRecord.numeroLote
                : 'Registrar Maceração'}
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
        <form
          id="maceracao-modal-form"
          ref={formScrollRef}
          noValidate
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6"
        >
          {error && (
            <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/15 text-xs text-[#ff8a8a] font-semibold flex items-start gap-2.5 break-words">
              <AlertCircle className="w-4 h-4 text-[#ff6b6b] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Identificação */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              1. Identificação do Lote
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3" data-field-key="numeroLote">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Nº do Lote *
                </label>
                <input
                  type="text"
                  value={numeroLote}
                  onChange={(e) => {
                    setNumeroLote(e.target.value);
                    clearFieldError('numeroLote');
                  }}
                  placeholder="LOTE-001"
                  className={`w-full px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227] ${
                    fieldErrors.numeroLote
                      ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                      : 'border-[#3a3a3a]'
                  }`}
                />
                {fieldErrors.numeroLote && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.numeroLote}
                  </p>
                )}
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Nome do Perfume (opcional)
                </label>
                <input
                  type="text"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Elysium Intense"
                  className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
              </div>
              <div className="sm:col-span-4" data-field-key="insp">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Inspirado em *
                </label>
                <input
                  type="text"
                  value={insp}
                  onChange={(e) => {
                    setInsp(e.target.value);
                    clearFieldError('insp');
                  }}
                  placeholder="Ex.: Sauvage Elixir / Autoral"
                  className={`w-full px-3 py-2 rounded-lg border bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227] ${
                    fieldErrors.insp
                      ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                      : 'border-[#3a3a3a]'
                  }`}
                />
                {fieldErrors.insp && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.insp}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7" data-field-key="genero">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Gênero *
                </label>
                <div
                  className={`grid grid-cols-3 gap-1.5 rounded-lg ${
                    fieldErrors.genero ? 'p-1 border border-[#c94a4a] bg-[#c94a4a]/10' : ''
                  }`}
                >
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
                      onClick={() => {
                        setGenero(g.id);
                        clearFieldError('genero');
                      }}
                      className={`py-2 px-1.5 rounded-lg border text-[11px] sm:text-xs font-bold text-center leading-tight cursor-pointer transition-colors ${
                        genero === g.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                {fieldErrors.genero && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.genero}
                  </p>
                )}
              </div>
              <div className="sm:col-span-5" data-field-key="manipulado">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Manipulado por *
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'volume', label: 'Volume (ml)' },
                      { id: 'peso', label: 'Peso (g)' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setManipulado(m.id);
                        clearFieldError('manipulado');
                      }}
                      className={`py-2 px-2 rounded-lg border text-[11px] sm:text-xs font-bold text-center leading-tight cursor-pointer transition-colors ${
                        manipulado === m.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {fieldErrors.manipulado && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.manipulado}
                  </p>
                )}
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
                  onClick={() => {
                    setEssenciaModoCusto('auto');
                    clearFieldError('essenciaNome');
                    clearFieldError('essenciaValorTotal');
                    clearFieldError('essenciaQtdTotal');
                  }}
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
                  onClick={() => {
                    setEssenciaModoCusto('manual');
                    clearFieldError('essenciaInsumoKey');
                  }}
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
                <div className="sm:col-span-8" data-field-key="essenciaInsumoKey">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Essência Cadastrada em Insumos *
                  </label>
                  <select
                    value={essenciaInsumoKey}
                    onChange={(e) => handleSelectEssenciaInsumo(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg border bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227] ${
                      fieldErrors.essenciaInsumoKey
                        ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                        : 'border-[#3a3a3a]'
                    }`}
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
                  {fieldErrors.essenciaInsumoKey && (
                    <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                      {fieldErrors.essenciaInsumoKey}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-4" data-field-key="casaEssencia">
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Casa / Origem *
                  </label>
                  <input
                    type="text"
                    list="casas-essencia-list"
                    value={casaEssencia}
                    onChange={(e) => {
                      setCasaEssencia(e.target.value);
                      clearFieldError('casaEssencia');
                    }}
                    placeholder="Ex.: Symrise, Atenas"
                    className={`w-full px-3 py-2 rounded-lg border bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227] ${
                      fieldErrors.casaEssencia
                        ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                        : 'border-[#3a3a3a]'
                    }`}
                  />
                  {fieldErrors.casaEssencia && (
                    <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                      {fieldErrors.casaEssencia}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6" data-field-key="essenciaNome">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Nome da Essência *
                    </label>
                    <input
                      type="text"
                      value={essenciaNome}
                      onChange={(e) => {
                        setEssenciaNome(e.target.value);
                        clearFieldError('essenciaNome');
                      }}
                      placeholder="Ex.: Essência Bleu"
                      className={`w-full px-3 py-2 rounded-lg border bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227] ${
                        fieldErrors.essenciaNome
                          ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                          : 'border-[#3a3a3a]'
                      }`}
                    />
                    {fieldErrors.essenciaNome && (
                      <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                        {fieldErrors.essenciaNome}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-6" data-field-key="casaEssencia">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Casa / Origem *
                    </label>
                    <input
                      type="text"
                      list="casas-essencia-list"
                      value={casaEssencia}
                      onChange={(e) => {
                        setCasaEssencia(e.target.value);
                        clearFieldError('casaEssencia');
                      }}
                      placeholder="Ex.: AZ Fragrâncias"
                      className={`w-full px-3 py-2 rounded-lg border bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227] ${
                        fieldErrors.casaEssencia
                          ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                          : 'border-[#3a3a3a]'
                      }`}
                    />
                    {fieldErrors.casaEssencia && (
                      <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                        {fieldErrors.casaEssencia}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                  <div className="sm:col-span-4" data-field-key="essenciaValorTotal">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Valor pago na essência *
                    </label>
                    <div
                      className={
                        fieldErrors.essenciaValorTotal
                          ? 'rounded-lg ring-1 ring-[#c94a4a]'
                          : ''
                      }
                    >
                      <CurrencyInput
                        value={essenciaValorTotal}
                        onChange={(v) => {
                          setEssenciaValorTotal(v);
                          clearFieldError('essenciaValorTotal');
                        }}
                      />
                    </div>
                    {fieldErrors.essenciaValorTotal && (
                      <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                        {fieldErrors.essenciaValorTotal}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-4" data-field-key="essenciaQtdTotal">
                    <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Qtd total (ml ou g) *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={essenciaQtdTotalInput}
                      onChange={(e) => {
                        setEssenciaQtdTotalInput(sanitizeDecimalInput(e.target.value));
                        clearFieldError('essenciaQtdTotal');
                      }}
                      placeholder="Ex.: 100"
                      className={`w-full px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227] ${
                        fieldErrors.essenciaQtdTotal
                          ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                          : 'border-[#3a3a3a]'
                      }`}
                    />
                    {fieldErrors.essenciaQtdTotal && (
                      <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                        {fieldErrors.essenciaQtdTotal}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-4 p-2.5 rounded-lg border border-[#d4af37]/30 bg-[#111111] flex flex-col justify-center sm:mt-5">
                    <span className="text-[10px] uppercase tracking-wider text-[#888888] font-semibold">
                      Custo/ml (automático)
                    </span>
                    <span className="font-mono text-sm font-bold text-[#25D366] tabular-nums">
                      {formatMlCost(essenciaCustoMlCalculado)}
                    </span>
                  </div>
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

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
              <div className="sm:col-span-5" data-field-key="concentracao">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Concentração de Essência (%) *
                </label>
                <div
                  className={`flex items-center gap-1.5 rounded-lg ${
                    fieldErrors.concentracao ? 'p-1 border border-[#c94a4a] bg-[#c94a4a]/10' : ''
                  }`}
                >
                  {['25', '26', '27'].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setConcentracao(pct);
                        clearFieldError('concentracao');
                      }}
                      className={`px-2.5 py-2 rounded-lg border font-mono text-xs font-bold cursor-pointer transition-colors ${
                        concentracao === pct
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227]'
                          : 'bg-[#111111] text-[#aaaaaa] border-[#333333] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                  <input
                    type="text"
                    inputMode="decimal"
                    value={concentracao}
                    onChange={(e) => {
                      setConcentracao(sanitizeDecimalInput(e.target.value));
                      clearFieldError('concentracao');
                    }}
                    placeholder="%"
                    className="w-20 px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
                  />
                </div>
                {fieldErrors.concentracao && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.concentracao}
                  </p>
                )}
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Calcular lote por *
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

              <div className="sm:col-span-3" data-field-key="volumeLote">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  {modoCalculoLote === 'essencia'
                    ? 'Essência (ml ou g) *'
                    : 'Total do Lote (ml) *'}
                </label>
                <input
                  type="text"
                  value={volumeLote}
                  onChange={(e) => {
                    setVolumeLote(e.target.value);
                    clearFieldError('volumeLote');
                  }}
                  placeholder="100"
                  className={`w-full px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227] ${
                    fieldErrors.volumeLote
                      ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                      : 'border-[#3a3a3a]'
                  }`}
                />
                {fieldErrors.volumeLote && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.volumeLote}
                  </p>
                )}
              </div>
            </div>

            {previewCusto.custoLote && (
              <div className="p-3.5 rounded-xl border border-[#d4af37]/35 bg-[#101010] flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[#999999]">Rendimento do lote: </span>
                  <strong className="font-mono text-[#f5d97a] tabular-nums">
                    {formatVolumeMl(previewCusto.custoLote.volumeMl)}ml
                  </strong>
                  <span className="text-[#999999] ml-2 tabular-nums">
                    ({formatVolumeMl(previewCusto.custoLote.volEssLote)}ml essência +{' '}
                    {formatVolumeMl(previewCusto.custoLote.volBaseLote)}ml base)
                  </span>
                </div>
                <div className="font-mono font-bold text-[#25D366] tabular-nums">
                  Líquido: {formatCurrency(previewCusto.custoLote.totalLiquido)}
                </div>
              </div>
            )}

            {/* Retractable Base Selector with Exposed Formula */}
            <div
              data-field-key="basePropria"
              className={`rounded-xl border bg-[#111111] overflow-hidden ${
                fieldErrors.basePropria || fieldErrors.baseId
                  ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                  : 'border-[#c9a227]/50'
              }`}
            >
              <div className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                      Base Utilizada *
                    </span>
                    <span className="text-xs font-bold text-[#f5d97a]">
                      {baseSelecionadaDef?.nome || 'Base Própria'}
                    </span>
                    {baseCostInfo.custoPorMl > 0 && (
                      <span className="font-mono text-[11px] text-[#25D366] tabular-nums">
                        · {formatMlCost(baseCostInfo.custoPorMl)} (1L ={' '}
                        {formatCurrency(baseCostInfo.custoPorLitro)})
                      </span>
                    )}
                  </div>
                  {formulaExpostaLinhas.length > 0 && (
                    <p className="text-xs font-mono text-[#cccccc] leading-relaxed">
                      Fórmula: {formulaExpostaLinhas.join(' · ')}
                    </p>
                  )}
                  {(fieldErrors.basePropria || fieldErrors.baseId) && (
                    <p className="text-[11px] text-[#ff6b6b] font-semibold">
                      {fieldErrors.basePropria || fieldErrors.baseId}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setBaseExpanded((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-[#c9a227]/60 bg-[#c9a227]/15 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <span>{baseExpanded ? 'Ocultar opções' : 'Alterar base'}</span>
                  {baseExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {(baseExpanded || baseId === 'propria') && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#262626] space-y-3 bg-[#0e0e0e]">
                  {baseExpanded && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {BASES_MAC.map((b) => {
                        const calc = calcularCustoBaseMac(
                          b.id,
                          costConfig,
                          indice,
                          b.id === 'propria' ? ingredientesCustom : null
                        );
                        const selected = baseId === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setBaseId(b.id);
                              clearFieldError('baseId');
                              clearFieldError('basePropria');
                              if (b.id !== 'propria') {
                                setBaseExpanded(false);
                              }
                            }}
                            className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#c9a227] bg-[#c9a227]/15'
                                : 'border-[#2c2c2c] bg-[#151515] hover:border-[#c9a227]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-bold ${
                                  selected ? 'text-[#f5d97a]' : 'text-[#eeeeee]'
                                }`}
                              >
                                {b.nome}
                              </span>
                              {calc.custoPorMl > 0 && (
                                <span className="font-mono text-[11px] text-[#25D366] tabular-nums shrink-0">
                                  {formatMlCost(calc.custoPorMl)}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#999999] mt-1 line-clamp-2">
                              {b.detalhes.replace(/\n/g, ' · ')}
                            </p>
                          </button>
                        );
                      })}
                      {BASES_MAC_LEGADO.some((b) => b.id === baseId) &&
                        BASES_MAC_LEGADO.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setBaseId(b.id);
                              clearFieldError('baseId');
                              setBaseExpanded(false);
                            }}
                            className="p-2.5 rounded-lg border border-[#c9a227] bg-[#c9a227]/15 text-left cursor-pointer"
                          >
                            <span className="text-xs font-bold text-[#f5d97a]">{b.nome}</span>
                          </button>
                        ))}
                    </div>
                  )}

                  {baseId === 'propria' && (
                    <div className="p-3 rounded-xl border border-[#333333] bg-[#151515] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#f5d97a]">
                          Ingredientes da Base Própria *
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
                      {ingredientesDraft.map((ing, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={ing.nome}
                            onChange={(e) => {
                              clearFieldError('basePropria');
                              setIngredientesDraft((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, nome: e.target.value } : row
                                )
                              );
                            }}
                            placeholder="Ingrediente"
                            className="flex-1 px-2.5 py-1.5 rounded-md border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                          />
                          <div className="flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0"
                              value={ing.pctText}
                              onChange={(e) => {
                                clearFieldError('basePropria');
                                const clean = sanitizeDecimalInput(e.target.value);
                                setIngredientesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, pctText: clean } : row
                                  )
                                );
                              }}
                              className="w-20 px-2.5 py-1.5 rounded-md border border-[#3a3a3a] bg-[#111111] font-mono text-xs text-[#f5d97a]"
                            />
                            <span className="text-xs text-[#888888]">%</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              clearFieldError('basePropria');
                              setIngredientesDraft((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            disabled={ingredientesDraft.length <= 1}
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
                </div>
              )}
            </div>
          </section>

          {/* 4. Envase, Frascos e Sobra (Retractable) */}
          <section className="pt-3 border-t border-[#2c2c2c]" data-field-key="tamanhosCatalogo">
            <div
              className={`rounded-xl border overflow-hidden ${
                fieldErrors.tamanhosCatalogo
                  ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40 bg-[#141414]'
                  : temAlgumFrascoCadastrado
                    ? 'border-[#3a3a3a] bg-[#141414]'
                    : 'border-[#333333] bg-[#121212]'
              }`}
            >
              {/* Retractable Header */}
              <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                    4. Frascos do Lote e Custos por Tamanho{' '}
                    {temAlgumFrascoCadastrado ? '*' : ''}
                  </h3>
                  {temAlgumFrascoCadastrado ? (
                    <p
                      className={`text-xs font-mono tabular-nums ${
                        fieldErrors.tamanhosCatalogo
                          ? 'text-[#ff6b6b] font-bold'
                          : 'text-[#bbbbbb]'
                      }`}
                    >
                      {fieldErrors.tamanhosCatalogo
                        ? fieldErrors.tamanhosCatalogo
                        : tamanhosCatalogo.length > 0
                          ? `Selecionados: ${tamanhosCatalogo.map((t) => `${t}ml`).join(', ')}`
                          : 'Nenhum tamanho selecionado — escolha ao menos 1 opção'}
                      {previewCusto.volumeEnvasado > 0 &&
                        ` · Envasado: ${formatVolumeMl(previewCusto.volumeEnvasado)}ml`}
                    </p>
                  ) : (
                    <p className="text-xs text-[#ffb74d] flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Nenhum frasco cadastrado em Insumos — opção desabilitada (você pode
                        editar depois que cadastrar).
                      </span>
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setFrascosExpanded((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#1a1a1a] text-xs font-bold text-[#f5d97a] hover:border-[#c9a227] inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <span>{frascosExpanded ? 'Recolher' : 'Configurar frascos'}</span>
                  {frascosExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {/* Retractable Body */}
              {frascosExpanded && (
                <div className="px-3.5 pb-4 pt-3 border-t border-[#262626] space-y-3 bg-[#101010]">
                  {!temAlgumFrascoCadastrado && (
                    <div className="p-3 rounded-lg border border-[#ff9800]/50 bg-[#ff9800]/10 text-xs text-[#ffb74d] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Como nenhum frasco foi cadastrado nos insumos ainda, esta seleção fica
                        desabilitada. Você pode salvar esta maceração agora e editar os frascos
                        depois que cadastrá-los.
                      </span>
                      {onOpenCustos && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenCustos();
                          }}
                          className="underline font-bold text-[#f5d97a] cursor-pointer"
                        >
                          Ir para Insumos → Custos
                        </button>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {([30, 50, 100] as TamanhoML[]).map((tam) => {
                      const key = String(tam) as '30' | '50' | '100';
                      const enabled = temAlgumFrascoCadastrado && disponivelPorTam[tam];
                      const ativo = enabled && tamanhosCatalogo.includes(tam);
                      const breakdown = previewCusto.tamanhos[tam];
                      return (
                        <div
                          key={tam}
                          className={`p-3 rounded-xl border transition-colors ${
                            !enabled
                              ? 'bg-[#0d0d0d] border-[#262626] opacity-45 pointer-events-none'
                              : ativo
                                ? 'bg-[#151515] border-[#c9a227]/70'
                                : 'bg-[#111111] border-[#2a2a2a] opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#eeeeee] cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!enabled}
                                checked={ativo}
                                onChange={() => handleToggleTamanho(tam)}
                                className="accent-[#c9a227]"
                              />
                              <span>Frasco {tam}ml</span>
                            </label>
                            <span className="font-mono text-xs font-bold text-[#25D366] tabular-nums">
                              {formatCurrency(breakdown.total)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 mb-2">
                            <span className="text-[11px] text-[#999999]">Qtd lote:</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              disabled={!enabled}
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
                              className="w-16 px-2 py-1 rounded border border-[#3a3a3a] font-mono text-xs bg-[#0b0b0b] text-white disabled:opacity-50"
                            />
                            <button
                              type="button"
                              disabled={!enabled}
                              onClick={() => handleMaxFrasco(tam)}
                              className="px-2 py-1 rounded border border-[#c9a227]/45 bg-[#c9a227]/10 text-[10px] font-bold text-[#f5d97a] hover:bg-[#c9a227]/20 cursor-pointer disabled:opacity-40"
                            >
                              Máx
                            </button>
                          </div>

                          {frascosDisponiveis.length > 0 && (
                            <select
                              disabled={!enabled}
                              value={frascosCustom[key]}
                              onChange={(e) =>
                                setFrascosCustom((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              className="w-full px-2 py-1 rounded border border-[#333333] text-[11px] text-[#cccccc] bg-[#161616] disabled:opacity-50"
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

                  {temAlgumFrascoCadastrado &&
                    previewCusto.custoLote &&
                    previewCusto.volumeEnvasado > 0 && (
                      <div className="p-3 rounded-xl border border-[#2c2c2c] bg-[#151515] flex flex-wrap items-center justify-between gap-2 text-xs">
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

                  {temAlgumFrascoCadastrado && previewCusto.faltas.length > 0 && (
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
                </div>
              )}
            </div>
          </section>

          {/* 5. Cronograma de Maceração */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              5. Cronograma e Pirâmide / Notas Olfativas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
              <div data-field-key="dataInicio">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Data de Início *
                </label>
                <input
                  type="date"
                  value={dataInicio}
                  onChange={(e) => {
                    setDataInicio(e.target.value);
                    clearFieldError('dataInicio');
                  }}
                  className={`w-full px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-white ${
                    fieldErrors.dataInicio
                      ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                      : 'border-[#3a3a3a]'
                  }`}
                />
                {fieldErrors.dataInicio && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.dataInicio}
                  </p>
                )}
              </div>
              <div data-field-key="diasTotais">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Meta de Dias (Maceração) *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={diasTotais}
                  onChange={(e) => {
                    setDiasTotais(e.target.value.replace(/\D/g, '').slice(0, 4));
                    clearFieldError('diasTotais');
                  }}
                  placeholder="Ex.: 30"
                  className={`w-full px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227] ${
                    fieldErrors.diasTotais
                      ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                      : 'border-[#3a3a3a]'
                  }`}
                />
                {fieldErrors.diasTotais && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.diasTotais}
                  </p>
                )}
              </div>
              <div className="p-2.5 rounded-lg border border-[#d4af37]/35 bg-[#101010] flex flex-col justify-center sm:mt-5">
                <span className="text-[11px] text-[#999999]">Previsão de Término</span>
                <span className="font-mono text-sm font-bold text-[#f5d97a]">
                  {dataFinalPreview.formatted}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1.5">
                Notas Olfativas (opcional)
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
        <div className="border-t border-[#d4af37]/25 bg-[#151515] shrink-0">
          {error && (
            <div className="px-5 sm:px-7 pt-3 pb-0">
              <div className="px-3 py-2 rounded-lg border border-[#c94a4a]/80 bg-[#c94a4a]/15 text-[11px] text-[#ff8a8a] font-semibold flex items-start gap-2 break-words">
                <AlertCircle className="w-3.5 h-3.5 text-[#ff6b6b] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            </div>
          )}
          <div className="px-5 sm:px-7 py-4 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-[#555555] text-xs font-bold text-[#bbbbbb] hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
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
    </div>
  );
};
