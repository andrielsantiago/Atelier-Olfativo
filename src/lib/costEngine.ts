import {
  BaseCostCalculation,
  BaseMacDefinition,
  CostProductionConfig,
  CustomFrascoCostInput,
  EmbalagemExtraInfo,
  EssenciaInsumoOption,
  IndexedInsumoItem,
  IndexedInsumoResult,
  IngredienteCustom,
  InsumoCategoriaId,
  InsumoCompra,
  InsumoCompraItem,
  MaceracaoDaysCalc,
  MaceracaoRecord,
  ParsedQuantidade,
  PerfumeCatalogCostResult,
  ResolvedEmbalagemExtraResult,
  ResolvedEmbalagemResult,
  SharedInsumoSource,
  TamanhoCostBreakdown,
  TamanhoCustomCostBreakdown,
  TamanhoML,
} from '../types/atelier';

export const BASES_MAC: BaseMacDefinition[] = [
  {
    id: 'turbo-nickson-v2',
    nome: 'Base Turbo - Nickson',
    detalhes:
      '92% Álcool 96 GL\n4% Água Deionizada\n1% Propanediol (Propilenoglicol)\n2% Iso-e Super\n1% Ambroxan 10%',
  },
  {
    id: 'turbo-leandro',
    nome: 'Base Turbo - Leandro',
    detalhes:
      '90,5% Álcool 96 GL\n4% Água Deionizada\n4% Blend Turbo\n1,5% Propanediol (Propilenoglicol)',
  },
  {
    id: 'clean-nickson',
    nome: 'Base Clean - Nickson',
    detalhes:
      '93% Álcool 96 GL\n5% Água Deionizada\n2% Propanediol (Propilenoglicol)',
  },
  {
    id: 'clean-leandro',
    nome: 'Base Clean - Leandro',
    detalhes:
      '94,5% Álcool 96 GL\n4% Água Deionizada\n1,5% Propanediol (Propilenoglicol)',
  },
  {
    id: 'propria',
    nome: 'Base Própria (personalizada)',
    detalhes: 'Monte sua própria fórmula de base abaixo',
  },
];

export const BASES_MAC_LEGADO: BaseMacDefinition[] = [
  {
    id: 'turbo-nickson',
    nome: 'Base Turbo - Nickson (Fórmula anterior)',
    nomeFicha: 'Base Turbo - Nickson',
    detalhes:
      '90% Álcool 96 GL\n5% Água Deionizada\n2% Propanediol (Propilenoglicol)\n2% Iso-e Super\n1% Ambroxan 10%',
  },
];

export function buscarBaseMacPorId(baseId: string): BaseMacDefinition | null {
  return (
    BASES_MAC.find((b) => b.id === baseId) ||
    BASES_MAC_LEGADO.find((b) => b.id === baseId) ||
    null
  );
}

export const CATEGORIAS_INSUMO_ITEM: Array<{
  id: InsumoCategoriaId;
  label: string;
  curto: string;
}> = [
  { id: 'essencia', label: 'Essências', curto: 'Essências' },
  { id: 'base', label: 'Álcool & Bases', curto: 'Álcool & Bases' },
  { id: 'frasco', label: 'Frascos & Válvulas', curto: 'Frascos' },
  { id: 'embalagem', label: 'Rótulos & Embalagens', curto: 'Embalagens' },
  { id: 'equipamento', label: 'Equipamentos', curto: 'Equipamentos' },
  { id: 'outros', label: 'Outros', curto: 'Outros' },
];

export const CATEGORIAS_INSUMO: Array<{
  id: InsumoCategoriaId;
  label: string;
  curto: string;
}> = [
  ...CATEGORIAS_INSUMO_ITEM,
  { id: 'frete', label: 'Frete / Logística', curto: 'Frete' },
];

export function infoCategoriaInsumo(catId: InsumoCategoriaId | string) {
  return (
    CATEGORIAS_INSUMO.find((c) => c.id === catId) ||
    CATEGORIAS_INSUMO[CATEGORIAS_INSUMO.length - 1]
  );
}

export const CARTAO_BANCOS = [
  'Nubank',
  'C6 Bank',
  'Inter',
  'Santander',
  'Mercado Pago',
  'Itaú',
  'Bradesco',
  'Neon',
  'Digio',
  'Outro',
];

export const CASAS_FIXAS_MAC = [
  'Atenas',
  'AZ Fragrâncias',
  'Big Essências',
  'Essencial Essências',
  'Empório das Essências',
  'NeuroAroma',
  'Nova Essência',
  'Essência Nova',
  'Panô Artes',
  'Paris Essências',
  'Reino das Essências',
  'Rinem',
  'Symrise',
  'Vaporo',
  'Vya Fragrance',
];

export const NOTAS_SUGERIDAS_MAC = [
  'Baunilha',
  'Oud',
  'Âmbar',
  'Cítrico',
  'Amadeirado',
  'Floral',
  'Frutado',
  'Especiado',
  'Aromático',
  'Couro',
  'Almiscar',
  'Patchouli',
  'Rosa',
  'Jasmim',
  'Bergamota',
  'Sândalo',
  'Tonka',
  'Chocolate',
  'Café',
  'Marinho',
  'Fougère',
  'Gourmand',
];

export const NOMES_INSUMO_SUGERIDOS = [
  'Álcool 96 GL',
  'Água Deionizada',
  'Propanediol (Propilenoglicol)',
  'Iso-e Super',
  'Ambroxan 10%',
  'Blend Turbo',
  'Frasco 30ml',
  'Frasco 50ml',
  'Frasco 100ml',
  'Caixa do Perfume',
  'Etiqueta do Vidro',
  'Sacola',
];

export const INGREDIENTES_BASE_PADRAO: Array<{
  slug: string;
  nome: string;
  keywords: string[][];
}> = [
  { slug: 'alcool-96-gl', nome: 'Álcool 96 GL', keywords: [['alcool']] },
  {
    slug: 'agua-deionizada',
    nome: 'Água Deionizada',
    keywords: [
      ['agua', 'deionizada'],
      ['agua', 'destilada'],
      ['agua', 'desmineralizada'],
    ],
  },
  {
    slug: 'propanediol-propilenoglicol',
    nome: 'Propanediol (Propilenoglicol)',
    keywords: [['propanediol'], ['propilenoglicol'], ['propileno']],
  },
  {
    slug: 'iso-e-super',
    nome: 'Iso-e Super',
    keywords: [['iso', 'super'], ['isoesuper']],
  },
  { slug: 'ambroxan-10', nome: 'Ambroxan 10%', keywords: [['ambroxan']] },
  {
    slug: 'blend-turbo',
    nome: 'Blend Turbo',
    keywords: [['blend', 'turbo'], ['blend']],
  },
];

export const EMBALAGENS_PADRAO_SLOTS: Array<{
  key: 'frasco30' | 'frasco50' | 'frasco100' | 'caixa' | 'etiqueta' | 'sacola';
  nome: string;
  cats: InsumoCategoriaId[];
  keywords: string[][];
}> = [
  {
    key: 'frasco30',
    nome: 'Vidro / Frasco 30ml',
    cats: ['frasco', 'embalagem'],
    keywords: [
      ['frasco', '30'],
      ['vidro', '30'],
      ['30ml'],
      ['30 ml'],
    ],
  },
  {
    key: 'frasco50',
    nome: 'Vidro / Frasco 50ml',
    cats: ['frasco', 'embalagem'],
    keywords: [
      ['frasco', '50'],
      ['vidro', '50'],
      ['50ml'],
      ['50 ml'],
    ],
  },
  {
    key: 'frasco100',
    nome: 'Vidro / Frasco 100ml',
    cats: ['frasco', 'embalagem'],
    keywords: [
      ['frasco', '100'],
      ['vidro', '100'],
      ['100ml'],
      ['100 ml'],
    ],
  },
  {
    key: 'caixa',
    nome: 'Caixa do Perfume',
    cats: ['embalagem', 'frasco', 'outros'],
    keywords: [['caixa'], ['cartucho']],
  },
  {
    key: 'etiqueta',
    nome: 'Etiqueta do Vidro',
    cats: ['embalagem', 'outros'],
    keywords: [['etiqueta'], ['rotulo'], ['adesivo']],
  },
  {
    key: 'sacola',
    nome: 'Sacola',
    cats: ['embalagem', 'outros'],
    keywords: [['sacola'], ['sacolinha'], ['bag']],
  },
];

export function criarConfigCustosPadrao(): CostProductionConfig {
  const ingredientesBase: CostProductionConfig['ingredientesBase'] = {};
  INGREDIENTES_BASE_PADRAO.forEach((ing) => {
    ingredientesBase[ing.slug] = { itemKey: '', custoManualMl: 0, modo: 'auto' };
  });
  const embalagens: CostProductionConfig['embalagens'] = {};
  EMBALAGENS_PADRAO_SLOTS.forEach((slot) => {
    embalagens[slot.key] = { itemKey: '', custoManualUn: 0, modo: 'auto' };
  });
  return {
    ratearFreteDesconto: true,
    ingredientesBase,
    embalagens,
    embalagensExtras: {},
  };
}

export function garantirConfigCustos(raw?: Partial<CostProductionConfig> | null): CostProductionConfig {
  const basePadrao = criarConfigCustosPadrao();
  if (!raw || typeof raw !== 'object') return basePadrao;
  return {
    ratearFreteDesconto: raw.ratearFreteDesconto !== false,
    ingredientesBase: {
      ...basePadrao.ingredientesBase,
      ...(raw.ingredientesBase || {}),
    },
    embalagens: {
      ...basePadrao.embalagens,
      ...(raw.embalagens || {}),
    },
    embalagensExtras: { ...(raw.embalagensExtras || {}) },
    updatedAt: raw.updatedAt,
  };
}

export function normalizarTexto(s: unknown): string {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizarSlug(s: unknown): string {
  return normalizarTexto(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function capitalizeWords(str: string): string {
  if (!str) return str;
  return str.replace(/\s+/g, ' ').replace(/(^|\s)\S/g, (l) => l.toUpperCase());
}

/**
 * Formats user-typed text into PT-BR Title Case ("hugo boss" -> "Hugo Boss")
 * while preserving trailing/internal spaces during live typing and keeping
 * unit suffixes attached to numbers (e.g. "100ml", "50g", "2x 500ml", "1L") intact.
 */
export function toTitleCaseLive(str: string): string {
  if (!str) return '';
  return str.replace(
    /(^|[^0-9a-zA-ZÀ-ÖØ-öø-ÿ])([a-zA-ZÀ-ÖØ-öø-ÿ])([a-zA-ZÀ-ÖØ-öø-ÿ]*)/g,
    (_match, sep: string, first: string, rest: string) =>
      sep + first.toLocaleUpperCase('pt-BR') + rest.toLocaleLowerCase('pt-BR')
  );
}

export function formatTitleCase(str: string): string {
  return toTitleCaseLive(str).replace(/\s+/g, ' ').trim();
}

export function safeExternalUrl(url: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return 'https://' + trimmed;
}

export function formatCurrency(v: number): string {
  const safe = Number.isFinite(v) ? v : 0;
  return safe.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export type QuantidadeUnidade = 'ml' | 'g' | 'un';

export function formatUnitCost(
  v: number,
  unidade: QuantidadeUnidade = 'ml'
): string {
  if (unidade === 'un') {
    return `${formatCurrency(v)}/un`;
  }
  const n = Number(v || 0);
  if (!Number.isFinite(n) || n <= 0) return `R$ 0,00/${unidade}`;
  const d4 = Number(n.toFixed(4));
  let dec = 4;
  if (Math.abs(d4 - Number(n.toFixed(2))) < 0.0001) dec = 2;
  else if (Math.abs(d4 - Number(n.toFixed(3))) < 0.0001) dec = 3;
  return 'R$ ' + n.toFixed(dec).replace('.', ',') + '/' + unidade;
}

export function formatMlCost(v: number): string {
  return formatUnitCost(v, 'ml');
}

export function formatVolumeMl(n: number): string {
  const val = Number(n || 0);
  if (!Number.isFinite(val)) return '0';
  if (Math.abs(val - Math.round(val)) < 0.05) return String(Math.round(val));
  return val.toFixed(1).replace('.', ',');
}

export function parseCurrencyInput(raw: string): number {
  const cleaned = String(raw || '').replace(/[^\d.,]/g, '');
  if (!cleaned) return 0;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }
  const num = Number(normalized);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function sanitizeDecimalInput(raw: string): string {
  const cleaned = String(raw || '').replace(/[^\d.,]/g, '');
  let hasSep = false;
  let out = '';
  for (const ch of cleaned) {
    if (ch === ',' || ch === '.') {
      if (!hasSep) {
        out += ch;
        hasSep = true;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

export function parseDecimalInput(raw: string): number {
  const num = parseFloat(String(raw || '').replace(',', '.'));
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function parseDateUTC(dateVal: string | Date | null | undefined): Date | null {
  if (!dateVal) return null;
  if (dateVal instanceof Date) return isNaN(dateVal.getTime()) ? null : dateVal;
  const s = String(dateVal).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const d = new Date(`${s}T00:00:00Z`);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function toInputDateUTC(dateVal: string | Date | null | undefined): string {
  const d = parseDateUTC(dateVal);
  if (!d) return new Date().toISOString().slice(0, 10);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatPtBrDateUTC(dateVal: string | Date | null | undefined): string {
  const d = parseDateUTC(dateVal);
  if (!d) return '—';
  const day = String(d.getUTCDate()).padStart(2, '0');
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

export function parseQuantidadeInsumo(
  texto: string,
  categoria: string = ''
): ParsedQuantidade | null {
  const raw = String(texto || '').trim();
  if (!raw) return null;
  const limpo = normalizarTexto(raw).replace(/,/g, '.');
  const ehEmbalagem =
    categoria === 'frasco' ||
    categoria === 'embalagem' ||
    categoria === 'equipamento';

  if (!ehEmbalagem) {
    const embVolMatch = limpo.match(
      /^(\d+(?:\.\d+)?)\s*(?:frascos?|vidros?|un|und|unid|unidades?|pcs?|cx|caixas?)\s*(?:de\s*)?(\d+(?:\.\d+)?)\s*(mls?|mililitros?|l|lt|lts|litros?|g|gr|grs|grms|gramas?|kg|kgs|kilos?|quilos?)\b/i
    );
    if (embVolMatch) {
      const qtdEmb = parseFloat(embVolMatch[1]);
      const qtdInterna = parseFloat(embVolMatch[2]);
      const unInt = embVolMatch[3].toLowerCase();
      if (!isNaN(qtdEmb) && qtdEmb > 0 && !isNaN(qtdInterna) && qtdInterna > 0) {
        const total = qtdEmb * qtdInterna;
        if (/^(ml|mls|mililitro|mililitros)$/.test(unInt)) {
          return { qtdBase: total, tipo: 'volume', unidade: 'ml', aproxPeso: false };
        }
        if (/^(l|lt|lts|litro|litros)$/.test(unInt)) {
          return { qtdBase: total * 1000, tipo: 'volume', unidade: 'ml', aproxPeso: false };
        }
        if (/^(g|gr|grs|grms|grama|gramas)$/.test(unInt)) {
          return { qtdBase: total, tipo: 'peso', unidade: 'g', aproxPeso: true };
        }
        if (/^(kg|kgs|kilo|kilos|quilo|quilos)$/.test(unInt)) {
          return { qtdBase: total * 1000, tipo: 'peso', unidade: 'g', aproxPeso: true };
        }
      }
    }
  }

  let mult = 1;
  let resto = limpo;
  const multMatch = limpo.match(/^(\d+(?:\.\d+)?)\s*[x*]\s*(?:de\s*)?(.+)$/i);
  if (multMatch) {
    const mVal = parseFloat(multMatch[1]);
    if (!isNaN(mVal) && mVal > 0) {
      mult = mVal;
      resto = multMatch[2].trim();
    }
  }

  if (!ehEmbalagem) {
    const liqMatch = resto.match(
      /(\d+(?:\.\d+)?)\s*(mls?|mililitros?|l|lt|lts|litros?|g|gr|grs|grms|gramas?|kg|kgs|kilos?|quilos?)\b/i
    );
    if (liqMatch) {
      const numLiq = parseFloat(liqMatch[1]);
      const unLiq = liqMatch[2].toLowerCase();
      if (!isNaN(numLiq) && numLiq > 0) {
        const totalLiq = numLiq * mult;
        if (/^(ml|mls|mililitro|mililitros)$/.test(unLiq)) {
          return { qtdBase: totalLiq, tipo: 'volume', unidade: 'ml', aproxPeso: false };
        }
        if (/^(l|lt|lts|litro|litros)$/.test(unLiq)) {
          return { qtdBase: totalLiq * 1000, tipo: 'volume', unidade: 'ml', aproxPeso: false };
        }
        if (/^(g|gr|grs|grms|grama|gramas)$/.test(unLiq)) {
          return { qtdBase: totalLiq, tipo: 'peso', unidade: 'g', aproxPeso: true };
        }
        if (/^(kg|kgs|kilo|kilos|quilo|quilos)$/.test(unLiq)) {
          return { qtdBase: totalLiq * 1000, tipo: 'peso', unidade: 'g', aproxPeso: true };
        }
      }
    }
  }

  const numMatch = resto.match(/(\d+(?:\.\d+)?)\s*([a-z]+)?/i);
  if (!numMatch) return null;
  const num = parseFloat(numMatch[1]);
  if (isNaN(num) || num <= 0) return null;
  const totalNum = num * mult;
  const un = (numMatch[2] || '').toLowerCase();

  if (/^(ml|mls|mililitro|mililitros)$/.test(un)) {
    return { qtdBase: totalNum, tipo: 'volume', unidade: 'ml', aproxPeso: false };
  }
  if (/^(l|lt|lts|litro|litros)$/.test(un)) {
    return { qtdBase: totalNum * 1000, tipo: 'volume', unidade: 'ml', aproxPeso: false };
  }
  if (/^(g|gr|grs|grms|grama|gramas)$/.test(un)) {
    return { qtdBase: totalNum, tipo: 'peso', unidade: 'g', aproxPeso: true };
  }
  if (/^(kg|kgs|kilo|kilos|quilo|quilos)$/.test(un)) {
    return { qtdBase: totalNum * 1000, tipo: 'peso', unidade: 'g', aproxPeso: true };
  }
  if (
    /^(un|und|unid|unidade|unidades|pc|pcs|frasco|frascos|vidro|vidros|cx|caixa|caixas|etiqueta|etiquetas|folha|folhas|rolo|rolos|valvula|valvulas|tampa|tampas|sacola|sacolas|panfleto|panfletos|cartao|cartoes|saco|sacos|lacre|lacres|fita|fitas|adesivo|adesivos|rotulo|rotulos|amostra|amostras)$/.test(
      un
    )
  ) {
    return { qtdBase: totalNum, tipo: 'unidade', unidade: 'un', aproxPeso: false };
  }
  if (
    ehEmbalagem &&
    !/^(ml|mls|mililitro|mililitros|l|lt|lts|litro|litros|g|gr|grs|grms|grama|gramas|kg|kgs|kilo|kilos|quilo|quilos)$/.test(
      un
    )
  ) {
    return { qtdBase: totalNum, tipo: 'unidade', unidade: 'un', aproxPeso: false };
  }
  if (!un && categoria === 'essencia' && totalNum >= 5) {
    return { qtdBase: totalNum, tipo: 'volume', unidade: 'ml', aproxPeso: false };
  }
  return null;
}

export function defaultUnidadePorCategoria(
  categoria: InsumoCategoriaId | string
): QuantidadeUnidade {
  if (categoria === 'essencia' || categoria === 'base') return 'ml';
  return 'un';
}

export function extrairNumeroEUnidade(
  quantidadeStr: string,
  fallbackUnidade: QuantidadeUnidade = 'ml'
): { numero: string; unidade: QuantidadeUnidade } {
  const raw = String(quantidadeStr || '').trim();
  if (!raw) {
    return { numero: '', unidade: fallbackUnidade };
  }

  if (/^\d+(?:[.,]\d+)?$/.test(raw)) {
    return {
      numero: sanitizeDecimalInput(raw),
      unidade: fallbackUnidade,
    };
  }

  const parsed = parseQuantidadeInsumo(
    raw,
    fallbackUnidade === 'un' ? 'frasco' : 'essencia'
  );
  if (parsed && parsed.qtdBase > 0) {
    const numStr = Number.isInteger(parsed.qtdBase)
      ? String(parsed.qtdBase)
      : String(Number(parsed.qtdBase.toFixed(4))).replace('.', ',');
    return { numero: numStr, unidade: parsed.unidade };
  }

  const lower = normalizarTexto(raw);
  let unidade: QuantidadeUnidade = fallbackUnidade;
  if (/\d\s*(ml|mls|mililitros?|l|lt|lts|litros?)\b/.test(lower)) {
    unidade = 'ml';
  } else if (/\d\s*(g|gr|grs|grms|gramas?|kg|kgs|kilos?|quilos?)\b/.test(lower)) {
    unidade = 'g';
  } else if (/\d\s*(un|und|unid|unidades?|pcs?)\b/.test(lower)) {
    unidade = 'un';
  }

  return {
    numero: sanitizeDecimalInput(raw),
    unidade,
  };
}

export function combinarQuantidadeUnidade(
  numeroStr: string,
  unidade: QuantidadeUnidade,
  stripTrailingSep: boolean = false
): string {
  let clean = sanitizeDecimalInput(numeroStr).trim();
  if (stripTrailingSep) {
    clean = clean.replace(/[.,]+$/, '');
  }
  if (!clean) return '';
  return `${clean}${unidade}`;
}

export function normalizarItensCompra(compra: Partial<InsumoCompra> | null | undefined): InsumoCompraItem[] {
  if (Array.isArray(compra?.itens) && compra.itens.length > 0) {
    return compra.itens.map((it) => ({
      nome: String(it.nome || 'Insumo'),
      categoria: (it.categoria as InsumoCategoriaId) || 'outros',
      quantidade: String(it.quantidade || ''),
      valor: Number(it.valor || 0),
    }));
  }
  return [
    {
      nome: String(compra?.nome || 'Insumo'),
      categoria: (compra?.categoria as InsumoCategoriaId) || 'outros',
      quantidade: String(compra?.quantidade || ''),
      valor: Number(compra?.valor || 0),
    },
  ];
}

export function calcularTotaisCompra(compra: Partial<InsumoCompra> | null | undefined) {
  const itens = normalizarItensCompra(compra);
  const subtotalItens = itens.reduce((s, it) => s + Number(it.valor || 0), 0);
  const frete = Number(compra?.frete || 0);
  const desconto = Number(compra?.desconto || 0);
  const total = Number(
    compra?.valor != null ? compra.valor : Math.max(0, subtotalItens + frete - desconto)
  );
  return { itens, subtotalItens, frete, desconto, total };
}

export function textoPagamentoCompra(compra: Partial<InsumoCompra> | null | undefined): string {
  const fp = compra?.formaPagamento || '';
  if (!fp) return '';
  if (fp === 'pix') return 'PIX';
  if (fp === 'cartao') {
    const banco = compra?.cartaoBanco || 'Cartão';
    const mod = compra?.cartaoModalidade === 'parcelado' ? 'parcelado' : 'avista';
    const parc = parseInt(String(compra?.parcelas || 1), 10);
    const { total } = calcularTotaisCompra(compra);
    if (mod === 'parcelado' && parc >= 2) {
      return `${banco} · ${parc}x de ${formatCurrency(total / parc)}`;
    }
    return `${banco} · À vista`;
  }
  return '';
}

export function ordenarComprasMaisRecentes(compras: InsumoCompra[]): InsumoCompra[] {
  return compras
    .map((compra, idx) => ({ compra, idx }))
    .sort((a, b) => {
      const da = toInputDateUTC(a.compra.dataCompra);
      const db = toInputDateUTC(b.compra.dataCompra);
      if (db !== da) return db.localeCompare(da);

      const ca = a.compra.createdAt || '';
      const cb = b.compra.createdAt || '';
      if (cb !== ca) return cb.localeCompare(ca);

      const ua = a.compra.updatedAt || '';
      const ub = b.compra.updatedAt || '';
      if (ub !== ua) return ub.localeCompare(ua);

      return b.idx - a.idx;
    })
    .map((entry) => entry.compra);
}

export function construirIndiceItensInsumo(
  compras: InsumoCompra[],
  rawConfig?: CostProductionConfig | null
): IndexedInsumoResult {
  const cfg = garantirConfigCustos(rawConfig);
  const mapa = new Map<string, IndexedInsumoItem>();
  const ordenadas = ordenarComprasMaisRecentes(compras);

  ordenadas.forEach((compra) => {
    const { itens, subtotalItens, total } = calcularTotaisCompra(compra);
    const fator =
      cfg.ratearFreteDesconto && subtotalItens > 0 ? total / subtotalItens : 1;
    const dataStr = formatPtBrDateUTC(compra.dataCompra);

    for (let itIdx = itens.length - 1; itIdx >= 0; itIdx--) {
      const it = itens[itIdx];
      const key = normalizarTexto(it.nome);
      if (!key) continue;
      const parsed = parseQuantidadeInsumo(it.quantidade, it.categoria);
      if (!parsed || parsed.qtdBase <= 0) continue;

      const custoEfetivo = Number(it.valor || 0) * fator;
      const custoUnit = custoEfetivo / parsed.qtdBase;
      if (custoUnit <= 0) continue;

      if (!mapa.has(key)) {
        mapa.set(key, {
          itemKey: key,
          nome: it.nome,
          categoria: it.categoria,
          quantidade: it.quantidade,
          valorItem: Number(it.valor || 0),
          custoEfetivo,
          tipo: parsed.tipo,
          unidade: parsed.unidade,
          aproxPeso: parsed.aproxPeso,
          custoUnit,
          fornecedor: compra.fornecedor || '',
          dataStr,
        });
      }
    }
  });

  return {
    mapa,
    lista: Array.from(mapa.values()),
  };
}

export function listarEssenciasInsumos(
  compras: InsumoCompra[],
  rawConfig?: CostProductionConfig | null
): EssenciaInsumoOption[] {
  const cfg = garantirConfigCustos(rawConfig);
  const mapa = new Map<string, EssenciaInsumoOption>();
  const ordenadas = ordenarComprasMaisRecentes(compras);

  ordenadas.forEach((compra) => {
    const { itens, subtotalItens, total } = calcularTotaisCompra(compra);
    const fator =
      cfg.ratearFreteDesconto && subtotalItens > 0 ? total / subtotalItens : 1;
    const dataStr = formatPtBrDateUTC(compra.dataCompra);

    for (let itIdx = itens.length - 1; itIdx >= 0; itIdx--) {
      const it = itens[itIdx];
      const keyBase = normalizarTexto(it.nome);
      if (!keyBase) continue;
      const ehEssencia = it.categoria === 'essencia' || keyBase.includes('essencia');
      if (!ehEssencia) continue;

      const custoEfetivo = Number(it.valor || 0) * fator;
      if (custoEfetivo <= 0) continue;

      const parsed = parseQuantidadeInsumo(it.quantidade, 'essencia');
      const temMedida = Boolean(
        parsed &&
          (parsed.tipo === 'volume' || parsed.tipo === 'peso') &&
          parsed.qtdBase > 0
      );
      const custoUnit = temMedida && parsed ? custoEfetivo / parsed.qtdBase : 0;

      const key =
        keyBase === 'essencia' || keyBase === 'essencias'
          ? `${keyBase}__${compra.id}__${itIdx}`
          : keyBase;

      if (!mapa.has(key)) {
        mapa.set(key, {
          itemKey: key,
          nome: it.nome,
          categoria: it.categoria,
          quantidade: it.quantidade,
          valorItem: Number(it.valor || 0),
          custoEfetivo,
          temMedida,
          custoUnit,
          fornecedor: compra.fornecedor || '',
          dataStr,
        });
      }
    }
  });

  return Array.from(mapa.values());
}

export function textoCorrespondeKeywords(
  textoNorm: string,
  keywordGroups: string[][]
): boolean {
  return keywordGroups.some((grupo) => grupo.every((k) => textoNorm.includes(k)));
}

export function listarTodosIngredientesBaseConhecidos(
  maceracoes: MaceracaoRecord[]
): Array<{ slug: string; nome: string; keywords: string[][]; custom: boolean }> {
  const mapa = new Map<
    string,
    { slug: string; nome: string; keywords: string[][]; custom: boolean }
  >();
  INGREDIENTES_BASE_PADRAO.forEach((ing) => {
    mapa.set(ing.slug, { ...ing, custom: false });
  });
  maceracoes.forEach((m) => {
    if (m.baseId === 'propria' && Array.isArray(m.ingredientesCustom)) {
      m.ingredientesCustom.forEach((i) => {
        const nome = String(i.nome || '').trim();
        const slug = normalizarSlug(nome);
        if (slug && !mapa.has(slug)) {
          mapa.set(slug, {
            slug,
            nome,
            keywords: [[normalizarTexto(nome)]],
            custom: true,
          });
        }
      });
    }
  });
  return Array.from(mapa.values());
}

export function resolverCustoIngredienteBase(
  slug: string,
  nomeDisplay: string,
  config: CostProductionConfig,
  indice: IndexedInsumoResult
) {
  const cfg = garantirConfigCustos(config);
  const { mapa, lista } = indice;
  const reg = cfg.ingredientesBase[slug] || {
    itemKey: '',
    custoManualMl: 0,
    modo: 'auto' as const,
  };
  const manual = Number(reg.custoManualMl || 0);

  if (reg.modo === 'manual') {
    return {
      custoMl: manual > 0 ? manual : 0,
      origem: (manual > 0 ? 'manual' : 'sem-custo') as
        | 'manual'
        | 'sem-custo'
        | 'vinculado'
        | 'auto'
        | 'manual-fallback',
      itemInfo: null as IndexedInsumoItem | null,
      reg,
    };
  }

  const liquidos = lista.filter((x) => x.tipo === 'volume' || x.tipo === 'peso');
  if (reg.itemKey && mapa.has(reg.itemKey)) {
    const info = mapa.get(reg.itemKey)!;
    if (info.tipo === 'volume' || info.tipo === 'peso') {
      return {
        custoMl: info.custoUnit,
        origem: 'vinculado' as const,
        itemInfo: info,
        reg,
      };
    }
  }

  const padrao = INGREDIENTES_BASE_PADRAO.find((i) => i.slug === slug);
  const kwGroups = padrao
    ? padrao.keywords
    : [[normalizarTexto(nomeDisplay || slug)]];
  const auto =
    liquidos.find(
      (x) =>
        (x.categoria === 'base' || x.categoria === 'outros') &&
        textoCorrespondeKeywords(x.itemKey, kwGroups)
    ) || liquidos.find((x) => textoCorrespondeKeywords(x.itemKey, kwGroups));

  if (auto) {
    return { custoMl: auto.custoUnit, origem: 'auto' as const, itemInfo: auto, reg };
  }

  if (manual > 0) {
    return {
      custoMl: manual,
      origem: 'manual-fallback' as const,
      itemInfo: null,
      reg,
    };
  }
  return { custoMl: 0, origem: 'sem-custo' as const, itemInfo: null, reg };
}

export function extrairFormulaBaseMac(
  baseId: string,
  ingredientesCustom: IngredienteCustom[] | null = null
): Array<{ nome: string; pct: number; slug: string }> {
  if (baseId === 'propria') {
    const arr = Array.isArray(ingredientesCustom) ? ingredientesCustom : [];
    return arr
      .map((i) => {
        const nome = String(i.nome || '').trim();
        const pct = Number(i.pct);
        return nome && !isNaN(pct) && pct > 0
          ? { nome, pct, slug: normalizarSlug(nome) }
          : null;
      })
      .filter((x): x is { nome: string; pct: number; slug: string } => x !== null);
  }
  const baseObj = buscarBaseMacPorId(baseId);
  if (!baseObj || !baseObj.detalhes) return [];
  return baseObj.detalhes
    .split('\n')
    .map((linha) => {
      const m = linha.trim().match(/^([0-9]+(?:[.,][0-9]+)?)\s*%\s+(.+)$/);
      if (!m) return null;
      const pct = parseFloat(m[1].replace(',', '.'));
      const nome = m[2].trim();
      return { pct, nome, slug: normalizarSlug(nome) };
    })
    .filter((x): x is { nome: string; pct: number; slug: string } => x !== null);
}

export function calcularCustoBaseMac(
  baseId: string,
  config: CostProductionConfig,
  indice: IndexedInsumoResult,
  ingredientesCustom: IngredienteCustom[] | null = null
): BaseCostCalculation {
  const baseObj =
    baseId === 'propria'
      ? { id: 'propria', nome: 'Base Própria (personalizada)', nomeFicha: 'Base Própria' }
      : buscarBaseMacPorId(baseId);
  const linhasFormula = extrairFormulaBaseMac(baseId, ingredientesCustom);

  let custoPorMl = 0;
  let faltando = 0;
  const detalhesLinhas = linhasFormula.map((l) => {
    const res = resolverCustoIngredienteBase(l.slug, l.nome, config, indice);
    const contribMl = (l.pct / 100) * res.custoMl;
    if (res.custoMl <= 0) faltando++;
    custoPorMl += contribMl;
    return {
      ...l,
      custoIngMl: res.custoMl,
      contribMl,
      contrib100ml: contribMl * 100,
      origem: res.origem,
    };
  });

  return {
    baseId,
    baseNome: baseObj
      ? baseObj.nomeFicha || baseObj.nome
      : 'Base não selecionada',
    custoPorMl,
    custoPor100ml: custoPorMl * 100,
    custoPorLitro: custoPorMl * 1000,
    detalhesLinhas,
    faltando,
  };
}

export function listarFrascosInsumos(indice: IndexedInsumoResult): IndexedInsumoItem[] {
  return indice.lista.filter(
    (x) =>
      x.tipo === 'unidade' &&
      (x.categoria === 'frasco' || /frasco|vidro/i.test(x.itemKey))
  );
}

export function resolverCustoEmbalagem(
  slotKey: 'frasco30' | 'frasco50' | 'frasco100' | 'caixa' | 'etiqueta' | 'sacola',
  config: CostProductionConfig,
  indice: IndexedInsumoResult,
  customItemKey: string = ''
): ResolvedEmbalagemResult {
  const cfg = garantirConfigCustos(config);
  const { mapa, lista } = indice;
  const slot = EMBALAGENS_PADRAO_SLOTS.find((s) => s.key === slotKey);
  const reg = cfg.embalagens[slotKey] || {
    itemKey: '',
    custoManualUn: 0,
    modo: 'auto' as const,
  };
  const manual = Number(reg.custoManualUn || 0);

  if (customItemKey && mapa.has(customItemKey)) {
    const customInfo = mapa.get(customItemKey)!;
    if (customInfo.tipo === 'unidade') {
      return {
        custoUn: customInfo.custoUnit,
        origem: 'custom-lote',
        itemInfo: customInfo,
        reg,
      };
    }
  }

  if (reg.modo === 'manual') {
    return {
      custoUn: manual > 0 ? manual : 0,
      origem: manual > 0 ? 'manual' : 'sem-custo',
      itemInfo: null,
      reg,
    };
  }

  const unitarios = lista.filter((x) => x.tipo === 'unidade');
  if (reg.itemKey && mapa.has(reg.itemKey)) {
    const info = mapa.get(reg.itemKey)!;
    if (info.tipo === 'unidade') {
      return {
        custoUn: info.custoUnit,
        origem: 'vinculado',
        itemInfo: info,
        reg,
      };
    }
  }

  if (slot) {
    const auto =
      unitarios.find(
        (x) =>
          slot.cats.includes(x.categoria) &&
          textoCorrespondeKeywords(x.itemKey, slot.keywords)
      ) ||
      unitarios.find((x) => textoCorrespondeKeywords(x.itemKey, slot.keywords));
    if (auto) {
      return { custoUn: auto.custoUnit, origem: 'auto', itemInfo: auto, reg };
    }
  }

  if (manual > 0) {
    return {
      custoUn: manual,
      origem: 'manual-fallback',
      itemInfo: null,
      reg,
    };
  }
  return { custoUn: 0, origem: 'sem-custo', itemInfo: null, reg };
}

export function listarEmbalagensExtrasInsumos(
  compras: InsumoCompra[],
  config: CostProductionConfig,
  excludeKeys: Set<string> = new Set()
): EmbalagemExtraInfo[] {
  const cfg = garantirConfigCustos(config);
  const mapa = new Map<string, EmbalagemExtraInfo>();
  const ordenadas = ordenarComprasMaisRecentes(compras);

  ordenadas.forEach((compra) => {
    const { itens, subtotalItens, total } = calcularTotaisCompra(compra);
    const fator =
      cfg.ratearFreteDesconto && subtotalItens > 0 ? total / subtotalItens : 1;
    const dataStr = formatPtBrDateUTC(compra.dataCompra);

    for (let itIdx = itens.length - 1; itIdx >= 0; itIdx--) {
      const it = itens[itIdx];
      if (it.categoria !== 'embalagem') continue;
      const key = normalizarTexto(it.nome);
      if (!key || excludeKeys.has(key)) continue;

      const custoEfetivo = Number(it.valor || 0) * fator;
      const parsed = parseQuantidadeInsumo(it.quantidade, 'embalagem');
      const temMedida = Boolean(
        parsed && parsed.tipo === 'unidade' && parsed.qtdBase > 0
      );
      const custoUnit =
        temMedida && parsed && custoEfetivo > 0
          ? custoEfetivo / parsed.qtdBase
          : 0;

      if (!mapa.has(key)) {
        mapa.set(key, {
          itemKey: key,
          nome: it.nome,
          categoria: it.categoria,
          quantidade: it.quantidade || '',
          custoEfetivo,
          temMedida,
          custoUnit,
          fornecedor: compra.fornecedor || '',
          dataStr,
        });
      }
    }
  });

  return Array.from(mapa.values());
}

export function resolverCustoEmbalagemExtra(
  itemInfo: EmbalagemExtraInfo,
  config: CostProductionConfig
): ResolvedEmbalagemExtraResult {
  const cfg = garantirConfigCustos(config);
  const key = itemInfo.itemKey;
  const reg = cfg.embalagensExtras[key] || {
    ativo: false,
    custoManualUn: 0,
    modo: 'auto' as const,
  };
  const manual = Number(reg.custoManualUn || 0);

  let custoUn = 0;
  let origem: ResolvedEmbalagemExtraResult['origem'] = 'sem-custo';
  if (reg.modo === 'manual') {
    custoUn = manual > 0 ? manual : 0;
    origem = custoUn > 0 ? 'manual' : 'sem-custo';
  } else if (itemInfo.temMedida && itemInfo.custoUnit > 0) {
    custoUn = itemInfo.custoUnit;
    origem = 'auto';
  } else if (manual > 0) {
    custoUn = manual;
    origem = 'manual-fallback';
  }

  return {
    itemKey: key,
    nome: itemInfo.nome,
    ativo: Boolean(reg.ativo),
    custoUn,
    origem,
    itemInfo,
    reg,
  };
}

export function resolverCustoEssenciaMac(
  params: {
    essenciaInsumoKey?: string;
    essenciaModoCusto?: 'auto' | 'manual';
    essenciaCustoMl?: number;
  },
  compras: InsumoCompra[],
  config: CostProductionConfig,
  indice: IndexedInsumoResult
): number {
  const key = normalizarTexto(params?.essenciaInsumoKey || '');
  if (params?.essenciaModoCusto !== 'manual' && key) {
    const essItem = listarEssenciasInsumos(compras, config).find(
      (x) => x.itemKey === key
    );
    if (essItem && essItem.temMedida && essItem.custoUnit > 0) {
      return essItem.custoUnit;
    }
    if (indice.mapa.has(key)) {
      const info = indice.mapa.get(key)!;
      if (info.tipo === 'volume' || info.tipo === 'peso') return info.custoUnit;
    }
  }
  return Number(params?.essenciaCustoMl || 0);
}

export function calcularCustoPerfumeCatalogo(
  params: {
    baseId?: string;
    ingredientesCustom?: IngredienteCustom[] | null;
    concentracao?: string | number;
    concentracaoPct?: string | number;
    essenciaInsumoKey?: string;
    essenciaModoCusto?: 'auto' | 'manual';
    essenciaCustoMl?: number;
    essenciaMlManual?: number | null;
    volumeLote?: string;
    modoCalculoLote?: 'essencia' | 'lote';
    essenciaLoteMl?: number;
    frascosLote?: Partial<Record<'30' | '50' | '100', number>>;
    absorverSobraCusto?: boolean;
    tamanhosCatalogo?: number[];
    frascosCustom?: Partial<Record<'30' | '50' | '100', string>>;
  },
  compras: InsumoCompra[],
  rawConfig?: CostProductionConfig | null,
  precomputedIdx?: IndexedInsumoResult
): PerfumeCatalogCostResult {
  const config = garantirConfigCustos(rawConfig);
  const idx = precomputedIdx || construirIndiceItensInsumo(compras, config);

  const concRaw = String(params?.concentracao ?? params?.concentracaoPct ?? 0).replace(',', '.');
  const concPct = Math.max(0, Math.min(100, parseFloat(concRaw) || 0));

  const essenciaMl =
    params?.essenciaMlManual != null
      ? Number(params.essenciaMlManual || 0)
      : resolverCustoEssenciaMac(params, compras, config, idx);

  const baseInfo: BaseCostCalculation = params?.baseId
    ? calcularCustoBaseMac(params.baseId, config, idx, params.ingredientesCustom ?? null)
    : {
        baseId: '',
        baseNome: 'Base não selecionada',
        custoPorMl: 0,
        custoPor100ml: 0,
        custoPorLitro: 0,
        detalhesLinhas: [],
        faltando: 0,
      };

  const frascosCustom = params?.frascosCustom || {};
  const emb = {
    frasco30: resolverCustoEmbalagem('frasco30', config, idx, frascosCustom['30'] || ''),
    frasco50: resolverCustoEmbalagem('frasco50', config, idx, frascosCustom['50'] || ''),
    frasco100: resolverCustoEmbalagem('frasco100', config, idx, frascosCustom['100'] || ''),
    caixa: resolverCustoEmbalagem('caixa', config, idx),
    etiqueta: resolverCustoEmbalagem('etiqueta', config, idx),
    sacola: resolverCustoEmbalagem('sacola', config, idx),
  };

  const usedEmbKeys = new Set(
    Object.values(emb)
      .map((r) => r?.itemInfo?.itemKey)
      .filter((k): k is string => Boolean(k))
  );
  const extrasAtivos = listarEmbalagensExtrasInsumos(compras, config, usedEmbKeys)
    .map((it) => resolverCustoEmbalagemExtra(it, config))
    .filter((ex) => ex.ativo);
  const custoExtras = extrasAtivos.reduce(
    (s, ex) => s + Number(ex.custoUn || 0),
    0
  );

  let volLote = 0;
  let volEssLote = 0;
  let volBaseLote = 0;
  const parsedLote = parseQuantidadeInsumo(params?.volumeLote || '', 'essencia');
  const qtdAcima =
    parsedLote &&
    (parsedLote.tipo === 'volume' || parsedLote.tipo === 'peso') &&
    parsedLote.qtdBase > 0
      ? parsedLote.qtdBase
      : 0;
  const essLoteInput = Number(params?.essenciaLoteMl || 0);

  if (params?.modoCalculoLote === 'essencia' && concPct > 0) {
    const legacyTotalNoVolume =
      essLoteInput > 0 &&
      qtdAcima > 0 &&
      Math.abs(qtdAcima - essLoteInput / (concPct / 100)) < 0.5 &&
      Math.abs(qtdAcima - essLoteInput) > 0.5;
    volEssLote = legacyTotalNoVolume
      ? essLoteInput
      : qtdAcima > 0
        ? qtdAcima
        : essLoteInput;
    if (volEssLote > 0) {
      volLote = volEssLote / (concPct / 100);
      volBaseLote = Math.max(0, volLote - volEssLote);
    }
  } else if (qtdAcima > 0) {
    volLote = qtdAcima;
    if (concPct > 0) {
      volEssLote = volLote * (concPct / 100);
      volBaseLote = Math.max(0, volLote - volEssLote);
    }
  } else if (essLoteInput > 0 && concPct > 0) {
    volEssLote = essLoteInput;
    volLote = essLoteInput / (concPct / 100);
    volBaseLote = Math.max(0, volLote - volEssLote);
  }

  let custoLote: PerfumeCatalogCostResult['custoLote'] = null;
  if (volLote > 0 && concPct > 0) {
    const custoEssLote = volEssLote * essenciaMl;
    const custoBaseLote = volBaseLote * baseInfo.custoPorMl;
    custoLote = {
      volumeMl: volLote,
      volEssLote,
      volBaseLote,
      custoEssLote,
      custoBaseLote,
      totalLiquido: custoEssLote + custoBaseLote,
    };
  }

  const frascosLote = params?.frascosLote || {};
  const q30 = Math.max(0, parseInt(String(frascosLote['30'] || 0), 10) || 0);
  const q50 = Math.max(0, parseInt(String(frascosLote['50'] || 0), 10) || 0);
  const q100 = Math.max(0, parseInt(String(frascosLote['100'] || 0), 10) || 0);
  const volumeEnvasado = q30 * 30 + q50 * 50 + q100 * 100;
  const sobraMl = volLote > 0 ? volLote - volumeEnvasado : 0;
  const custoLiqPorMlNormal =
    (concPct / 100) * essenciaMl + (1 - concPct / 100) * baseInfo.custoPorMl;
  const custoSobra = sobraMl > 0 ? sobraMl * custoLiqPorMlNormal : 0;
  const sobraRateadaAtiva = Boolean(
    params?.absorverSobraCusto && custoLote && volumeEnvasado > 0 && sobraMl > 0.01
  );
  const extraPorMlSobra = sobraRateadaAtiva ? custoSobra / volumeEnvasado : 0;

  const tamanhos = {} as Record<TamanhoML, TamanhoCostBreakdown>;
  ([30, 50, 100] as TamanhoML[]).forEach((tam) => {
    const volEss = tam * (concPct / 100);
    const volBase = tam * (1 - concPct / 100);
    const custoEss = volEss * essenciaMl;
    const custoBase = volBase * baseInfo.custoPorMl;
    const qtdTam = Math.max(
      0,
      parseInt(String(frascosLote[String(tam) as '30' | '50' | '100'] || 0), 10) || 0
    );
    const custoRateioSobra =
      sobraRateadaAtiva && qtdTam > 0 ? tam * extraPorMlSobra : 0;
    const custoLiquido = custoEss + custoBase + custoRateioSobra;
    const custoFrasco = emb[`frasco${tam}`].custoUn;
    const custoCaixa = emb.caixa.custoUn;
    const custoEtiqueta = emb.etiqueta.custoUn;
    const custoSacola = emb.sacola.custoUn;
    const custoEmbalagem =
      custoFrasco + custoCaixa + custoEtiqueta + custoSacola + custoExtras;
    const total = custoLiquido + custoEmbalagem;
    tamanhos[tam] = {
      tam,
      volEss,
      volBase,
      custoEss,
      custoBase,
      custoRateioSobra,
      custoLiquido,
      custoFrasco,
      custoCaixa,
      custoEtiqueta,
      custoSacola,
      custoExtras,
      extras: extrasAtivos.map((ex) => ({
        itemKey: ex.itemKey,
        nome: ex.nome,
        custoUn: ex.custoUn,
      })),
      custoEmbalagem,
      total,
    };
  });

  const tamsCheck =
    Array.isArray(params?.tamanhosCatalogo) && params.tamanhosCatalogo.length > 0
      ? params.tamanhosCatalogo
          .map(Number)
          .filter((t): t is TamanhoML => t === 30 || t === 50 || t === 100)
      : ([30, 50, 100] as TamanhoML[]);

  const faltas: string[] = [];
  if (!params?.baseId) faltas.push('selecione uma base');
  else if (baseInfo.faltando > 0)
    faltas.push(`${baseInfo.faltando} ingrediente(s) da base sem preço`);
  if (concPct <= 0) faltas.push('informe a % de essência');
  if (essenciaMl <= 0) faltas.push('custo da essência (R$/ml)');
  if (tamsCheck.some((t) => emb[`frasco${t}`].custoUn <= 0)) {
    faltas.push('frasco selecionado sem preço');
  }
  if (emb.caixa.custoUn <= 0) faltas.push('caixa sem preço');
  if (emb.etiqueta.custoUn <= 0) faltas.push('etiqueta sem preço');
  if (emb.sacola.custoUn <= 0) faltas.push('sacola sem preço');

  return {
    concPct,
    essenciaMl,
    baseInfo,
    emb,
    tamanhos,
    custoLote,
    volumeEnvasado,
    sobraMl,
    custoSobra,
    sobraRateadaAtiva,
    faltas,
  };
}

export function calcularSimulacaoComFrascosCustom(
  simulacao: PerfumeCatalogCostResult,
  params: {
    tamanhosAtivos: TamanhoML[];
    frascosLote: Partial<Record<'30' | '50' | '100', number>>;
    customFrascos: CustomFrascoCostInput[];
    absorverSobraCusto: boolean;
  }
): {
  volumeEnvasado: number;
  sobraMl: number;
  custoSobra: number;
  sobraRateadaAtiva: boolean;
  cards: TamanhoCustomCostBreakdown[];
} {
  const q30 = Math.max(0, parseInt(String(params.frascosLote['30'] || 0), 10) || 0);
  const q50 = Math.max(0, parseInt(String(params.frascosLote['50'] || 0), 10) || 0);
  const q100 = Math.max(0, parseInt(String(params.frascosLote['100'] || 0), 10) || 0);
  const customClean = (params.customFrascos || []).filter((c) => c.tam > 0);

  const volumeEnvasado =
    q30 * 30 +
    q50 * 50 +
    q100 * 100 +
    customClean.reduce((sum, c) => sum + c.tam * Math.max(0, Math.floor(c.qtd || 0)), 0);

  const volLote = simulacao.custoLote?.volumeMl || 0;
  const sobraMl = volLote > 0 ? volLote - volumeEnvasado : 0;
  const concFrac = simulacao.concPct / 100;
  const custoLiqPorMl =
    concFrac * simulacao.essenciaMl + (1 - concFrac) * simulacao.baseInfo.custoPorMl;
  const custoSobra = sobraMl > 0 ? sobraMl * custoLiqPorMl : 0;
  const sobraRateadaAtiva = Boolean(
    params.absorverSobraCusto &&
      simulacao.custoLote &&
      volumeEnvasado > 0 &&
      sobraMl > 0.01
  );
  const extraPorMlSobra = sobraRateadaAtiva ? custoSobra / volumeEnvasado : 0;

  const refExtras = simulacao.tamanhos[30]?.extras || [];
  const custoExtras = simulacao.tamanhos[30]?.custoExtras || 0;
  const custoCaixa = simulacao.emb.caixa.custoUn;
  const custoEtiqueta = simulacao.emb.etiqueta.custoUn;
  const custoSacola = simulacao.emb.sacola.custoUn;

  const buildCard = (
    tam: number,
    isCustom: boolean,
    qtd: number,
    custoFrasco: number
  ): TamanhoCustomCostBreakdown => {
    const volEss = tam * concFrac;
    const volBase = tam * (1 - concFrac);
    const custoEss = volEss * simulacao.essenciaMl;
    const custoBase = volBase * simulacao.baseInfo.custoPorMl;
    const custoRateioSobra =
      sobraRateadaAtiva && qtd > 0 ? tam * extraPorMlSobra : 0;
    const custoLiquido = custoEss + custoBase + custoRateioSobra;
    const custoEmbalagem =
      custoFrasco + custoCaixa + custoEtiqueta + custoSacola + custoExtras;
    return {
      tam,
      isCustom,
      qtd,
      volEss,
      volBase,
      custoEss,
      custoBase,
      custoRateioSobra,
      custoLiquido,
      custoFrasco,
      custoCaixa,
      custoEtiqueta,
      custoSacola,
      custoExtras,
      extras: refExtras,
      custoEmbalagem,
      total: custoLiquido + custoEmbalagem,
    };
  };

  const cards: TamanhoCustomCostBreakdown[] = [];
  params.tamanhosAtivos.forEach((tam) => {
    const qtd =
      tam === 30 ? q30 : tam === 50 ? q50 : q100;
    const custoFrasco = simulacao.emb[`frasco${tam}`].custoUn;
    cards.push(buildCard(tam, false, qtd, custoFrasco));
  });

  customClean.forEach((c) => {
    const qtd = Math.max(0, Math.floor(c.qtd || 0));
    cards.push(buildCard(c.tam, true, qtd, Math.max(0, Number(c.custoFrascoUnit || 0))));
  });

  cards.sort((a, b) => a.tam - b.tam);

  return {
    volumeEnvasado,
    sobraMl,
    custoSobra,
    sobraRateadaAtiva,
    cards,
  };
}

export function calcularDataFinalMac(
  dataInicio: string | Date,
  diasTotais: number
): { date: Date | null; formatted: string } {
  const inicio = parseDateUTC(dataInicio);
  const dias = Number(diasTotais || 0);
  if (!inicio || dias <= 0) return { date: null, formatted: '—' };
  const utcFinal =
    Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), inicio.getUTCDate()) +
    dias * 86400000;
  const df = new Date(utcFinal);
  return { date: df, formatted: formatPtBrDateUTC(df) };
}

export function calcularDiasMac(
  dataInicio: string | Date,
  diasTotais: number,
  nowDate: Date = new Date()
): MaceracaoDaysCalc {
  const inicio = parseDateUTC(dataInicio);
  const tot = Number(diasTotais || 0);
  if (!inicio) {
    return {
      decorridos: 0,
      restantes: tot,
      excedidos: 0,
      pronto: false,
      noDiaMeta: false,
      passouMeta: false,
      pct: 0,
    };
  }
  const utcInicio = Date.UTC(
    inicio.getUTCFullYear(),
    inicio.getUTCMonth(),
    inicio.getUTCDate()
  );
  const utcAgora = Date.UTC(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  );
  const decorridos = Math.max(0, Math.round((utcAgora - utcInicio) / 86400000));
  const restantes = Math.max(0, tot - decorridos);
  const excedidos = Math.max(0, decorridos - tot);
  const pronto = tot > 0 && decorridos >= tot;
  const noDiaMeta = tot > 0 && decorridos === tot;
  const passouMeta = tot > 0 && decorridos > tot;
  const pct = tot > 0 ? Math.min(100, Math.round((decorridos / tot) * 100)) : 0;
  return {
    decorridos,
    restantes,
    excedidos,
    pronto,
    noDiaMeta,
    passouMeta,
    pct,
  };
}

export function fraseSituacaoMac(m: MaceracaoRecord, calc: MaceracaoDaysCalc): string {
  const tot = m.diasTotais || 0;
  if (m.arquivadoHistorico) {
    const diasFinal = m.diasMaceradosFinal ?? (calc.decorridos || tot);
    if (diasFinal > tot && tot > 0) {
      return `Concluído após ${diasFinal} dias contínuos (meta inicial: ${tot}d).`;
    }
    return `Maceração concluída em ${diasFinal} dias e arquivada no histórico.`;
  }
  if (!calc.pronto) {
    return calc.restantes === 1
      ? `Falta 1 dia para atingir a meta de ${tot} dias.`
      : `Faltam ${calc.restantes} dias para atingir a meta de ${tot} dias.`;
  }
  if (calc.noDiaMeta) {
    return `Meta de ${tot} dias atingida hoje! Você já pode concluir este lote.`;
  }
  const extraTxt = calc.excedidos === 1 ? '1 dia' : `${calc.excedidos} dias`;
  return `Em maturação estendida (${calc.decorridos} dias contínuos · +${extraTxt} após a meta de ${tot}d).`;
}

export function extrairNumeroSeqLoteMac(codigo: string): number {
  const m = String(codigo || '')
    .trim()
    .match(/^(?:LOTE|LT)-?0*(\d+)$/i);
  return m ? parseInt(m[1], 10) : 0;
}

export function gerarProximoNumeroLoteMac(maceracoes: MaceracaoRecord[]): string {
  let maior = 0;
  const existentes = new Set<string>();
  maceracoes.forEach((item) => {
    const cod = String(item.numeroLote || '')
      .trim()
      .toUpperCase();
    if (cod) existentes.add(cod);
    const n = extrairNumeroSeqLoteMac(cod);
    if (n > maior) maior = n;
  });
  let proximo = maior + 1;
  let codigo = `LOTE-${String(proximo).padStart(3, '0')}`;
  while (existentes.has(codigo)) {
    proximo++;
    codigo = `LOTE-${String(proximo).padStart(3, '0')}`;
  }
  return codigo;
}

export function limparNomeEssenciaSelect(nome: string): string {
  const limpo = String(nome || '')
    .replace(
      /\s+\d+(?:[.,]\d+)?\s*(?:ml|mls|mililitros?|g|gr|grs|grms|gramas?|l|lt|lts|litros?|kg|kgs)\b\s*$/i,
      ''
    )
    .trim();
  return capitalizeWords(limpo || String(nome || '').trim());
}

export function gerarCsvInsumos(compras: InsumoCompra[]): string {
  const linhas: string[][] = [
    [
      'Data da Compra',
      'Fornecedor',
      'Item',
      'Categoria',
      'Quantidade',
      'Valor Item (R$)',
      'Frete da Compra (R$)',
      'Desconto (R$)',
      'Total da Compra (R$)',
      'Pagamento',
      'Cartão',
      'Modalidade',
      'Parcelas',
      'Link',
      'WhatsApp',
      'Observações',
    ],
  ];
  compras.forEach((compra) => {
    const dataStr = formatPtBrDateUTC(compra.dataCompra);
    const { itens, frete, desconto, total } = calcularTotaisCompra(compra);
    const pgtoNome =
      compra.formaPagamento === 'pix'
        ? 'PIX'
        : compra.formaPagamento === 'cartao'
          ? 'Cartão'
          : '';
    const modNome =
      compra.formaPagamento === 'cartao'
        ? compra.cartaoModalidade === 'parcelado'
          ? 'Parcelado'
          : 'À vista'
        : '';
    const parcNome =
      compra.formaPagamento === 'cartao' && compra.cartaoModalidade === 'parcelado'
        ? `${compra.parcelas || 2}x`
        : '';
    itens.forEach((it, idx) => {
      linhas.push([
        dataStr === '—' ? '' : dataStr,
        compra.fornecedor || '',
        it.nome || '',
        infoCategoriaInsumo(it.categoria).curto,
        it.quantidade || '',
        Number(it.valor || 0)
          .toFixed(2)
          .replace('.', ','),
        idx === 0
          ? Number(frete || 0)
              .toFixed(2)
              .replace('.', ',')
          : '0,00',
        idx === 0
          ? Number(desconto || 0)
              .toFixed(2)
              .replace('.', ',')
          : '0,00',
        idx === 0
          ? Number(total || 0)
              .toFixed(2)
              .replace('.', ',')
          : '',
        idx === 0 ? pgtoNome : '',
        idx === 0 ? compra.cartaoBanco || '' : '',
        idx === 0 ? modNome : '',
        idx === 0 ? parcNome : '',
        idx === 0 ? compra.link || '' : '',
        idx === 0 ? compra.whatsapp || '' : '',
        idx === 0 ? compra.obs || '' : '',
      ]);
    });
  });

  return (
    '\uFEFF' +
    linhas
      .map((row) =>
        row
          .map((cell) => {
            const s = String(cell ?? '');
            return s.includes(',') || s.includes('"') || s.includes('\n')
              ? '"' + s.replace(/"/g, '""') + '"'
              : s;
          })
          .join(',')
      )
      .join('\r\n')
  );
}

export function gerarTextoFichaMac(
  m: MaceracaoRecord,
  custoRes: PerfumeCatalogCostResult | null
): string {
  const calc = calcularDiasMac(m.dataInicio, m.diasTotais);
  const dataIni = formatPtBrDateUTC(m.dataInicio);
  const dataFim = calcularDataFinalMac(m.dataInicio, m.diasTotais).formatted;

  const tituloFicha = m.nome || m.essenciaNome || m.insp || m.numeroLote || 'Sem nome';
  const lines: string[] = [
    `FICHA TÉCNICA — ${tituloFicha}${m.numeroLote ? ` (${m.numeroLote})` : ''}`,
    `Inspirado em: ${m.insp}`,
    `Gênero: ${m.genero} | Manipulação: ${m.manipulado}`,
    `Essência: ${m.essenciaNome || tituloFicha}${m.casaEssencia ? ` (${m.casaEssencia})` : ''}`,
    `Concentração: ${m.concentracao}% | Qtd. Essência: ${m.volumeLote}`,
    `Base: ${m.baseNome || m.baseId}`,
  ];

  if (m.baseId === 'propria' && m.ingredientesCustom?.length) {
    m.ingredientesCustom.forEach((i) => lines.push(`  • ${i.pct}% ${i.nome}`));
  } else if (m.baseDetalhes) {
    m.baseDetalhes
      .split('\n')
      .forEach((l) => lines.push(`  • ${l.trim()}`));
  }

  lines.push(`Maceração: Início ${dataIni} · Previsão ${dataFim} (${calc.decorridos}d / meta ${m.diasTotais}d)`);

  if (custoRes?.custoLote) {
    lines.push(
      `Rendimento do Lote: ${formatVolumeMl(custoRes.custoLote.volumeMl)}ml (${formatVolumeMl(
        custoRes.custoLote.volEssLote
      )}ml essência + ${formatVolumeMl(custoRes.custoLote.volBaseLote)}ml base) — Líquido: ${formatCurrency(
        custoRes.custoLote.totalLiquido
      )}`
    );
  }

  const tams = m.tamanhosCatalogo;
  if (tams.length > 0 && custoRes && (custoRes.essenciaMl > 0 || custoRes.baseInfo.custoPorMl > 0)) {
    const custos = tams
      .map((t) => `${t}ml: ${formatCurrency(custoRes.tamanhos[t].total)}`)
      .join(' | ');
    lines.push(`Custo Estimado por Frasco: ${custos}`);
  }

  if (m.notasOlfativas.length > 0) {
    lines.push(`Notas Olfativas: ${m.notasOlfativas.join(', ')}`);
  }
  if (m.notaMedia > 0) {
    lines.push(
      `Avaliação: Similaridade ${m.notaSimilaridade}/10 | Projeção ${m.notaProjecao}/10 | Fixação ${m.notaFixacao}/10 | Média ${m.notaMedia.toFixed(
        1
      )}/10`
    );
  }
  if (m.feedback) {
    lines.push(`Observações: ${m.feedback}`);
  }

  return lines.join('\n');
}

export function extrairFontesCompartilhaveis(
  record: Partial<MaceracaoRecord>,
  compras: InsumoCompra[],
  costConfig?: CostProductionConfig | null
): SharedInsumoSource[] {
  if (!Array.isArray(compras) || compras.length === 0) return [];

  const ordenadas = ordenarComprasMaisRecentes(compras);
  const cfg = garantirConfigCustos(costConfig);

  const essKeyNorm = normalizarTexto(record.essenciaInsumoKey || '');
  const essNomeNorm = normalizarTexto(record.essenciaNome || '');
  const inspNorm = normalizarTexto(record.insp || '');

  const baseDetalhesText =
    record.baseId === 'propria' && Array.isArray(record.ingredientesCustom)
      ? record.ingredientesCustom.map((i) => i.nome || '').join('\n')
      : record.baseDetalhes ||
        buscarBaseMacPorId(record.baseId || '')?.detalhes ||
        '';

  const baseIngredientesRaw = baseDetalhesText
    .split('\n')
    .map((line) => line.replace(/^\s*[\d.,]+\s*%\s*/i, '').trim())
    .filter(Boolean);

  const baseIngredientesNorm = baseIngredientesRaw.map((nome) =>
    normalizarTexto(nome)
  );

  // Build list of linked itemKeys configured for the ingredients in this base
  const linkedBaseItemKeys = new Set<string>();
  INGREDIENTES_BASE_PADRAO.forEach((ing) => {
    const usedInBase = baseIngredientesNorm.some(
      (b) =>
        b === normalizarTexto(ing.nome) ||
        textoCorrespondeKeywords(b, ing.keywords)
    );
    if (usedInBase) {
      const k = normalizarTexto(cfg.ingredientesBase?.[ing.slug]?.itemKey || '');
      if (k) linkedBaseItemKeys.add(k);
    }
  });
  if (record.baseId === 'propria' && Array.isArray(record.ingredientesCustom)) {
    record.ingredientesCustom.forEach((i) => {
      const slug = normalizarSlug(i.nome);
      const k = normalizarTexto(cfg.ingredientesBase?.[slug]?.itemKey || '');
      if (k) linkedBaseItemKeys.add(k);
    });
  }

  const results: SharedInsumoSource[] = [];
  const seenKey = new Set<string>();

  const pushSource = (
    item: string,
    categoria: 'Essência' | 'Insumo',
    compra: InsumoCompra
  ) => {
    const fornecedor = String(compra.fornecedor || '').trim().slice(0, 120);
    const link = safeExternalUrl(compra.link || '').slice(0, 320);
    const whatsapp = String(compra.whatsapp || '')
      .replace(/\D/g, '')
      .slice(0, 20);
    if (!fornecedor && !link && !whatsapp) return;

    const cleanItem = String(item || '').trim().slice(0, 120);
    if (!cleanItem) return;

    const dedup = `${categoria}|${normalizarTexto(cleanItem)}|${normalizarTexto(fornecedor)}|${link}|${whatsapp}`;
    if (seenKey.has(dedup)) return;
    seenKey.add(dedup);

    results.push({
      item: cleanItem,
      categoria,
      fornecedor,
      link,
      whatsapp,
    });
  };

  // 1) Match essence purchases from Insumos
  for (const compra of ordenadas) {
    if (results.length >= 20) break;
    const itens = normalizarItensCompra(compra);
    for (const it of itens) {
      if (results.length >= 20) break;
      const itNorm = normalizarTexto(it.nome);
      if (!itNorm) continue;
      const isEssenceItem =
        it.categoria === 'essencia' || itNorm.includes('essencia');
      if (!isEssenceItem) continue;

      const matchesKey =
        Boolean(essKeyNorm) &&
        (itNorm === essKeyNorm || essKeyNorm.startsWith(`${itNorm}__`));
      const matchesNome =
        Boolean(essNomeNorm && essNomeNorm.length >= 3) &&
        (itNorm.includes(essNomeNorm) || essNomeNorm.includes(itNorm));
      const matchesInsp =
        Boolean(inspNorm && inspNorm.length >= 3) &&
        (itNorm.includes(inspNorm) || inspNorm.includes(itNorm));

      if (matchesKey || matchesNome || matchesInsp) {
        pushSource(it.nome, 'Essência', compra);
      }
    }
  }

  // 2) Match base & formula ingredients from Insumos (never bottles/frascos/packaging)
  const seenBaseIng = new Set<string>();
  for (const compra of ordenadas) {
    if (results.length >= 20) break;
    const itens = normalizarItensCompra(compra);
    for (const it of itens) {
      if (results.length >= 20) break;
      if (it.categoria !== 'base' && it.categoria !== 'outros') continue;

      const itNorm = normalizarTexto(it.nome);
      if (!itNorm) continue;

      const matchesLinked = linkedBaseItemKeys.has(itNorm);
      const matchesByText = baseIngredientesNorm.some(
        (b) =>
          b.length >= 3 && (itNorm.includes(b) || b.includes(itNorm))
      );
      const matchesByKeyword = INGREDIENTES_BASE_PADRAO.some((ing) => {
        const baseUsesIng = baseIngredientesNorm.some((b) =>
          textoCorrespondeKeywords(b, ing.keywords)
        );
        return baseUsesIng && textoCorrespondeKeywords(itNorm, ing.keywords);
      });

      if (matchesLinked || matchesByText || matchesByKeyword) {
        if (!seenBaseIng.has(itNorm)) {
          seenBaseIng.add(itNorm);
          pushSource(it.nome, 'Insumo', compra);
        }
      }
    }
  }

  // 3) Fallback: if no specific base ingredient matched, include latest 'base' category purchases
  const hasInsumoEntry = results.some((r) => r.categoria === 'Insumo');
  if (!hasInsumoEntry) {
    for (const compra of ordenadas) {
      if (results.length >= 20) break;
      const itens = normalizarItensCompra(compra);
      for (const it of itens) {
        if (results.length >= 20) break;
        if (it.categoria !== 'base') continue;
        const itNorm = normalizarTexto(it.nome);
        if (!itNorm || seenBaseIng.has(itNorm)) continue;
        seenBaseIng.add(itNorm);
        pushSource(it.nome, 'Insumo', compra);
      }
    }
  }

  return results.slice(0, 20);
}
