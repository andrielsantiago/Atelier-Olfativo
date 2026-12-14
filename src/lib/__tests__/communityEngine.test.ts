import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOUSE_NOTICES,
  agruparRelatosPorCasa,
  buildSanitizedCommunityRelatoInput,
  calcularConsensoGrupo,
  formatAutorComunidade,
  houseSlugify,
} from '../communityEngine';
import { CommunityHouseNotice, CommunityRelato } from '../../types/atelier';

function makeRelato(overrides: Partial<CommunityRelato> = {}): CommunityRelato {
  return {
    id: `rel_${Math.random().toString(36).slice(2, 8)}`,
    ownerId: 'user_1',
    macId: 'mac_1',
    autorExibicao: 'Nickson A.',
    anonimo: false,
    casaEssencia: 'AZ Fragrâncias',
    essenciaNome: 'Aventus',
    insp: 'Aventus',
    genero: 'masculino',
    statusExperiencia: 'aprovado',
    ressalvaMotivo: '',
    contextoLote: '',
    diasMacerados: 30,
    diasTotais: 30,
    fixacaoTexto: '8h',
    projecaoTexto: 'Moderada',
    notaSimilaridade: 9,
    notaProjecao: 8,
    notaFixacao: 8,
    notaMedia: 8.3,
    comentario: 'Muito equilibrado apos 30 dias.',
    compartilharFormula: true,
    concentracao: '25',
    manipulado: 'volume',
    baseNome: 'Base Clean - Nickson',
    baseDetalhes: '93% Alcool 96 GL',
    createdAt: '2026-12-01T10:00:00Z',
    updatedAt: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

describe('communityEngine', () => {
  it('classifies all consensus categories accurately', () => {
    expect(
      calcularConsensoGrupo([makeRelato({ statusExperiencia: 'macerando' })]).categoria
    ).toBe('macerando');

    expect(
      calcularConsensoGrupo([makeRelato({ statusExperiencia: 'aprovado' })]).categoria
    ).toBe('relato_unico');

    expect(
      calcularConsensoGrupo([
        makeRelato({ statusExperiencia: 'aprovado' }),
        makeRelato({ statusExperiencia: 'aprovado' }),
      ]).categoria
    ).toBe('positivo');

    expect(
      calcularConsensoGrupo([
        makeRelato({ statusExperiencia: 'aprovado' }),
        makeRelato({ statusExperiencia: 'aprovado' }),
        makeRelato({ statusExperiencia: 'aprovado' }),
      ]).categoria
    ).toBe('consenso_forte');

    expect(
      calcularConsensoGrupo([
        makeRelato({ statusExperiencia: 'aprovado', contextoLote: 'Pré-Dez/26' }),
      ]).categoria
    ).toBe('pre_dez_26');

    expect(
      calcularConsensoGrupo([
        makeRelato({
          statusExperiencia: 'aprovado_ressalva',
          ressalvaMotivo: 'Baixa Similaridade',
        }),
      ]).categoria
    ).toBe('aprovado_ressalva');

    expect(
      calcularConsensoGrupo([
        makeRelato({ statusExperiencia: 'aprovado' }),
        makeRelato({ statusExperiencia: 'reprovado' }),
      ]).categoria
    ).toBe('misto');

    expect(
      calcularConsensoGrupo([makeRelato({ statusExperiencia: 'reprovado' })]).categoria
    ).toBe('reprovado_isolado');

    expect(
      calcularConsensoGrupo([
        makeRelato({ statusExperiencia: 'reprovado' }),
        makeRelato({ statusExperiencia: 'reprovado' }),
      ]).categoria
    ).toBe('reprovado_consenso');
  });

  it('strips formula fields completely when compartilharFormula is false', () => {
    const sanitizedHidden = buildSanitizedCommunityRelatoInput(
      {
        macId: 'mac_99',
        autorNomeReal: 'Maria Clara Silva',
        anonimo: true,
        casaEssencia: 'az fragrâncias',
        essenciaNome: 'libre intense',
        insp: 'libre intense',
        genero: 'feminino',
        statusExperiencia: 'aprovado',
        ressalvaMotivo: '',
        contextoLote: '',
        diasMacerados: 20,
        diasTotais: 30,
        fixacaoTexto: '7h',
        projecaoTexto: 'Boa',
        notaSimilaridade: 9,
        notaProjecao: 8,
        notaFixacao: 8,
        comentario: 'Excelente resultado no dia 20',
        compartilharFormula: false,
        concentracao: '30',
        manipulado: 'peso',
        baseNome: 'Base Turbo - Nickson',
        baseDetalhes: '92% Alcool',
      },
      'uid_abc1234'
    );

    expect(sanitizedHidden.compartilharFormula).toBe(false);
    expect(sanitizedHidden.concentracao).toBe('');
    expect(sanitizedHidden.manipulado).toBe('');
    expect(sanitizedHidden.baseNome).toBe('');
    expect(sanitizedHidden.baseDetalhes).toBe('');
    expect(sanitizedHidden.autorExibicao).toBe('Anônimo (1234)');
  });

  it('keeps formula fields when compartilharFormula is true and formats public author name', () => {
    expect(formatAutorComunidade('Rogério Gomes', 'uid_9999', false)).toBe('Rogério G.');
    const sanitizedShared = buildSanitizedCommunityRelatoInput(
      {
        macId: 'mac_100',
        autorNomeReal: 'Rogério Gomes',
        anonimo: false,
        casaEssencia: 'vaporo',
        essenciaNome: 'baccarat rouge',
        insp: 'baccarat rouge 540',
        genero: 'compartilhado',
        statusExperiencia: 'aprovado_ressalva',
        ressalvaMotivo: 'baixa performance',
        contextoLote: 'Pré-Dez/26',
        diasMacerados: 35,
        diasTotais: 30,
        fixacaoTexto: '5h',
        projecaoTexto: 'Rentável na pele',
        notaSimilaridade: 9,
        notaProjecao: 6,
        notaFixacao: 6,
        comentario: 'Aroma muito fiel mas precisa reforco.',
        compartilharFormula: true,
        concentracao: '25',
        manipulado: 'volume',
        baseNome: '⭐ Base Turbo - Nickson',
        baseDetalhes: '92% Álcool 96 GL',
      },
      'uid_6311'
    );

    expect(sanitizedShared.compartilharFormula).toBe(true);
    expect(sanitizedShared.concentracao).toBe('25');
    expect(sanitizedShared.manipulado).toBe('volume');
    expect(sanitizedShared.baseNome).toBe('Base Turbo - Nickson');
    expect(sanitizedShared.ressalvaMotivo).toBe('Baixa Performance');
  });

  it('groups relatos by house and attaches active house notice', () => {
    const noticeMap = new Map<string, CommunityHouseNotice>(
      DEFAULT_HOUSE_NOTICES.map((n) => [houseSlugify(n.casaNome), n])
    );
    const groups = agruparRelatosPorCasa(
      [
        makeRelato({ casaEssencia: 'Vaporo', insp: 'Y EDP', essenciaNome: 'Y EDP' }),
        makeRelato({
          casaEssencia: 'Vaporo',
          insp: 'Y EDP',
          essenciaNome: 'Y EDP',
          statusExperiencia: 'macerando',
        }),
        makeRelato({ casaEssencia: 'AZ Fragrâncias', insp: 'Sauvage', essenciaNome: 'Sauvage' }),
      ],
      noticeMap
    );

    expect(groups).toHaveLength(2);
    const vaporo = groups.find((g) => g.houseKey === 'vaporo');
    expect(vaporo?.perfumesCount).toBe(1);
    expect(vaporo?.relatosCount).toBe(2);
    expect(vaporo?.notice?.titulo).toContain('Pré-Dez/26');
  });
});
