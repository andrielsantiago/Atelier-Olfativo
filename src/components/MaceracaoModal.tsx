import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Minus,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  BASES_MAC,
  BASES_MAC_LEGADO,
  CASAS_FIXAS_MAC,
  INGREDIENTES_BASE_PADRAO,
  NOTAS_SUGERIDAS_MAC,
  buscarBaseMacPorId,
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularEstoqueInsumos,
  combinarQuantidadeUnidade,
  construirIndiceItensInsumo,
  extrairFormulaBaseMac,
  extrairNumeroEUnidade,
  formatCurrency,
  formatMlCost,
  formatTitleCase,
  formatUnitCost,
  formatVolumeMl,
  gerarProximoNumeroLoteMac,
  limparNomeEssenciaSelect,
  listarEssenciasInsumos,
  listarFrascosInsumos,
  normalizarTexto,
  parseDecimalInput,
  parseQuantidadeInsumo,
  resolverCustoEmbalagem,
  sanitizeDecimalInput,
  textoCorrespondeKeywords,
} from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import { saveMaceracao } from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  GeneroPerfume,
  IngredienteCustom,
  InsumoCompra,
  MaceracaoRecord,
  ManipuladoPor,
  MissingPriceAction,
  ResultadoMac,
  SimulatorSeedPayload,
  TamanhoML,
  TipoFornecedor,
} from '../types/atelier';

interface MaceracaoModalProps {
  open: boolean;
  uid: string;
  autorNome?: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  maceracoes: MaceracaoRecord[];
  editingRecord: MaceracaoRecord | null;
  duplicateSource: MaceracaoRecord | null;
  simulatorSeed: SimulatorSeedPayload | null;
  onClose: () => void;
  onSaved: () => void;
  onOpenCustos?: (target?: { key: string; label?: string }) => void;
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
  autorNome,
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
  const [essenciaQtdUnidade, setEssenciaQtdUnidade] = useState<'ml' | 'g'>('ml');
  const [casaEssencia, setCasaEssencia] = useState('');

  const [concentracao, setConcentracao] = useState('');
  const [modoCalculoLote, setModoCalculoLote] = useState<'essencia' | 'lote'>('essencia');
  const [volumeLoteNum, setVolumeLoteNum] = useState('100');
  const [volumeLoteUnidade, setVolumeLoteUnidade] = useState<'ml' | 'g'>('ml');
  const volumeLote = useMemo(
    () => combinarQuantidadeUnidade(volumeLoteNum, volumeLoteUnidade, true),
    [volumeLoteNum, volumeLoteUnidade]
  );

  const [baseId, setBaseId] = useState('clean-nickson');
  const [baseExpanded, setBaseExpanded] = useState(false);
  const [ingredientesDraft, setIngredientesDraft] = useState<IngredienteCustomDraft[]>(
    DEFAULT_CUSTOM_INGREDIENTS
  );

  const [rendimentoExpanded, setRendimentoExpanded] = useState(false);
  const [frascosExpanded, setFrascosExpanded] = useState(false);
  const [expandedBreakdowns, setExpandedBreakdowns] = useState<Record<string, boolean>>({
    '30': false,
    '50': true,
    '100': false,
  });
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
  const [registrarNotas, setRegistrarNotas] = useState(false);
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
      const editDefaultUnit: 'ml' | 'g' =
        editingRecord.manipulado === 'peso' ? 'g' : 'ml';
      const insumoObj = insumoAindaExiste
        ? essenciasDisponiveis.find((x) => x.itemKey === editingRecord.essenciaInsumoKey)
        : undefined;
      const insumoUnitParsed = insumoObj
        ? extrairNumeroEUnidade(insumoObj.quantidade, editDefaultUnit)
        : null;
      const essUnitEdit: 'ml' | 'g' =
        insumoUnitParsed?.unidade === 'g'
          ? 'g'
          : insumoUnitParsed?.unidade === 'ml'
            ? 'ml'
            : editDefaultUnit;
      setEssenciaQtdUnidade(essUnitEdit);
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
      const rawEditVol =
        editingRecord.volumeLote ||
        (editingRecord.essenciaLoteMl > 0 ? String(editingRecord.essenciaLoteMl) : '100');
      const parsedEditVol = extrairNumeroEUnidade(rawEditVol, editDefaultUnit);
      setVolumeLoteNum(parsedEditVol.numero || '100');
      setVolumeLoteUnidade(parsedEditVol.unidade === 'g' ? 'g' : 'ml');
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
      const editLote = {
        '30': editingRecord.frascosLote?.['30'] || 0,
        '50': editingRecord.frascosLote?.['50'] || 0,
        '100': editingRecord.frascosLote?.['100'] || 0,
      };
      setFrascosLote(editLote);
      setRendimentoExpanded(editLote['30'] > 0 || editLote['50'] > 0 || editLote['100'] > 0);
      setAbsorverSobraCusto(Boolean(editingRecord.absorverSobraCusto));
      setTipoOnde(editingRecord.tipoOnde || '');
      setLinkSite(editingRecord.linkSite || '');
      setNomeVendedor(editingRecord.nomeVendedor || '');
      setWhatsappVendedor(editingRecord.whatsappVendedor || '');
      setDataInicio(editingRecord.dataInicio || new Date().toISOString().slice(0, 10));
      setDiasTotais(String(editingRecord.diasTotais || 30));
      setNotasOlfativas(editingRecord.notasOlfativas || []);
      setResultado(editingRecord.resultado || '');
      const hasScores =
        (editingRecord.notaSimilaridade || 0) > 0 ||
        (editingRecord.notaProjecao || 0) > 0 ||
        (editingRecord.notaFixacao || 0) > 0;
      setRegistrarNotas(hasScores);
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
      const dupDefaultUnit: 'ml' | 'g' =
        duplicateSource.manipulado === 'peso' ? 'g' : 'ml';
      setEssenciaQtdUnidade(dupDefaultUnit);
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
      const parsedDupVol = extrairNumeroEUnidade(
        duplicateSource.volumeLote || '100',
        dupDefaultUnit
      );
      setVolumeLoteNum(parsedDupVol.numero || '100');
      setVolumeLoteUnidade(parsedDupVol.unidade === 'g' ? 'g' : 'ml');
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
      const dupLote = {
        '30': duplicateSource.frascosLote?.['30'] || 0,
        '50': duplicateSource.frascosLote?.['50'] || 0,
        '100': duplicateSource.frascosLote?.['100'] || 0,
      };
      setFrascosLote(dupLote);
      setRendimentoExpanded(dupLote['30'] > 0 || dupLote['50'] > 0 || dupLote['100'] > 0);
      setAbsorverSobraCusto(Boolean(duplicateSource.absorverSobraCusto));
      setTipoOnde(duplicateSource.tipoOnde || '');
      setLinkSite(duplicateSource.linkSite || '');
      setNomeVendedor(duplicateSource.nomeVendedor || '');
      setWhatsappVendedor(duplicateSource.whatsappVendedor || '');
      setDataInicio(new Date().toISOString().slice(0, 10));
      setDiasTotais(String(duplicateSource.diasTotais || 30));
      setNotasOlfativas(duplicateSource.notasOlfativas || []);
      setResultado('');
      setRegistrarNotas(false);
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
      const parsedSimVol = extrairNumeroEUnidade(simulatorSeed.volumeLote || '100', 'ml');
      const simUnit: 'ml' | 'g' = parsedSimVol.unidade === 'g' ? 'g' : 'ml';
      setEssenciaQtdUnidade(simUnit);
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
      setVolumeLoteNum(parsedSimVol.numero || '100');
      setVolumeLoteUnidade(simUnit);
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
      const simLote = {
        '30': simulatorSeed.frascosLote?.['30'] || 0,
        '50': simulatorSeed.frascosLote?.['50'] || 0,
        '100': simulatorSeed.frascosLote?.['100'] || 0,
      };
      setFrascosLote(simLote);
      setRendimentoExpanded(simLote['30'] > 0 || simLote['50'] > 0 || simLote['100'] > 0);
      setAbsorverSobraCusto(Boolean(simulatorSeed.absorverSobraCusto));
      setTipoOnde('');
      setLinkSite('');
      setNomeVendedor('');
      setWhatsappVendedor('');
      setDataInicio(new Date().toISOString().slice(0, 10));
      setDiasTotais('30');
      setNotasOlfativas([]);
      setResultado('');
      setRegistrarNotas(false);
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
    setEssenciaQtdUnidade('ml');
    setCasaEssencia('');
    setConcentracao('');
    setModoCalculoLote('essencia');
    setVolumeLoteNum('100');
    setVolumeLoteUnidade('ml');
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
    setRendimentoExpanded(false);
    setAbsorverSobraCusto(false);
    setTipoOnde('');
    setLinkSite('');
    setNomeVendedor('');
    setWhatsappVendedor('');
    setDataInicio(new Date().toISOString().slice(0, 10));
    setDiasTotais('30');
    setNotasOlfativas([]);
    setResultado('');
    setRegistrarNotas(false);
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
    if (!registrarNotas) return 0;
    const vals = [notaSimilaridade, notaProjecao, notaFixacao].filter((v) => v > 0);
    if (vals.length === 0) return 0;
    return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
  }, [registrarNotas, notaSimilaridade, notaProjecao, notaFixacao]);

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

  const stockBeforeThisBatch = useMemo(() => {
    const others = editingRecord
      ? maceracoes.filter((m) => m.id !== editingRecord.id)
      : maceracoes;
    return calcularEstoqueInsumos(compras, others, costConfig);
  }, [compras, maceracoes, editingRecord, costConfig]);

  const stockWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (stockBeforeThisBatch.itens.length === 0) return warnings;

    const byKey = new Map(stockBeforeThisBatch.itens.map((i) => [i.itemKey, i]));

    // 1) Essence stock check
    const volEssNeeded = previewCusto.custoLote?.volEssLote || 0;
    if (volEssNeeded > 0) {
      const essKeyNorm = normalizarTexto(
        essenciaModoCusto === 'auto' ? essenciaInsumoKey : essenciaNome
      );
      const essItem =
        (essKeyNorm ? byKey.get(essKeyNorm) : undefined) ||
        stockBeforeThisBatch.itens.find(
          (i) =>
            i.status !== 'sem-medida' &&
            i.categoria === 'essencia' &&
            essKeyNorm &&
            (i.itemKey === essKeyNorm ||
              normalizarTexto(limparNomeEssenciaSelect(i.nome)) === essKeyNorm)
        );
      if (essItem && essItem.status !== 'sem-medida' && volEssNeeded > essItem.saldo + 0.01) {
        warnings.push(
          `${essItem.nome}: precisa de ${formatVolumeMl(volEssNeeded)}${essItem.unidade}, disponível ${formatVolumeMl(Math.max(0, essItem.saldo))}${essItem.unidade}`
        );
      }
    }

    // 2) Base ingredients stock check
    const volBaseNeeded = previewCusto.custoLote?.volBaseLote || 0;
    if (volBaseNeeded > 0 && baseId) {
      const linhas = extrairFormulaBaseMac(
        baseId,
        baseId === 'propria' ? ingredientesCustom : null
      );
      linhas.forEach((linha) => {
        const qtyIng = volBaseNeeded * (linha.pct / 100);
        if (qtyIng <= 0) return;
        const linked = normalizarTexto(costConfig.ingredientesBase?.[linha.slug]?.itemKey || '');
        const padrao = INGREDIENTES_BASE_PADRAO.find((i) => i.slug === linha.slug);
        const kwGroups = padrao ? padrao.keywords : [[normalizarTexto(linha.nome || linha.slug)]];
        const ingItem =
          (linked && byKey.get(linked)?.status !== 'sem-medida' ? byKey.get(linked) : undefined) ||
          stockBeforeThisBatch.itens.find(
            (i) =>
              i.status !== 'sem-medida' &&
              (i.unidade === 'ml' || i.unidade === 'g') &&
              (i.categoria === 'base' || i.categoria === 'outros') &&
              textoCorrespondeKeywords(i.itemKey, kwGroups)
          );
        if (ingItem && qtyIng > ingItem.saldo + 0.01) {
          warnings.push(
            `${ingItem.nome}: precisa de ${formatVolumeMl(qtyIng)}${ingItem.unidade}, disponível ${formatVolumeMl(Math.max(0, ingItem.saldo))}${ingItem.unidade}`
          );
        }
      });
    }

    // 3) Bottle allocation stock check
    ([
      { tam: '30', slot: 'frasco30' },
      { tam: '50', slot: 'frasco50' },
      { tam: '100', slot: 'frasco100' },
    ] as const).forEach(({ tam, slot }) => {
      const qty = Math.max(0, Number(frascosLote[tam] || 0));
      if (qty <= 0) return;
      const customKey = normalizarTexto(frascosCustom[tam] || '');
      const res = resolverCustoEmbalagem(slot, costConfig, indice, customKey);
      const itemKey = res.itemInfo?.itemKey;
      const frItem = itemKey ? byKey.get(itemKey) : undefined;
      if (frItem && frItem.status !== 'sem-medida' && qty > frItem.saldo + 0.01) {
        warnings.push(
          `${frItem.nome}: precisa de ${qty}un, disponível ${formatVolumeMl(Math.max(0, frItem.saldo))}un`
        );
      }
    });

    return warnings;
  }, [
    stockBeforeThisBatch.itens,
    previewCusto.custoLote?.volEssLote,
    previewCusto.custoLote?.volBaseLote,
    essenciaModoCusto,
    essenciaInsumoKey,
    essenciaNome,
    baseId,
    ingredientesCustom,
    costConfig,
    frascosLote,
    frascosCustom,
    indice,
  ]);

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
      const parsedFound = extrairNumeroEUnidade(found.quantidade, 'ml');
      const unitFound: 'ml' | 'g' = parsedFound.unidade === 'g' ? 'g' : 'ml';
      setEssenciaQtdUnidade(unitFound);
      const parsedFoundNum = parseDecimalInput(parsedFound.numero);
      if (parsedFoundNum > 0 && found.custoEfetivo > 0) {
        setEssenciaQtdTotalInput(parsedFound.numero);
        setEssenciaValorTotal(Number(found.custoEfetivo.toFixed(2)));
      } else if (found.custoUnit > 0) {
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

  const getMaxFrascoFor = (tam: TamanhoML): number => {
    const volLote = previewCusto.custoLote?.volumeMl || 0;
    if (volLote <= 0) return 0;
    const outrosMl =
      (tam === 30 ? 0 : frascosLote['30'] * 30) +
      (tam === 50 ? 0 : frascosLote['50'] * 50) +
      (tam === 100 ? 0 : frascosLote['100'] * 100);
    const restante = Math.max(0, volLote - outrosMl);
    return Math.floor((restante + 0.01) / tam);
  };

  const handleMaxFrasco = (tam: TamanhoML) => {
    const maxQtd = getMaxFrascoFor(tam);
    setFrascosLote((prev) => ({ ...prev, [String(tam)]: maxQtd }));
  };

  const handleStepFrasco = (tam: TamanhoML, delta: number) => {
    const key = String(tam) as '30' | '50' | '100';
    setFrascosLote((prev) => ({
      ...prev,
      [key]: Math.max(0, (prev[key] || 0) + delta),
    }));
  };

  const handleToggleNota = (nota: string) => {
    setNotasOlfativas((prev) =>
      prev.includes(nota) ? prev.filter((n) => n !== nota) : [...prev, nota]
    );
  };

  const handleAddNotaCustom = () => {
    const clean = formatTitleCase(notaInput);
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
          nome: formatTitleCase(nome),
          insp: formatTitleCase(insp),
          genero,
          essenciaInsumoKey: essenciaModoCusto === 'auto' ? essenciaInsumoKey : '',
          essenciaNome: formatTitleCase(essenciaNome) || formatTitleCase(nome) || formatTitleCase(insp),
          essenciaCustoMl:
            essenciaModoCusto === 'auto' && previewCusto.essenciaMl > 0
              ? previewCusto.essenciaMl
              : essenciaCustoMlCalculado,
          essenciaModoCusto,
          casaEssencia: formatTitleCase(casaEssencia),
          concentracao: concentracao.trim(),
          volumeLote: volumeLote.trim(),
          essenciaLoteMl: previewCusto.custoLote?.volEssLote || 0,
          modoCalculoLote,
          manipulado,
          tipoOnde,
          linkSite: linkSite.trim(),
          nomeVendedor: formatTitleCase(nomeVendedor),
          whatsappVendedor,
          baseId,
          baseNome: baseNomeFinal,
          baseDetalhes: baseDetalhesFinal,
          ingredientesCustom:
            baseId === 'propria'
              ? ingredientesCustom.map((i) => ({
                  ...i,
                  nome: formatTitleCase(i.nome),
                }))
              : null,
          tamanhosCatalogo: tamanhosParaSalvar,
          frascosCustom,
          frascosLote,
          absorverSobraCusto,
          dataInicio,
          diasTotais: Math.min(3650, Math.max(1, diasTotaisNum)),
          notasOlfativas: notasOlfativas.map((n) => formatTitleCase(n)).filter(Boolean),
          resultado,
          notaSimilaridade: registrarNotas ? notaSimilaridade : 0,
          notaProjecao: registrarNotas ? notaProjecao : 0,
          notaFixacao: registrarNotas ? notaFixacao : 0,
          notaMedia: registrarNotas ? notaMediaCalc : 0,
          feedback: formatTitleCase(feedback),
        },
        editingRecord,
        {
          autorNome,
          compras,
          costConfig,
        }
      );
      notifyAppToast(
        editingRecord
          ? 'Alterações da maceração salvas com sucesso!'
          : 'Maceração registrada e salva com sucesso!'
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
                    onTitleCaseChange(e, setNumeroLote);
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
                  autoCapitalize="words"
                  value={nome}
                  onChange={(e) => onTitleCaseChange(e, setNome)}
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
                  autoCapitalize="words"
                  value={insp}
                  onChange={(e) => {
                    onTitleCaseChange(e, setInsp);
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
                      className={`py-2 px-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold text-center leading-tight cursor-pointer transition-all duration-150 ${
                        genero === g.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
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
                        const nextUnit: 'ml' | 'g' = m.id === 'peso' ? 'g' : 'ml';
                        setEssenciaQtdUnidade(nextUnit);
                        setVolumeLoteUnidade(nextUnit);
                        clearFieldError('manipulado');
                      }}
                      className={`py-2 px-2 rounded-xl border text-[11px] sm:text-xs font-semibold text-center leading-tight cursor-pointer transition-all duration-150 ${
                        manipulado === m.id
                          ? 'bg-[#c9a227]/20 text-[#f5d97a] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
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
              <div className="space-y-3">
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
                      autoCapitalize="words"
                      list="casas-essencia-list"
                      value={casaEssencia}
                      onChange={(e) => {
                        onTitleCaseChange(e, setCasaEssencia);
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

                {previewCusto.essenciaMl > 0 && (
                  <div className="px-3.5 py-2.5 rounded-lg border border-[#25D366]/35 bg-[#111111] flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
                      Custo Essência (R$/{essenciaQtdUnidade})
                    </span>
                    <span className="font-mono text-sm font-extrabold text-[#25D366] tabular-nums">
                      {previewCusto.essenciaMl.toFixed(4).replace('.', ',')}
                    </span>
                  </div>
                )}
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
                      autoCapitalize="words"
                      value={essenciaNome}
                      onChange={(e) => {
                        onTitleCaseChange(e, setEssenciaNome);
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
                      autoCapitalize="words"
                      list="casas-essencia-list"
                      value={casaEssencia}
                      onChange={(e) => {
                        onTitleCaseChange(e, setCasaEssencia);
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
                      Qtd total *
                    </label>
                    <div className="flex items-stretch gap-1.5">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={essenciaQtdTotalInput}
                        onChange={(e) => {
                          setEssenciaQtdTotalInput(sanitizeDecimalInput(e.target.value));
                          clearFieldError('essenciaQtdTotal');
                        }}
                        placeholder="Ex.: 100"
                        className={`flex-1 min-w-0 px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227] ${
                          fieldErrors.essenciaQtdTotal
                            ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                            : 'border-[#3a3a3a]'
                        }`}
                      />
                      <select
                        value={essenciaQtdUnidade}
                        onChange={(e) =>
                          setEssenciaQtdUnidade(e.target.value === 'g' ? 'g' : 'ml')
                        }
                        aria-label="Unidade da essência comprada"
                        className="w-[68px] shrink-0 px-2 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs font-semibold text-[#f5d97a] focus:outline-none focus:border-[#c9a227] cursor-pointer"
                      >
                        <option value="ml">ml</option>
                        <option value="g">g</option>
                      </select>
                    </div>
                    {fieldErrors.essenciaQtdTotal && (
                      <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                        {fieldErrors.essenciaQtdTotal}
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-4 p-2.5 rounded-lg border border-[#25D366]/35 bg-[#111111] flex flex-col justify-center sm:mt-5">
                    <span className="text-[10px] uppercase tracking-wider text-[#888888] font-semibold">
                      Custo Essência (R$/{essenciaQtdUnidade})
                    </span>
                    <span className="font-mono text-sm font-bold text-[#25D366] tabular-nums">
                      {essenciaCustoMlCalculado > 0
                        ? essenciaCustoMlCalculado.toFixed(4).replace('.', ',')
                        : '—'}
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
                      autoCapitalize="words"
                      value={nomeVendedor}
                      onChange={(e) => onTitleCaseChange(e, setNomeVendedor)}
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

          {/* 3. Concentração, Base e Rendimento do Lote */}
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

              <div className="sm:col-span-3">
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

              <div className="sm:col-span-4" data-field-key="volumeLote">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  {modoCalculoLote === 'essencia'
                    ? 'Qtd. de Essência *'
                    : 'Total do Lote *'}
                </label>
                <div className="flex items-stretch gap-1.5">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={volumeLoteNum}
                    onChange={(e) => {
                      setVolumeLoteNum(sanitizeDecimalInput(e.target.value));
                      clearFieldError('volumeLote');
                    }}
                    placeholder="100"
                    className={`flex-1 min-w-0 px-3 py-2 rounded-lg border bg-[#111111] font-mono text-sm text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227] ${
                      fieldErrors.volumeLote
                        ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40'
                        : 'border-[#3a3a3a]'
                    }`}
                  />
                  <select
                    value={volumeLoteUnidade}
                    onChange={(e) => {
                      setVolumeLoteUnidade(e.target.value === 'g' ? 'g' : 'ml');
                      clearFieldError('volumeLote');
                    }}
                    aria-label="Unidade do lote"
                    className="w-[70px] shrink-0 px-2 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs font-semibold text-[#f5d97a] focus:outline-none focus:border-[#c9a227] cursor-pointer"
                  >
                    <option value="ml">ml</option>
                    <option value="g">g</option>
                  </select>
                </div>
                {fieldErrors.volumeLote && (
                  <p className="mt-1 text-[11px] text-[#ff6b6b] font-semibold">
                    {fieldErrors.volumeLote}
                  </p>
                )}
              </div>
            </div>

            {/* Retractable Base Selector matching video (00:06, 00:09–00:11) */}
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
                    <span className="text-xs font-bold text-[#25D366]">
                      ✓ {baseSelecionadaDef?.nome || 'Base Própria'}
                    </span>
                  </div>
                  {baseCostInfo.custoPorMl > 0 && (
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#25D366] tabular-nums">
                      <span>
                        {formatMlCost(baseCostInfo.custoPorMl)} (
                        {formatCurrency(baseCostInfo.custoPor100ml)}/100ml)
                      </span>
                    </div>
                  )}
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
                  <span>{baseExpanded ? 'Fechar' : 'Trocar'}</span>
                  {baseExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {(baseExpanded || baseId === 'propria') && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#262626] space-y-2.5 bg-[#0e0e0e]">
                  {baseExpanded && (
                    <div className="space-y-2">
                      {BASES_MAC.map((b) => {
                        const calc = calcularCustoBaseMac(
                          b.id,
                          costConfig,
                          indice,
                          b.id === 'propria' ? ingredientesCustom : null
                        );
                        const selected = baseId === b.id;
                        const lines = b.detalhes
                          .split('\n')
                          .map((l) => l.trim())
                          .filter(Boolean);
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
                            className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#c9a227] bg-[#c9a227]/12'
                                : 'border-[#2c2c2c] bg-[#151515] hover:border-[#c9a227]/50'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`text-xs sm:text-sm font-extrabold ${
                                  selected ? 'text-[#f5d97a]' : 'text-[#eeeeee]'
                                }`}
                              >
                                {b.id === 'propria' ? '★ ' : ''}
                                {b.nome}
                              </span>
                              {calc.custoPorMl > 0 && (
                                <span className="font-mono text-[11px] font-bold text-[#25D366] tabular-nums shrink-0">
                                  {formatMlCost(calc.custoPorMl)} (
                                  {formatCurrency(calc.custoPor100ml)}/100ml)
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 space-y-0.5 text-[11px] text-[#999999]">
                              {lines.map((line) => (
                                <div key={line}>{line}</div>
                              ))}
                            </div>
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
                            className="w-full p-3 rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-left cursor-pointer"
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
                            autoCapitalize="words"
                            value={ing.nome}
                            onChange={(e) => {
                              clearFieldError('basePropria');
                              onTitleCaseChange(e, (formatted) =>
                                setIngredientesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, nome: formatted } : row
                                  )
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

            {/* Collapsible Rendimento do Lote & Envase matching video (00:07–00:08, 00:13–00:16) */}
            <div className="rounded-xl border border-[#3a3a3a] bg-[#121212] overflow-hidden">
              <button
                type="button"
                onClick={() => setRendimentoExpanded((v) => !v)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#181818] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-[#f5d97a]">
                    ⚗️ Rendimento do Lote &amp; Envase (opcional)
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {previewCusto.custoLote && (
                    <span className="font-mono text-xs font-bold text-[#25D366] tabular-nums">
                      {formatVolumeMl(previewCusto.custoLote.volumeMl)} ml
                    </span>
                  )}
                  {rendimentoExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[#c9a227]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#c9a227]" />
                  )}
                </div>
              </button>

              {rendimentoExpanded && (
                <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#262626] space-y-3 bg-[#0e0e0e]">
                  <div className="px-3 py-2 rounded-lg border border-[#c9a227]/35 bg-[#151515] text-center text-xs font-bold text-[#f5d97a]">
                    📏 Medida total do perfume criado
                  </div>

                  {previewCusto.custoLote ? (
                    <p className="text-xs text-[#cccccc] tabular-nums">
                      Medida total do perfume criado:{' '}
                      <strong className="font-mono text-[#f5d97a]">
                        {formatVolumeMl(previewCusto.custoLote.volumeMl)} ml
                      </strong>{' '}
                      ={' '}
                      <strong className="font-mono text-white">
                        {formatVolumeMl(previewCusto.custoLote.volEssLote)} ml
                      </strong>{' '}
                      essência +{' '}
                      <strong className="font-mono text-white">
                        {formatVolumeMl(previewCusto.custoLote.volBaseLote)} ml
                      </strong>{' '}
                      base
                    </p>
                  ) : (
                    <p className="text-xs text-[#999999]">
                      Informe a concentração (%) e a quantidade do lote para calcular o
                      rendimento.
                    </p>
                  )}

                  {/* 30 / 50 / 100 ml stepper rows with máx X */}
                  <div className="space-y-2">
                    {([30, 50, 100] as TamanhoML[]).map((tam) => {
                      const key = String(tam) as '30' | '50' | '100';
                      const qty = frascosLote[key] || 0;
                      const maxPossible = getMaxFrascoFor(tam);
                      return (
                        <div
                          key={tam}
                          className="px-3 py-2 rounded-lg border border-[#2c2c2c] bg-[#141414] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-xs font-bold text-[#eeeeee] tabular-nums w-12">
                              {tam} ml
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMaxFrasco(tam)}
                              className="px-2 py-0.5 rounded bg-[#c9a227]/15 border border-[#c9a227]/50 text-[10px] font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer tabular-nums transition-colors"
                            >
                              máx {maxPossible}
                            </button>
                            {qty > 0 && (
                              <span className="font-mono text-[11px] text-[#999999] tabular-nums">
                                = {qty * tam} ml
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStepFrasco(tam, -1)}
                              disabled={qty <= 0}
                              className="w-7 h-7 rounded-md border border-[#3a3a3a] bg-[#1a1a1a] text-[#eeeeee] hover:border-[#c9a227] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                              aria-label={`Diminuir frascos de ${tam}ml`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="0"
                              value={qty === 0 ? '' : String(qty)}
                              onChange={(e) =>
                                setFrascosLote((prev) => ({
                                  ...prev,
                                  [key]: Math.max(
                                    0,
                                    parseInt(e.target.value.replace(/\D/g, '') || '0', 10) || 0
                                  ),
                                }))
                              }
                              className="w-12 h-7 text-center rounded-md border border-[#3a3a3a] bg-[#0d0d0d] font-mono text-xs font-bold text-[#f5d97a] tabular-nums focus:outline-none focus:border-[#c9a227]"
                            />
                            <button
                              type="button"
                              onClick={() => handleStepFrasco(tam, 1)}
                              className="w-7 h-7 rounded-md border border-[#3a3a3a] bg-[#1a1a1a] text-[#eeeeee] hover:border-[#c9a227] flex items-center justify-center cursor-pointer"
                              aria-label={`Aumentar frascos de ${tam}ml`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Live Envasado / Sobra summary + Green Toggle */}
                  {previewCusto.custoLote && (
                    <div className="space-y-2 pt-1">
                      <div className="text-xs text-[#bbbbbb] space-y-0.5 tabular-nums">
                        <div>
                          Envasado:{' '}
                          <strong className="font-mono text-white">
                            {formatVolumeMl(previewCusto.volumeEnvasado)} ml
                          </strong>
                        </div>
                        <div>
                          Sobra p/ amostras:{' '}
                          <strong
                            className={`font-mono ${
                              previewCusto.sobraMl < 0 ? 'text-[#ff6b6b]' : 'text-[#f5d97a]'
                            }`}
                          >
                            {formatVolumeMl(previewCusto.sobraMl)} ml
                          </strong>
                          {previewCusto.custoSobra > 0 && (
                            <span className="text-[#999999] ml-1">
                              ({formatCurrency(previewCusto.custoSobra)})
                            </span>
                          )}
                        </div>
                      </div>

                      {previewCusto.sobraMl > 0.01 && previewCusto.volumeEnvasado > 0 && (
                        <button
                          type="button"
                          onClick={() => setAbsorverSobraCusto((v) => !v)}
                          className={`w-full p-2.5 rounded-lg border text-left text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                            absorverSobraCusto
                              ? 'border-[#25D366]/70 bg-[#25D366]/15 text-[#7ef3a8]'
                              : 'border-[#333333] bg-[#151515] text-[#aaaaaa] hover:border-[#25D366]/50'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                              absorverSobraCusto
                                ? 'bg-[#25D366] text-[#0d0d0d]'
                                : 'border border-[#555555]'
                            }`}
                          >
                            {absorverSobraCusto && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span className="tabular-nums">
                            {absorverSobraCusto
                              ? `Sobra de ${formatVolumeMl(previewCusto.sobraMl)} ml (${formatCurrency(
                                  previewCusto.custoSobra
                                )}) inclusa no custo dos frascos — toque para desativar`
                              : `Jogar sobra de ${formatVolumeMl(
                                  previewCusto.sobraMl
                                )} ml (${formatCurrency(
                                  previewCusto.custoSobra
                                )}) no custo dos frascos — toque para ativar`}
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* 4. Frascos do Lote & Custo Estimado por Tamanho (Retractable, matching video 00:17–00:22) */}
          <section className="pt-3 border-t border-[#2c2c2c]" data-field-key="tamanhosCatalogo">
            <div
              className={`rounded-xl border overflow-hidden ${
                fieldErrors.tamanhosCatalogo
                  ? 'border-[#c94a4a] ring-1 ring-[#c94a4a]/40 bg-[#141414]'
                  : 'border-[#c9a227]/45 bg-[#141414]'
              }`}
            >
              {/* Header */}
              <div className="p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                      4. Frascos do Lote e Custo Estimado{' '}
                      {temAlgumFrascoCadastrado ? '*' : ''}
                    </h3>
                    {baseCostInfo.custoPorMl > 0 && (
                      <p className="font-mono text-[11px] text-[#25D366] tabular-nums mt-0.5">
                        Base: {formatMlCost(baseCostInfo.custoPorMl)}
                      </p>
                    )}
                  </div>
                </div>

                {!temAlgumFrascoCadastrado ? (
                  <p className="text-xs text-[#ffb74d] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Nenhum frasco cadastrado em Insumos — opção desabilitada (você pode
                      editar depois que cadastrar).
                    </span>
                  </p>
                ) : (
                  <div className="rounded-lg border border-[#2f2f2f] bg-[#101010] px-3 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className={`block text-xs font-bold ${
                          fieldErrors.tamanhosCatalogo
                            ? 'text-[#ff6b6b]'
                            : tamanhosCatalogo.length > 0
                              ? 'text-[#25D366]'
                              : 'text-[#cccccc]'
                        }`}
                      >
                        {fieldErrors.tamanhosCatalogo
                          ? fieldErrors.tamanhosCatalogo
                          : tamanhosCatalogo.length > 0
                            ? `✓ Tamanhos no lote: ${tamanhosCatalogo.map((t) => `${t} ml`).join(', ')}`
                            : 'Nenhum tamanho selecionado — escolha ao menos 1 opção'}
                      </span>
                      <span className="block text-[10px] text-[#888888] mt-0.5">
                        Pode marcar mais de um tamanho
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFrascosExpanded((v) => !v)}
                      className="px-3 py-1 rounded-md border border-[#c9a227]/50 bg-[#c9a227]/12 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                    >
                      <span>{frascosExpanded ? 'Fechar' : 'Alterar'}</span>
                      {frascosExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {/* Expanded Size Selector Rows (matching 00:20) */}
                {frascosExpanded && (
                  <div className="space-y-2 pt-1">
                    {!temAlgumFrascoCadastrado && onOpenCustos && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenCustos({
                            key: 'emb:frasco50',
                            label: 'Vidro / Frasco 50ml',
                          });
                        }}
                        className="underline text-xs font-bold text-[#f5d97a] cursor-pointer"
                      >
                        Ir para Insumos → Custos de Bases & Frascos
                      </button>
                    )}

                    {([30, 50, 100] as TamanhoML[]).map((tam) => {
                      const enabled = temAlgumFrascoCadastrado && disponivelPorTam[tam];
                      const ativo = enabled && tamanhosCatalogo.includes(tam);
                      const breakdown = previewCusto.tamanhos[tam];
                      return (
                        <label
                          key={tam}
                          className={`px-3 py-2.5 rounded-lg border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                            !enabled
                              ? 'bg-[#0d0d0d] border-[#262626] opacity-45 pointer-events-none'
                              : ativo
                                ? 'bg-[#171717] border-[#c9a227]/75'
                                : 'bg-[#111111] border-[#2c2c2c] hover:border-[#c9a227]/45'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5 text-xs font-bold text-[#eeeeee]">
                            <input
                              type="checkbox"
                              disabled={!enabled}
                              checked={ativo}
                              onChange={() => handleToggleTamanho(tam)}
                              className="accent-[#c9a227] w-4 h-4"
                            />
                            <span>{tam} ml</span>
                          </span>
                          <span className="font-mono text-xs font-bold text-[#f5d97a] tabular-nums">
                            {formatCurrency(breakdown.total)}
                          </span>
                        </label>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => setFrascosExpanded(false)}
                      className="w-full py-2 rounded-lg border border-[#c9a227]/45 bg-[#c9a227]/12 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227]/20 cursor-pointer"
                    >
                      ✓ Concluir (
                      {tamanhosCatalogo.length > 0
                        ? tamanhosCatalogo.map((t) => `${t} ml`).join(', ')
                        : '0 selecionado'}
                      )
                    </button>
                  </div>
                )}

                {/* Liquid Batch Summary Line (matching 00:18 / 00:21) */}
                {temAlgumFrascoCadastrado && previewCusto.custoLote && (
                  <p className="text-[11px] text-[#bbbbbb] tabular-nums leading-relaxed">
                    Custo líquido deste lote ({formatVolumeMl(previewCusto.custoLote.volumeMl)}ml):{' '}
                    <strong className="font-mono text-white">
                      {formatCurrency(previewCusto.custoLote.totalLiquido)}
                    </strong>{' '}
                    ({formatVolumeMl(previewCusto.custoLote.volEssLote)}ml ess. +{' '}
                    {formatVolumeMl(previewCusto.custoLote.volBaseLote)}ml base)
                    {previewCusto.sobraRateadaAtiva && (
                      <span className="text-[#25D366]">
                        {' '}
                        · sobra rateada em {formatVolumeMl(previewCusto.volumeEnvasado)}ml
                      </span>
                    )}
                  </p>
                )}

                {/* Expandable Per-Size Itemized Breakdown Cards (matching 00:21–00:22) */}
                {temAlgumFrascoCadastrado && tamanhosCatalogo.length > 0 && (
                  <div className="space-y-2">
                    {tamanhosCatalogo.map((tam) => {
                      const key = String(tam) as '30' | '50' | '100';
                      const breakdown = previewCusto.tamanhos[tam];
                      const isOpen = Boolean(expandedBreakdowns[key]);
                      return (
                        <div
                          key={tam}
                          className="rounded-lg border border-[#2f2f2f] bg-[#101010] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedBreakdowns((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-[#171717] transition-colors cursor-pointer"
                          >
                            <span className="text-xs font-extrabold text-[#f5d97a] inline-flex items-center gap-1.5">
                              <span>{tam} ML</span>
                              <Check className="w-3.5 h-3.5 text-[#25D366]" />
                            </span>
                            <span className="inline-flex items-center gap-2 font-mono text-sm font-extrabold text-[#25D366] tabular-nums">
                              <span>{formatCurrency(breakdown.total)}</span>
                              {isOpen ? (
                                <ChevronUp className="w-3.5 h-3.5 text-[#999999]" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5 text-[#999999]" />
                              )}
                            </span>
                          </button>

                          {isOpen && (
                            <div className="px-3 pb-3 pt-2 border-t border-[#222222] space-y-1.5 text-xs">
                              <div className="flex justify-between text-[#cccccc]">
                                <span>Essência ({formatVolumeMl(breakdown.volEss)}ml)</span>
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(breakdown.custoEss)}
                                </span>
                              </div>
                              <div className="flex justify-between text-[#cccccc]">
                                <span>Base ({formatVolumeMl(breakdown.volBase)}ml)</span>
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(breakdown.custoBase)}
                                </span>
                              </div>
                              {breakdown.custoRateioSobra > 0 && (
                                <div className="flex justify-between text-[#25D366] font-semibold">
                                  <span>+ Rateio sobra</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCurrency(breakdown.custoRateioSobra)}
                                  </span>
                                </div>
                              )}
                              <div className="flex justify-between text-[#cccccc]">
                                <span>Frasco {tam}ml</span>
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(breakdown.custoFrasco)}
                                </span>
                              </div>
                              {breakdown.custoCaixa > 0 && (
                                <div className="flex justify-between text-[#cccccc]">
                                  <span>Caixa</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCurrency(breakdown.custoCaixa)}
                                  </span>
                                </div>
                              )}
                              {breakdown.custoEtiqueta > 0 && (
                                <div className="flex justify-between text-[#cccccc]">
                                  <span>Etiqueta</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCurrency(breakdown.custoEtiqueta)}
                                  </span>
                                </div>
                              )}
                              {breakdown.custoSacola > 0 && (
                                <div className="flex justify-between text-[#cccccc]">
                                  <span>Sacola</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCurrency(breakdown.custoSacola)}
                                  </span>
                                </div>
                              )}
                              {breakdown.extras.map((ex) => (
                                <div key={ex.itemKey} className="flex justify-between text-[#cccccc]">
                                  <span>{ex.nome}</span>
                                  <span className="font-mono tabular-nums">
                                    {formatCurrency(ex.custoUn)}
                                  </span>
                                </div>
                              ))}

                              {frascosDisponiveis.length > 0 && (
                                <div className="pt-1.5">
                                  <select
                                    value={frascosCustom[key]}
                                    onChange={(e) =>
                                      setFrascosCustom((prev) => ({
                                        ...prev,
                                        [key]: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-md border border-[#333333] text-[11px] text-[#cccccc] bg-[#161616]"
                                  >
                                    <option value="">Vidro padrão ({tam}ml)</option>
                                    {frascosDisponiveis.map((f) => (
                                      <option key={f.itemKey} value={f.itemKey}>
                                        {f.nome} ({formatCurrency(f.custoUnit)}/un)
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {temAlgumFrascoCadastrado && previewCusto.faltasDetalhadas.length > 0 && (
                  <div className="p-3 rounded-lg border border-[#ff9800]/50 bg-[#ff9800]/10 text-xs text-[#ffb74d] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Itens sem preço (clique direto no item para preencher):
                      </span>
                      {onOpenCustos && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenCustos();
                          }}
                          className="underline text-[11px] font-bold text-[#f5d97a] cursor-pointer"
                        >
                          Ver todos em Insumos → Custos
                        </button>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {previewCusto.faltasDetalhadas.map((item: MissingPriceAction, idx: number) => (
                        <button
                          key={`${item.kind}_${item.kind === 'custos' ? item.targetKey : item.field}_${idx}`}
                          type="button"
                          onClick={() => {
                            if (item.kind === 'custos') {
                              onClose();
                              onOpenCustos?.({ key: item.targetKey, label: item.label });
                              return;
                            }
                            const fieldKey =
                              item.field === 'baseId'
                                ? 'basePropria'
                                : item.field === 'essencia'
                                  ? essenciaModoCusto === 'auto' && essenciasDisponiveis.length > 0
                                    ? 'essenciaInsumoKey'
                                    : 'essenciaValorTotal'
                                  : item.field;
                            if (item.field === 'baseId') setBaseExpanded(true);
                            requestAnimationFrame(() => {
                              const el = formScrollRef.current?.querySelector(
                                `[data-field-key="${fieldKey}"]`
                              ) as HTMLElement | null;
                              if (!el) return;
                              el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              const inp = el.querySelector(
                                'input, select'
                              ) as HTMLInputElement | HTMLSelectElement | null;
                              if (inp) {
                                inp.focus({ preventScroll: true });
                                if ('select' in inp && typeof inp.select === 'function') {
                                  inp.select();
                                }
                              }
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#ff9800]/75 bg-[#151515] text-[#f5d97a] text-[11px] font-bold hover:border-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>{item.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 5. Controle de Maceração (matching video 00:23) */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              5. Controle de Maceração
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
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
                  Dias de Maceração *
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
            </div>

            <div className="px-3.5 py-2.5 rounded-lg border border-[#d4af37]/35 bg-[#101010] flex items-center justify-between text-xs">
              <span className="text-[#bbbbbb]">📅 Data Final Prevista:</span>
              <span className="font-mono text-sm font-extrabold text-[#f5d97a] tabular-nums">
                {dataFinalPreview.formatted}
              </span>
            </div>
          </section>

          {/* 6. Notas Olfativas, Avaliação & Feedback (Opcional) (matching video 00:24–00:26) */}
          <section className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                6. Notas Olfativas, Avaliação &amp; Feedback (Opcional)
              </h3>
              {registrarNotas && notaMediaCalc > 0 && (
                <span className="font-mono text-xs font-bold text-[#f5d97a] inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#c9a227]" />
                  Média: {notaMediaCalc.toFixed(1)}/10
                </span>
              )}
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
                  autoCapitalize="words"
                  value={notaInput}
                  onChange={(e) => onTitleCaseChange(e, setNotaInput)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddNotaCustom();
                    }
                  }}
                  placeholder="Adicionar nota personalizada"
                  className="flex-1 px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleAddNotaCustom}
                  className="px-3.5 py-2 rounded-lg border border-[#c9a227]/50 bg-[#151515] text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227]/15 cursor-pointer whitespace-nowrap"
                >
                  + Add
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1.5">
                Resultado do Lote (Opcional)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: '', label: '⏳ Em Teste' },
                    { id: 'aprovado', label: '✅ Aprovado' },
                    { id: 'reprovado', label: '❌ Reprovado' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setResultado(opt.id)}
                    className={`py-2 px-2 rounded-lg border text-xs font-bold text-center cursor-pointer transition-colors ${
                      resultado === opt.id
                        ? opt.id === 'aprovado'
                          ? 'border-[#25D366] bg-[#25D366]/15 text-[#25D366]'
                          : opt.id === 'reprovado'
                            ? 'border-[#c94a4a] bg-[#c94a4a]/15 text-[#ff6b6b]'
                            : 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                        : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:border-[#c9a227]/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Expandable Formula Rating Toggle matching video (00:25) */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setRegistrarNotas((prev) => {
                    const next = !prev;
                    if (!next) {
                      setNotaSimilaridade(0);
                      setNotaProjecao(0);
                      setNotaFixacao(0);
                    }
                    return next;
                  });
                }}
                className={`w-full px-3 py-2.5 rounded-lg border text-left text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition-colors ${
                  registrarNotas
                    ? 'border-[#c9a227] bg-[#c9a227]/12 text-[#f5d97a]'
                    : 'border-[#333333] bg-[#111111] text-[#cccccc] hover:border-[#c9a227]/50'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${
                    registrarNotas
                      ? 'bg-[#c9a227] text-[#0d0d0d]'
                      : 'border border-[#555555]'
                  }`}
                >
                  {registrarNotas && <Check className="w-3 h-3 stroke-[3]" />}
                </span>
                <Star className="w-3.5 h-3.5 text-[#f5d97a] shrink-0" />
                <span>
                  Registrar notas da fórmula (Similaridade, Projeção e Fixação de 1 a 10)
                </span>
              </button>

              {registrarNotas && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: 'Similaridade', value: notaSimilaridade, setter: setNotaSimilaridade },
                    { label: 'Projeção', value: notaProjecao, setter: setNotaProjecao },
                    { label: 'Fixação', value: notaFixacao, setter: setNotaFixacao },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="p-2.5 rounded-lg border border-[#2c2c2c] bg-[#111111]"
                    >
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#aaaaaa]">{s.label}</span>
                        <span className="font-mono font-bold text-[#f5d97a]">
                          {s.value}/10
                        </span>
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
              )}
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Feedback / Anotações da Fórmula (Opcional)
              </label>
              <textarea
                rows={2}
                autoCapitalize="words"
                value={feedback}
                onChange={(e) => onTitleCaseChange(e, setFeedback)}
                placeholder="Anotações sobre evolução, cheiro na saída, rendimento, ajustes para o próximo lote..."
                className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white focus:outline-none focus:border-[#c9a227]"
              />
            </div>
          </section>
        </form>

        {/* Footer matching video full-width gold button */}
        <div className="border-t border-[#d4af37]/25 bg-[#151515] shrink-0">
          {stockWarnings.length > 0 && (
            <div className="px-5 sm:px-7 pt-3 pb-0">
              <div className="px-3 py-2.5 rounded-lg border border-[#ff9800]/65 bg-[#ff9800]/10 text-[11px] text-[#ffd48a] flex items-start gap-2 break-words">
                <AlertTriangle className="w-3.5 h-3.5 text-[#ff9800] shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold text-[#ffb74d]">
                    Aviso de estoque insuficiente (você ainda pode salvar):
                  </p>
                  <p className="leading-snug">{stockWarnings.slice(0, 3).join(' · ')}</p>
                </div>
              </div>
            </div>
          )}
          {error && (
            <div className="px-5 sm:px-7 pt-3 pb-0">
              <div className="px-3 py-2 rounded-lg border border-[#c94a4a]/80 bg-[#c94a4a]/15 text-[11px] text-[#ff8a8a] font-semibold flex items-start gap-2 break-words">
                <AlertCircle className="w-3.5 h-3.5 text-[#ff6b6b] shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            </div>
          )}
          <div className="px-5 sm:px-7 py-3.5 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[#444444] text-xs font-semibold text-[#bbbbbb] hover:text-white transition-all duration-150 cursor-pointer shrink-0"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="flex-1 py-3 px-6 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs sm:text-sm font-bold shadow-[0_6px_18px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 disabled:opacity-60 transition-all duration-150 cursor-pointer"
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
