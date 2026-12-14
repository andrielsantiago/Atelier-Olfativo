export type InsumoCategoriaId =
  | 'essencia'
  | 'base'
  | 'frasco'
  | 'embalagem'
  | 'equipamento'
  | 'outros'
  | 'frete';

export interface InsumoCompraItem {
  nome: string;
  categoria: InsumoCategoriaId;
  quantidade: string;
  valor: number;
}

export type FormaPagamento = 'pix' | 'cartao';
export type CartaoModalidade = '' | 'avista' | 'parcelado';

export interface InsumoCompra {
  id: string;
  fornecedor: string;
  dataCompra: string; // YYYY-MM-DD or ISO
  link: string;
  whatsapp?: string;
  itens: InsumoCompraItem[];
  frete: number;
  desconto: number;
  subtotalItens: number;
  valor: number;
  formaPagamento: FormaPagamento;
  cartaoBanco: string;
  cartaoModalidade: CartaoModalidade;
  parcelas: number;
  nome: string;
  categoria: InsumoCategoriaId;
  quantidade: string;
  obs: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngredienteBaseConfig {
  itemKey: string;
  custoManualMl: number;
  modo: 'auto' | 'manual';
}

export interface EmbalagemConfig {
  itemKey: string;
  custoManualUn: number;
  modo: 'auto' | 'manual';
}

export interface EmbalagemExtraConfig {
  ativo: boolean;
  custoManualUn: number;
  modo: 'auto' | 'manual';
}

export interface CostProductionConfig {
  ratearFreteDesconto: boolean;
  ingredientesBase: Record<string, IngredienteBaseConfig>;
  embalagens: Record<string, EmbalagemConfig>;
  embalagensExtras: Record<string, EmbalagemExtraConfig>;
  estoqueMinimos?: Record<string, number>;
  estoqueAjustes?: Record<string, number>;
  updatedAt?: string;
}

export type TamanhoML = 30 | 50 | 100;

export interface BaseMacDefinition {
  id: string;
  nome: string;
  nomeFicha?: string;
  detalhes: string;
}

export interface IngredienteCustom {
  nome: string;
  pct: number;
}

export interface DiarioMacEntry {
  titulo: string;
  texto: string;
  data: string; // ISO
  marcoDias?: number;
  estagio?: string;
  aspecto?: string;
}

export type GeneroPerfume = 'feminino' | 'masculino' | 'compartilhado';
export type ManipuladoPor = 'volume' | 'peso';
export type TipoFornecedor = '' | 'site' | 'vendedor';
export type ResultadoMac = '' | 'aprovado' | 'reprovado';

export interface MaceracaoRecord {
  id: string;
  numeroLote: string;
  nome: string;
  insp: string;
  genero: GeneroPerfume;
  essenciaInsumoKey: string;
  essenciaNome: string;
  essenciaCustoMl: number;
  essenciaModoCusto: 'auto' | 'manual';
  casaEssencia: string;
  concentracao: string;
  volumeLote: string;
  essenciaLoteMl: number;
  modoCalculoLote: 'essencia' | 'lote';
  manipulado: ManipuladoPor;
  tipoOnde: TipoFornecedor;
  linkSite: string;
  nomeVendedor: string;
  whatsappVendedor: string;
  baseId: string;
  baseNome: string;
  baseDetalhes: string;
  ingredientesCustom: IngredienteCustom[] | null;
  tamanhosCatalogo: TamanhoML[];
  frascosCustom: Record<'30' | '50' | '100', string>;
  frascosLote: Record<'30' | '50' | '100', number>;
  absorverSobraCusto: boolean;
  dataInicio: string; // YYYY-MM-DD or ISO
  diasTotais: number;
  notasOlfativas: string[];
  resultado: ResultadoMac;
  notaSimilaridade: number;
  notaProjecao: number;
  notaFixacao: number;
  notaMedia: number;
  feedback: string;
  diario: DiarioMacEntry[];
  arquivadoHistorico: boolean;
  arquivadoEm: string | null;
  diasMaceradosFinal: number | null;
  compartilhada?: boolean;
  shareToken?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SharedInsumoSource {
  item: string;
  categoria: string;
  fornecedor: string;
  link: string;
  whatsapp: string;
}

export interface SharedFichaRecord {
  shareToken: string;
  macId: string;
  autorNome: string;
  numeroLote: string;
  insp: string;
  genero: GeneroPerfume;
  essenciaNome: string;
  casaEssencia: string;
  concentracao: string;
  volumeLote: string;
  essenciaLoteMl: number;
  modoCalculoLote: 'essencia' | 'lote';
  manipulado: ManipuladoPor;
  tipoOnde: TipoFornecedor;
  linkSite: string;
  nomeVendedor: string;
  whatsappVendedor: string;
  fornecedoresInsumos: SharedInsumoSource[];
  baseId: string;
  baseNome: string;
  baseDetalhes: string;
  dataInicio: string;
  diasTotais: number;
  notasOlfativas: string[];
  resultado: ResultadoMac;
  notaSimilaridade: number;
  notaProjecao: number;
  notaFixacao: number;
  notaMedia: number;
  feedback: string;
  diario: DiarioMacEntry[];
  arquivadoHistorico: boolean;
  diasMaceradosFinal: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedQuantidade {
  qtdBase: number;
  tipo: 'volume' | 'peso' | 'unidade';
  unidade: 'ml' | 'g' | 'un';
  aproxPeso: boolean;
}

export interface IndexedInsumoItem {
  itemKey: string;
  nome: string;
  categoria: InsumoCategoriaId;
  quantidade: string;
  valorItem: number;
  custoEfetivo: number;
  tipo: 'volume' | 'peso' | 'unidade';
  unidade: 'ml' | 'g' | 'un';
  aproxPeso: boolean;
  custoUnit: number;
  fornecedor: string;
  dataStr: string;
}

export interface IndexedInsumoResult {
  mapa: Map<string, IndexedInsumoItem>;
  lista: IndexedInsumoItem[];
}

export interface EssenciaInsumoOption {
  itemKey: string;
  nome: string;
  categoria: InsumoCategoriaId;
  quantidade: string;
  valorItem: number;
  custoEfetivo: number;
  temMedida: boolean;
  custoUnit: number;
  fornecedor: string;
  dataStr: string;
}

export interface EmbalagemExtraInfo {
  itemKey: string;
  nome: string;
  categoria: InsumoCategoriaId;
  quantidade: string;
  custoEfetivo: number;
  temMedida: boolean;
  custoUnit: number;
  fornecedor: string;
  dataStr: string;
}

export interface BaseCostLineDetail {
  nome: string;
  pct: number;
  slug: string;
  custoIngMl: number;
  contribMl: number;
  contrib100ml: number;
  origem: 'vinculado' | 'auto' | 'manual' | 'manual-fallback' | 'sem-custo';
}

export interface BaseCostCalculation {
  baseId: string;
  baseNome: string;
  custoPorMl: number;
  custoPor100ml: number;
  custoPorLitro: number;
  detalhesLinhas: BaseCostLineDetail[];
  faltando: number;
}

export interface ResolvedEmbalagemResult {
  custoUn: number;
  origem: 'custom-lote' | 'vinculado' | 'auto' | 'manual' | 'manual-fallback' | 'sem-custo';
  itemInfo: IndexedInsumoItem | null;
  reg: EmbalagemConfig;
}

export interface ResolvedEmbalagemExtraResult {
  itemKey: string;
  nome: string;
  ativo: boolean;
  custoUn: number;
  origem: 'auto' | 'manual' | 'manual-fallback' | 'sem-custo';
  itemInfo: EmbalagemExtraInfo;
  reg: EmbalagemExtraConfig;
}

export interface TamanhoCostBreakdown {
  tam: TamanhoML;
  volEss: number;
  volBase: number;
  custoEss: number;
  custoBase: number;
  custoRateioSobra: number;
  custoLiquido: number;
  custoFrasco: number;
  custoCaixa: number;
  custoEtiqueta: number;
  custoSacola: number;
  custoExtras: number;
  extras: Array<{ itemKey: string; nome: string; custoUn: number }>;
  custoEmbalagem: number;
  total: number;
}

export interface CustomFrascoCostInput {
  tam: number;
  qtd: number;
  custoFrascoUnit: number;
}

export interface TamanhoCustomCostBreakdown {
  tam: number;
  isCustom: boolean;
  qtd: number;
  volEss: number;
  volBase: number;
  custoEss: number;
  custoBase: number;
  custoRateioSobra: number;
  custoLiquido: number;
  custoFrasco: number;
  custoCaixa: number;
  custoEtiqueta: number;
  custoSacola: number;
  custoExtras: number;
  extras: Array<{ itemKey: string; nome: string; custoUn: number }>;
  custoEmbalagem: number;
  total: number;
}

export type MissingPriceAction =
  | {
      kind: 'local';
      field: string;
      label: string;
    }
  | {
      kind: 'custos';
      targetKey: string;
      label: string;
    };

export interface PerfumeCatalogCostResult {
  concPct: number;
  essenciaMl: number;
  baseInfo: BaseCostCalculation;
  emb: Record<'frasco30' | 'frasco50' | 'frasco100' | 'caixa' | 'etiqueta' | 'sacola', ResolvedEmbalagemResult>;
  tamanhos: Record<TamanhoML, TamanhoCostBreakdown>;
  custoLote: {
    volumeMl: number;
    volEssLote: number;
    volBaseLote: number;
    custoEssLote: number;
    custoBaseLote: number;
    totalLiquido: number;
  } | null;
  volumeEnvasado: number;
  sobraMl: number;
  custoSobra: number;
  sobraRateadaAtiva: boolean;
  faltas: string[];
  faltasDetalhadas: MissingPriceAction[];
}

export interface MaceracaoDaysCalc {
  decorridos: number;
  restantes: number;
  excedidos: number;
  pronto: boolean;
  noDiaMeta: boolean;
  passouMeta: boolean;
  pct: number;
}

export interface SimulatorSeedPayload {
  baseId: string;
  concentracao: string;
  volumeLote: string;
  essenciaInsumoKey?: string;
  essenciaNome?: string;
  essenciaCustoMl?: number;
  essenciaModoCusto?: 'auto' | 'manual';
  tamanhosCatalogo: TamanhoML[];
  frascosCustom: Record<'30' | '50' | '100', string>;
  frascosLote: Record<'30' | '50' | '100', number>;
  absorverSobraCusto: boolean;
}

export type UserRole = 'user' | 'admin' | 'super_admin';

export interface AdminUserSummary {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  banned: boolean;
  bannedReason: string;
  bannedBy: string;
  bannedAt: string | null;
  deletedBySelf: boolean;
  deletedAt: string | null;
  stockModuleEnabled: boolean;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type StockItemStatus = 'ok' | 'baixo' | 'esgotado' | 'sem-medida';

export interface StockItemSummary {
  itemKey: string;
  nome: string;
  categoria: InsumoCategoriaId;
  unidade: 'ml' | 'g' | 'un';
  comprado: number;
  consumido: number;
  ajusteManual: number;
  saldo: number;
  minimo: number;
  minimoPadrao: number;
  percentualRestante: number;
  status: StockItemStatus;
  ultimaCompraData: string;
  ultimoFornecedor: string;
  ultimoLink: string;
  ultimoWhatsapp: string;
  ultimaCompra?: InsumoCompra;
  movimentosCount: number;
}

export interface StockCalculationResult {
  itens: StockItemSummary[];
  totalMonitorados: number;
  okCount: number;
  baixoCount: number;
  esgotadoCount: number;
  alertCount: number;
}

export interface PricingBreakdown {
  custoUnitario: number;
  lucroDesejadoPct: number;
  taxaVendaPct: number;
  precoSugerido: number;
  valorTaxa: number;
  lucroLiquido: number;
  margemLiquidaPct: number;
  multiplicador: number;
}

export type CommunityVerdict =
  | 'macerando'
  | 'aprovado'
  | 'aprovado_ressalva'
  | 'reprovado';

export type CommunityConsensusCategory =
  | 'consenso_forte'
  | 'positivo'
  | 'relato_unico'
  | 'pre_dez_26'
  | 'aprovado_ressalva'
  | 'misto'
  | 'reprovado_isolado'
  | 'reprovado_consenso'
  | 'macerando';

export type CommunityHouseNoticeLevel =
  | 'observacao'
  | 'logistica'
  | 'lote'
  | 'nao_recomendada';

export interface CommunityRelato {
  id: string;
  ownerId: string;
  macId: string;
  autorExibicao: string;
  anonimo: boolean;
  casaEssencia: string;
  essenciaNome: string;
  insp: string;
  genero: GeneroPerfume;
  statusExperiencia: CommunityVerdict;
  ressalvaMotivo: string;
  contextoLote: string; // e.g. '' or 'Pré-Dez/26' or 'Dez/26+'
  diasMacerados: number;
  diasTotais: number;
  fixacaoTexto: string;
  projecaoTexto: string;
  notaSimilaridade: number;
  notaProjecao: number;
  notaFixacao: number;
  notaMedia: number;
  comentario: string;
  compartilharFormula: boolean;
  concentracao: string;
  manipulado: ManipuladoPor | '';
  baseNome: string;
  baseDetalhes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityRelatoDraftInput {
  macId: string;
  autorNomeReal: string;
  anonimo: boolean;
  casaEssencia: string;
  essenciaNome: string;
  insp: string;
  genero: GeneroPerfume;
  statusExperiencia: CommunityVerdict;
  ressalvaMotivo: string;
  contextoLote: string;
  diasMacerados: number;
  diasTotais: number;
  fixacaoTexto: string;
  projecaoTexto: string;
  notaSimilaridade: number;
  notaProjecao: number;
  notaFixacao: number;
  comentario: string;
  compartilharFormula: boolean;
  concentracao: string;
  manipulado: ManipuladoPor | '';
  baseNome: string;
  baseDetalhes: string;
}

export interface CommunityHouseNotice {
  houseSlug: string;
  casaNome: string;
  titulo: string;
  nivel: CommunityHouseNoticeLevel;
  mensagem: string;
  ativo: boolean;
  updatedAt?: string;
}

export interface CommunityEvaluatorBadge {
  uid: string;
  label: string;
  ativo: boolean;
  grantedBy: string;
  updatedAt?: string;
}

export interface CommunityFeatureConfig {
  enabled: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CommunityConsensusSummary {
  categoria: CommunityConsensusCategory;
  aprovados: number;
  ressalvas: number;
  reprovados: number;
  macerando: number;
  total: number;
  resumoContagem: string;
  ressalvaPrincipal: string;
}

export interface CommunityEssenceGroup {
  groupKey: string;
  casaEssencia: string;
  essenciaDisplay: string;
  inspDisplay: string;
  genero: GeneroPerfume;
  consenso: CommunityConsensusSummary;
  relatos: CommunityRelato[];
  updatedAt: string;
}

export interface CommunityHouseGroup {
  houseKey: string;
  casaNome: string;
  perfumesCount: number;
  relatosCount: number;
  notice: CommunityHouseNotice | null;
  perfumes: CommunityEssenceGroup[];
}

