import { describe, expect, it } from 'vitest';
import {
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularDiasMac,
  calcularEstoqueInsumos,
  calcularPrecificacaoPerfume,
  calcularSimulacaoComFrascosCustom,
  combinarQuantidadeUnidade,
  construirIndiceItensInsumo,
  criarConfigCustosPadrao,
  defaultUnidadePorCategoria,
  extrairFontesCompartilhaveis,
  extrairNumeroEUnidade,
  formatTitleCase,
  formatUnitCost,
  gerarArquivoIcsMaceracao,
  gerarCsvInsumos,
  gerarProximoNumeroLoteMac,
  gerarUrlGoogleAgendaMaceracao,
  listarEmbalagensExtrasInsumos,
  listarEssenciasInsumos,
  parseQuantidadeInsumo,
  toTitleCaseLive,
} from '../costEngine';
import { InsumoCompra, MaceracaoRecord } from '../../types/atelier';

function sampleCompras(): InsumoCompra[] {
  return [
    {
      id: 'cmp_1',
      fornecedor: 'Casa dos Álcools',
      dataCompra: '2026-10-01',
      link: '',
      itens: [
        {
          nome: 'Álcool 96 GL',
          categoria: 'base',
          quantidade: '1L',
          valor: 50,
        },
        {
          nome: 'Água Deionizada',
          categoria: 'base',
          quantidade: '1L',
          valor: 10,
        },
        {
          nome: 'Propanediol (Propilenoglicol)',
          categoria: 'base',
          quantidade: '500ml',
          valor: 40,
        },
      ],
      frete: 20,
      desconto: 0,
      subtotalItens: 100,
      valor: 120,
      formaPagamento: 'pix',
      cartaoBanco: '',
      cartaoModalidade: '',
      parcelas: 1,
      nome: 'Álcool 96 GL (+2)',
      categoria: 'base',
      quantidade: '1L',
      obs: '',
      createdAt: '2026-10-01T10:00:00.000Z',
      updatedAt: '2026-10-01T10:00:00.000Z',
    },
    {
      id: 'cmp_2',
      fornecedor: 'Vidraria Fina',
      dataCompra: '2026-10-05',
      link: '',
      itens: [
        {
          nome: 'Frasco 50ml Luxo',
          categoria: 'frasco',
          quantidade: '10un',
          valor: 80,
        },
        {
          nome: 'Caixa do Perfume',
          categoria: 'embalagem',
          quantidade: '20un',
          valor: 40,
        },
        {
          nome: 'Etiqueta do Vidro',
          categoria: 'embalagem',
          quantidade: '100un',
          valor: 50,
        },
        {
          nome: 'Sacola',
          categoria: 'embalagem',
          quantidade: '20un',
          valor: 30,
        },
        {
          nome: 'Fita de Cetim',
          categoria: 'embalagem',
          quantidade: '10un',
          valor: 10,
        },
      ],
      frete: 0,
      desconto: 0,
      subtotalItens: 210,
      valor: 210,
      formaPagamento: 'pix',
      cartaoBanco: '',
      cartaoModalidade: '',
      parcelas: 1,
      nome: 'Frasco 50ml Luxo (+4)',
      categoria: 'frasco',
      quantidade: '10un',
      obs: '',
      createdAt: '2026-10-05T10:00:00.000Z',
      updatedAt: '2026-10-05T10:00:00.000Z',
    },
  ];
}

describe('parseQuantidadeInsumo', () => {
  it('parses volume, weight, multipliers, and packaging units accurately', () => {
    expect(parseQuantidadeInsumo('1L', 'base')).toEqual({
      qtdBase: 1000,
      tipo: 'volume',
      unidade: 'ml',
      aproxPeso: false,
    });
    expect(parseQuantidadeInsumo('2x 500ml', 'base')).toEqual({
      qtdBase: 1000,
      tipo: 'volume',
      unidade: 'ml',
      aproxPeso: false,
    });
    expect(parseQuantidadeInsumo('100g', 'essencia')).toEqual({
      qtdBase: 100,
      tipo: 'peso',
      unidade: 'g',
      aproxPeso: true,
    });
    expect(parseQuantidadeInsumo('50un', 'frasco')).toEqual({
      qtdBase: 50,
      tipo: 'unidade',
      unidade: 'un',
      aproxPeso: false,
    });
    expect(parseQuantidadeInsumo('100', 'essencia')).toEqual({
      qtdBase: 100,
      tipo: 'volume',
      unidade: 'ml',
      aproxPeso: false,
    });
  });
});

describe('calcularCustoBaseMac & freight rateio', () => {
  it('applies proportional freight/discount when ratearFreteDesconto is enabled', () => {
    const compras = sampleCompras();
    const cfgComRateio = criarConfigCustosPadrao();
    cfgComRateio.ratearFreteDesconto = true;
    const idxCom = construirIndiceItensInsumo(compras, cfgComRateio);
    const baseCom = calcularCustoBaseMac('clean-nickson', cfgComRateio, idxCom);
    // Clean-nickson: 93% Alcool (60/1000=0.06/ml), 5% Agua (12/1000=0.012/ml), 2% Propanediol (48/500=0.096/ml)
    // 0.93*0.06 + 0.05*0.012 + 0.02*0.096 = 0.0558 + 0.0006 + 0.00192 = 0.05832/ml
    expect(baseCom.custoPorMl).toBeCloseTo(0.05832, 5);

    const cfgSemRateio = criarConfigCustosPadrao();
    cfgSemRateio.ratearFreteDesconto = false;
    const idxSem = construirIndiceItensInsumo(compras, cfgSemRateio);
    const baseSem = calcularCustoBaseMac('clean-nickson', cfgSemRateio, idxSem);
    // Without 20% freight factor: 0.93*0.05 + 0.05*0.01 + 0.02*0.08 = 0.0465 + 0.0005 + 0.0016 = 0.0486/ml
    expect(baseSem.custoPorMl).toBeCloseTo(0.0486, 5);
  });

  it('supports custom Base Própria formulas', () => {
    const compras = sampleCompras();
    const cfg = criarConfigCustosPadrao();
    cfg.ratearFreteDesconto = false;
    const idx = construirIndiceItensInsumo(compras, cfg);
    const custom = calcularCustoBaseMac('propria', cfg, idx, [
      { nome: 'Álcool 96 GL', pct: 90 },
      { nome: 'Água Deionizada', pct: 10 },
    ]);
    // 0.9*0.05 + 0.1*0.01 = 0.046/ml
    expect(custom.custoPorMl).toBeCloseTo(0.046, 5);
  });
});

describe('calcularCustoPerfumeCatalogo', () => {
  it('computes 100ml essence at 26% yield, bottle leftover absorption, and extra packaging', () => {
    const compras = sampleCompras();
    const cfg = criarConfigCustosPadrao();
    cfg.ratearFreteDesconto = false;
    cfg.embalagensExtras['fita de cetim'] = {
      ativo: true,
      custoManualUn: 0,
      modo: 'auto',
    };

    const res = calcularCustoPerfumeCatalogo(
      {
        baseId: 'clean-nickson',
        concentracao: '26',
        essenciaMlManual: 1.2, // R$1,20/ml
        volumeLote: '100',
        modoCalculoLote: 'essencia',
        frascosLote: { '50': 7 }, // 350ml envasados from ~384.615ml -> ~34.615ml sobra
        absorverSobraCusto: true,
        tamanhosCatalogo: [50],
      },
      compras,
      cfg
    );

    expect(res.custoLote).not.toBeNull();
    expect(res.custoLote!.volumeMl).toBeCloseTo(100 / 0.26, 2);
    expect(res.custoLote!.volBaseLote).toBeCloseTo(100 / 0.26 - 100, 2);
    expect(res.volumeEnvasado).toBe(350);
    expect(res.sobraMl).toBeCloseTo(100 / 0.26 - 350, 2);
    expect(res.sobraRateadaAtiva).toBe(true);

    const b50 = res.tamanhos[50];
    // Frasco 50ml Luxo (8.00) + Caixa (2.00) + Etiqueta (0.50) + Sacola (1.50) + Fita (1.00) = 13.00
    expect(b50.custoEmbalagem).toBeCloseTo(13.0, 4);
    expect(b50.custoRateioSobra).toBeGreaterThan(0);
    expect(b50.total).toBeCloseTo(b50.custoLiquido + b50.custoEmbalagem, 4);

    // Verify missing price items produce direct target keys
    const semPrecos = calcularCustoPerfumeCatalogo(
      {
        baseId: 'turbo-nickson-v2', // Iso-e Super and Ambroxan 10% have no purchases in sampleCompras
        concentracao: '25',
        essenciaMlManual: 1.0,
        tamanhosCatalogo: [30, 50],
      },
      compras,
      cfg
    );
    expect(semPrecos.faltasDetalhadas).toEqual([
      { kind: 'custos', targetKey: 'ing:iso-e-super', label: 'Iso-e Super' },
      { kind: 'custos', targetKey: 'ing:ambroxan-10', label: 'Ambroxan 10%' },
      { kind: 'custos', targetKey: 'emb:frasco30', label: 'Frasco 30ml' },
    ]);
  });
});

describe('maceration timeline & utilities', () => {
  it('computes elapsed days, target date, next batch code, and CSV export', () => {
    const now = new Date(2026, 9, 20); // Oct 20, 2026 local
    const calc = calcularDiasMac('2026-10-01', 30, now);
    expect(calc.decorridos).toBe(19);
    expect(calc.restantes).toBe(11);
    expect(calc.pronto).toBe(false);

    const df = calcularDataFinalMac('2026-10-01', 30);
    expect(df.formatted).toBe('31/10/2026');

    const nextCode = gerarProximoNumeroLoteMac([
      { numeroLote: 'LOTE-001' } as MaceracaoRecord,
      { numeroLote: 'LOTE-004' } as MaceracaoRecord,
    ]);
    expect(nextCode).toBe('LOTE-005');

    const csv = gerarCsvInsumos(sampleCompras());
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Álcool 96 GL');
    expect(csv).toContain('Vidraria Fina');
  });
});

describe('latest price selection across purchases', () => {
  it('picks the latest purchase date and newest createdAt even when input array is out of order', () => {
    const antiga: InsumoCompra = {
      id: 'cmp_old',
      fornecedor: 'Fornecedor A',
      dataCompra: '2026-09-01',
      link: '',
      itens: [
        { nome: 'Álcool 96 GL', categoria: 'base', quantidade: '1L', valor: 40 },
        { nome: 'Essência Oud Royale', categoria: 'essencia', quantidade: '100ml', valor: 100 },
        { nome: 'Frasco 50ml Luxo', categoria: 'frasco', quantidade: '10un', valor: 50 },
        { nome: 'Fita de Cetim', categoria: 'embalagem', quantidade: '10un', valor: 10 },
      ],
      frete: 0,
      desconto: 0,
      subtotalItens: 200,
      valor: 200,
      formaPagamento: 'pix',
      cartaoBanco: '',
      cartaoModalidade: '',
      parcelas: 1,
      nome: 'Antiga',
      categoria: 'base',
      quantidade: '1L',
      obs: '',
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-01T10:00:00.000Z',
    };

    const mesmaDataMaisAntiga: InsumoCompra = {
      ...antiga,
      id: 'cmp_mid',
      fornecedor: 'Fornecedor B',
      dataCompra: '2026-11-10',
      itens: [
        { nome: 'Álcool 96 GL', categoria: 'base', quantidade: '1L', valor: 60 },
        { nome: 'Essência Oud Royale', categoria: 'essencia', quantidade: '100ml', valor: 140 },
        { nome: 'Frasco 50ml Luxo', categoria: 'frasco', quantidade: '10un', valor: 70 },
        { nome: 'Fita de Cetim', categoria: 'embalagem', quantidade: '10un', valor: 15 },
      ],
      subtotalItens: 285,
      valor: 285,
      createdAt: '2026-11-10T09:00:00.000Z',
      updatedAt: '2026-11-10T09:00:00.000Z',
    };

    const maisRecente: InsumoCompra = {
      ...antiga,
      id: 'cmp_new',
      fornecedor: 'Fornecedor C',
      dataCompra: '2026-11-10',
      itens: [
        { nome: 'Álcool 96 GL', categoria: 'base', quantidade: '1L', valor: 80 },
        // Duplicate item inside the same purchase: last entry must win
        { nome: 'Essência Oud Royale', categoria: 'essencia', quantidade: '100ml', valor: 160 },
        { nome: 'Essência Oud Royale', categoria: 'essencia', quantidade: '100ml', valor: 220 },
        { nome: 'Frasco 50ml Luxo', categoria: 'frasco', quantidade: '10un', valor: 90 },
        { nome: 'Fita de Cetim', categoria: 'embalagem', quantidade: '10un', valor: 25 },
      ],
      subtotalItens: 575,
      valor: 575,
      createdAt: '2026-11-10T18:30:00.000Z',
      updatedAt: '2026-11-10T18:30:00.000Z',
    };

    const cfg = criarConfigCustosPadrao();
    cfg.ratearFreteDesconto = false;
    cfg.embalagensExtras['fita de cetim'] = {
      ativo: true,
      custoManualUn: 0,
      modo: 'auto',
    };

    // Pass deliberately scrambled order: mid, new, old
    const compras = [mesmaDataMaisAntiga, maisRecente, antiga];

    const idx = construirIndiceItensInsumo(compras, cfg);
    expect(idx.mapa.get('alcool 96 gl')?.custoUnit).toBeCloseTo(0.08, 6);
    expect(idx.mapa.get('alcool 96 gl')?.fornecedor).toBe('Fornecedor C');
    expect(idx.mapa.get('frasco 50ml luxo')?.custoUnit).toBeCloseTo(9, 6);

    const essencias = listarEssenciasInsumos(compras, cfg);
    const oud = essencias.find((e) => e.itemKey === 'essencia oud royale');
    expect(oud?.custoUnit).toBeCloseTo(2.2, 6);
    expect(oud?.fornecedor).toBe('Fornecedor C');

    const extras = listarEmbalagensExtrasInsumos(compras, cfg);
    const fita = extras.find((e) => e.itemKey === 'fita de cetim');
    expect(fita?.custoUnit).toBeCloseTo(2.5, 6);

    const baseCalc = calcularCustoBaseMac('propria', cfg, idx, [
      { nome: 'Álcool 96 GL', pct: 100 },
    ]);
    expect(baseCalc.custoPorMl).toBeCloseTo(0.08, 6);

    const perfCalc = calcularCustoPerfumeCatalogo(
      {
        baseId: 'propria',
        ingredientesCustom: [{ nome: 'Álcool 96 GL', pct: 100 }],
        concentracao: '20',
        essenciaInsumoKey: 'essencia oud royale',
        essenciaModoCusto: 'auto',
        tamanhosCatalogo: [50],
      },
      compras,
      cfg
    );
    // 50ml @ 20% => 10ml essence (10 * 2.2 = 22.00) + 40ml base (40 * 0.08 = 3.20) = 25.20 liquid
    // Bottle 50ml = 9.00 + extra Fita = 2.50 => 11.50 packaging => 36.70 total
    expect(perfCalc.essenciaMl).toBeCloseTo(2.2, 6);
    expect(perfCalc.tamanhos[50].custoLiquido).toBeCloseTo(25.2, 5);
    expect(perfCalc.tamanhos[50].custoEmbalagem).toBeCloseTo(11.5, 5);
    expect(perfCalc.tamanhos[50].total).toBeCloseTo(36.7, 5);
  });
});

describe('extrairFontesCompartilhaveis', () => {
  it('extracts matching essence and base supply links/whatsapp without exposing bottles or prices', () => {
    const compras: InsumoCompra[] = [
      {
        id: 'cmp_base',
        fornecedor: 'Química Central',
        dataCompra: '2026-11-05',
        link: 'https://quimica.example.com',
        whatsapp: '(11) 98888-7777',
        itens: [
          { nome: 'Álcool 96 GL', categoria: 'base', quantidade: '1L', valor: 55 },
          { nome: 'Frasco 50ml', categoria: 'frasco', quantidade: '10un', valor: 90 },
        ],
        frete: 0,
        desconto: 0,
        subtotalItens: 145,
        valor: 145,
        formaPagamento: 'pix',
        cartaoBanco: '',
        cartaoModalidade: '',
        parcelas: 1,
        nome: 'Base',
        categoria: 'base',
        quantidade: '1L',
        obs: '',
        createdAt: '2026-11-05T10:00:00.000Z',
        updatedAt: '2026-11-05T10:00:00.000Z',
      },
      {
        id: 'cmp_ess',
        fornecedor: 'Casa Paris',
        dataCompra: '2026-11-08',
        link: 'https://paris.example.com/bleu',
        whatsapp: '',
        itens: [
          { nome: 'Essência Bleu Luxe', categoria: 'essencia', quantidade: '100ml', valor: 120 },
          { nome: 'Essência Outra', categoria: 'essencia', quantidade: '100ml', valor: 99 },
        ],
        frete: 0,
        desconto: 0,
        subtotalItens: 219,
        valor: 219,
        formaPagamento: 'pix',
        cartaoBanco: '',
        cartaoModalidade: '',
        parcelas: 1,
        nome: 'Essencia',
        categoria: 'essencia',
        quantidade: '100ml',
        obs: '',
        createdAt: '2026-11-08T10:00:00.000Z',
        updatedAt: '2026-11-08T10:00:00.000Z',
      },
    ];

    const fontes = extrairFontesCompartilhaveis(
      {
        essenciaInsumoKey: 'essencia bleu luxe',
        essenciaNome: 'Essência Bleu Luxe',
        insp: 'Bleu de Chanel',
        baseId: 'clean-nickson',
        baseDetalhes: '93% Álcool 96 GL\n5% Água Deionizada',
      },
      compras
    );

    expect(fontes).toHaveLength(2);
    expect(fontes[0]).toEqual({
      item: 'Essência Bleu Luxe',
      categoria: 'Essência',
      fornecedor: 'Casa Paris',
      link: 'https://paris.example.com/bleu',
      whatsapp: '',
    });
    expect(fontes[1]).toEqual({
      item: 'Álcool 96 GL',
      categoria: 'Insumo',
      fornecedor: 'Química Central',
      link: 'https://quimica.example.com',
      whatsapp: '11988887777',
    });
    expect(fontes.some((f) => f.item.includes('Frasco'))).toBe(false);
    expect(fontes.some((f) => f.item.includes('Outra'))).toBe(false);
  });
});

describe('calcularSimulacaoComFrascosCustom', () => {
  it('computes custom bottle sizes (15ml, 60ml) and absorbs leftover liquid across standard and custom bottles', () => {
    const compras = sampleCompras();
    const cfg = criarConfigCustosPadrao();
    cfg.ratearFreteDesconto = false;

    const baseSim = calcularCustoPerfumeCatalogo(
      {
        baseId: 'clean-nickson',
        concentracao: '25',
        essenciaMlManual: 1.0, // R$ 1.00/ml
        volumeLote: '50', // 50ml essence @ 25% = 200ml batch total
        modoCalculoLote: 'essencia',
        frascosLote: { '30': 0, '50': 1, '100': 0 },
        absorverSobraCusto: true,
        tamanhosCatalogo: [50],
      },
      compras,
      cfg
    );

    const res = calcularSimulacaoComFrascosCustom(baseSim, {
      tamanhosAtivos: [50],
      frascosLote: { '30': 0, '50': 1, '100': 0 },
      customFrascos: [
        { tam: 15, qtd: 2, custoFrascoUnit: 3.5 }, // 30ml
        { tam: 60, qtd: 1, custoFrascoUnit: 9.0 }, // 60ml
      ],
      absorverSobraCusto: true,
    });

    // Envasado: 1*50 + 2*15 + 1*60 = 140ml out of 200ml -> 60ml sobra
    expect(res.volumeEnvasado).toBe(140);
    expect(res.sobraMl).toBeCloseTo(60, 4);
    expect(res.sobraRateadaAtiva).toBe(true);
    expect(res.cards.map((c) => c.tam)).toEqual([15, 50, 60]);

    const card15 = res.cards.find((c) => c.tam === 15)!;
    expect(card15.isCustom).toBe(true);
    expect(card15.volEss).toBeCloseTo(3.75, 4);
    expect(card15.volBase).toBeCloseTo(11.25, 4);
    expect(card15.custoFrasco).toBeCloseTo(3.5, 4);
    expect(card15.custoRateioSobra).toBeGreaterThan(0);

    const card60 = res.cards.find((c) => c.tam === 60)!;
    expect(card60.isCustom).toBe(true);
    expect(card60.volEss).toBeCloseTo(15, 4);
    expect(card60.custoRateioSobra).toBeCloseTo(card15.custoRateioSobra * 4, 4);
  });
});

describe('toTitleCaseLive & formatTitleCase', () => {
  it('formats words to PT-BR Title Case while preserving live typing spaces and unit suffixes', () => {
    expect(toTitleCaseLive('hugo boss')).toBe('Hugo Boss');
    expect(toTitleCaseLive('hugo boss ')).toBe('Hugo Boss ');
    expect(toTitleCaseLive('SAUVAGE ELIXIR')).toBe('Sauvage Elixir');
    expect(toTitleCaseLive('império das essências')).toBe('Império Das Essências');
    expect(toTitleCaseLive('água deionizada')).toBe('Água Deionizada');
    expect(toTitleCaseLive('sauvage-elixir / autoral')).toBe('Sauvage-Elixir / Autoral');
    expect(toTitleCaseLive('100ml')).toBe('100ml');
    expect(toTitleCaseLive('2x 500ml')).toBe('2x 500ml');
    expect(toTitleCaseLive('1L')).toBe('1L');
    expect(toTitleCaseLive('50un')).toBe('50un');

    expect(formatTitleCase('  hugo   boss  intense  ')).toBe('Hugo Boss Intense');
    expect(formatTitleCase('')).toBe('');
  });
});

describe('quantity unit helpers (ml, g, un)', () => {
  it('picks sensible default units by item category', () => {
    expect(defaultUnidadePorCategoria('essencia')).toBe('ml');
    expect(defaultUnidadePorCategoria('base')).toBe('ml');
    expect(defaultUnidadePorCategoria('frasco')).toBe('un');
    expect(defaultUnidadePorCategoria('embalagem')).toBe('un');
    expect(defaultUnidadePorCategoria('equipamento')).toBe('un');
    expect(defaultUnidadePorCategoria('outros')).toBe('un');
  });

  it('extracts numeric value and unit from legacy and current strings', () => {
    expect(extrairNumeroEUnidade('100ml', 'ml')).toEqual({ numero: '100', unidade: 'ml' });
    expect(extrairNumeroEUnidade('50g', 'ml')).toEqual({ numero: '50', unidade: 'g' });
    expect(extrairNumeroEUnidade('20un', 'ml')).toEqual({ numero: '20', unidade: 'un' });
    expect(extrairNumeroEUnidade('1L', 'ml')).toEqual({ numero: '1000', unidade: 'ml' });
    expect(extrairNumeroEUnidade('1,5L', 'ml')).toEqual({ numero: '1500', unidade: 'ml' });
    expect(extrairNumeroEUnidade('2kg', 'ml')).toEqual({ numero: '2000', unidade: 'g' });
    expect(extrairNumeroEUnidade('2x 500ml', 'ml')).toEqual({ numero: '1000', unidade: 'ml' });
    expect(extrairNumeroEUnidade('100', 'g')).toEqual({ numero: '100', unidade: 'g' });
    expect(extrairNumeroEUnidade('', 'un')).toEqual({ numero: '', unidade: 'un' });
  });

  it('combines numeric string and unit cleanly and formats unit costs', () => {
    expect(combinarQuantidadeUnidade('100', 'ml')).toBe('100ml');
    expect(combinarQuantidadeUnidade('50,5', 'g')).toBe('50,5g');
    expect(combinarQuantidadeUnidade('100,', 'ml', true)).toBe('100ml');
    expect(combinarQuantidadeUnidade('', 'un')).toBe('');

    expect(formatUnitCost(1.25, 'ml')).toBe('R$ 1,25/ml');
    expect(formatUnitCost(1.25, 'g')).toBe('R$ 1,25/g');
    expect(formatUnitCost(8, 'un')).toContain('/un');
  });
});

describe('calcularEstoqueInsumos', () => {
  it('deducts essence, base ingredients, bottles, and packaging and respects manual adjustments & thresholds', () => {
    const compras: InsumoCompra[] = [
      ...sampleCompras(),
      {
        id: 'cmp_ess_stock',
        fornecedor: 'Casa Paris',
        dataCompra: '2026-10-10',
        link: '',
        itens: [
          {
            nome: 'Essência Bleu Luxe',
            categoria: 'essencia',
            quantidade: '100ml',
            valor: 150,
          },
        ],
        frete: 0,
        desconto: 0,
        subtotalItens: 150,
        valor: 150,
        formaPagamento: 'pix',
        cartaoBanco: '',
        cartaoModalidade: '',
        parcelas: 1,
        nome: 'Essência Bleu Luxe',
        categoria: 'essencia',
        quantidade: '100ml',
        obs: '',
        createdAt: '2026-10-10T10:00:00.000Z',
        updatedAt: '2026-10-10T10:00:00.000Z',
      },
    ];

    const cfg = criarConfigCustosPadrao();
    cfg.estoqueMinimos = {
      'essencia bleu luxe': 15,
    };
    cfg.estoqueAjustes = {
      'frasco 50ml luxo': 2, // 10 purchased + 2 manual = 12 available before batch
    };

    const mac: MaceracaoRecord = {
      id: 'mac_1',
      numeroLote: 'LOTE-001',
      nome: 'Bleu',
      insp: 'Bleu de Chanel',
      genero: 'masculino',
      manipulado: 'volume',
      concentracao: '25',
      essenciaNome: 'Essência Bleu Luxe',
      essenciaInsumoKey: 'essencia bleu luxe',
      essenciaModoCusto: 'auto',
      essenciaCustoMl: 1.5,
      casaEssencia: 'Casa Paris',
      tipoOnde: 'site',
      linkSite: '',
      nomeVendedor: '',
      whatsappVendedor: '',
      baseId: 'clean-nickson',
      baseNome: 'Base Clean-Nickson',
      baseDetalhes: '93% Álcool 96 GL\n5% Água Deionizada\n2% Propanediol (Propilenoglicol)',
      ingredientesCustom: null,
      volumeLote: '90',
      modoCalculoLote: 'essencia', // 90ml essence @ 25% -> 360ml total -> 270ml base
      essenciaLoteMl: 90,
      frascosCustom: { '30': '', '50': '', '100': '' },
      frascosLote: { '30': 0, '50': 12, '100': 0 }, // uses 12 bottles of 50ml
      absorverSobraCusto: false,
      tamanhosCatalogo: [50],
      dataInicio: '2026-10-12',
      diasTotais: 30,
      notasOlfativas: [],
      notaSimilaridade: 0,
      notaProjecao: 0,
      notaFixacao: 0,
      notaMedia: 0,
      feedback: '',
      diario: [],
      arquivadoHistorico: false,
      arquivadoEm: null,
      diasMaceradosFinal: null,
      resultado: '',
      createdAt: '2026-10-12T10:00:00.000Z',
      updatedAt: '2026-10-12T10:00:00.000Z',
    };

    const stock = calcularEstoqueInsumos(compras, [mac], cfg);

    const ess = stock.itens.find((i) => i.itemKey === 'essencia bleu luxe')!;
    expect(ess.comprado).toBe(100);
    expect(ess.consumido).toBe(90);
    expect(ess.saldo).toBe(10); // <= 15 custom min -> baixo
    expect(ess.status).toBe('baixo');

    const alcool = stock.itens.find((i) => i.itemKey === 'alcool 96 gl')!;
    // 270ml base * 93% = 251.1ml consumed from 1000ml -> 748.9ml left -> ok
    expect(alcool.consumido).toBeCloseTo(251.1, 2);
    expect(alcool.saldo).toBeCloseTo(748.9, 2);
    expect(alcool.status).toBe('ok');

    const frasco50 = stock.itens.find((i) => i.itemKey === 'frasco 50ml luxo')!;
    expect(frasco50.comprado).toBe(10);
    expect(frasco50.ajusteManual).toBe(2);
    expect(frasco50.consumido).toBe(12);
    expect(frasco50.saldo).toBe(0);
    expect(frasco50.status).toBe('esgotado');

    expect(stock.baixoCount).toBeGreaterThanOrEqual(1);
    expect(stock.esgotadoCount).toBeGreaterThanOrEqual(1);
    expect(stock.alertCount).toBe(stock.baixoCount + stock.esgotadoCount);
  });
});

describe('calcularPrecificacaoPerfume', () => {
  it('computes suggested retail price covering both desired profit % and payment/marketplace fee %', () => {
    // Cost R$50, desired profit 100% (net target R$100), fee 0% -> R$100 price, R$50 net profit, 50% net margin
    const pix = calcularPrecificacaoPerfume(50, 100, 0);
    expect(pix.precoSugerido).toBeCloseTo(100, 4);
    expect(pix.valorTaxa).toBeCloseTo(0, 4);
    expect(pix.lucroLiquido).toBeCloseTo(50, 4);
    expect(pix.margemLiquidaPct).toBeCloseTo(50, 4);
    expect(pix.multiplicador).toBeCloseTo(2, 4);

    // Cost R$40, desired profit 100% (net target R$80), fee 20% -> R$80 / 0.8 = R$100 price, R$20 fee, R$40 net profit
    const mkt = calcularPrecificacaoPerfume(40, 100, 20);
    expect(mkt.precoSugerido).toBeCloseTo(100, 4);
    expect(mkt.valorTaxa).toBeCloseTo(20, 4);
    expect(mkt.lucroLiquido).toBeCloseTo(40, 4);
    expect(mkt.margemLiquidaPct).toBeCloseTo(40, 4);
  });
});

describe('calendar reminder generators (.ics and Google Agenda)', () => {
  it('builds valid RFC 5545 VCALENDAR/VEVENT/VALARM and Google Calendar render URL', () => {
    const mac = {
      id: 'mac_cal',
      numeroLote: 'LOTE-007',
      nome: 'Oud Imperial',
      insp: 'Oud Wood',
      concentracao: '25',
      casaEssencia: 'Casa Paris',
      baseNome: 'Base Clean-Nickson',
      baseId: 'clean-nickson',
      dataInicio: '2026-10-01',
      diasTotais: 30,
    } as MaceracaoRecord;

    const ics = gerarArquivoIcsMaceracao(mac);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261031');
    expect(ics).toContain('DTEND;VALUE=DATE:20261101');
    expect(ics).toContain('SUMMARY:MaceraPro: Oud Imperial pronto (LOTE-007)');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).toContain('END:VCALENDAR');

    const gUrl = gerarUrlGoogleAgendaMaceracao(mac);
    expect(gUrl).toContain('https://calendar.google.com/calendar/render?');
    expect(gUrl).toContain('dates=20261031%2F20261101');
    expect(gUrl).toContain('Oud+Imperial');
  });
});

