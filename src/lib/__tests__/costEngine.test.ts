import { describe, expect, it } from 'vitest';
import {
  calcularCustoBaseMac,
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularDiasMac,
  construirIndiceItensInsumo,
  criarConfigCustosPadrao,
  gerarCsvInsumos,
  gerarProximoNumeroLoteMac,
  parseQuantidadeInsumo,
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
