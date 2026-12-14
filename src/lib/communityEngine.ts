import { CASAS_FIXAS_MAC, calcularDiasMac, formatTitleCase, normalizarTexto } from './costEngine';
import {
  CommunityConsensusCategory,
  CommunityConsensusSummary,
  CommunityEssenceGroup,
  CommunityHouseGroup,
  CommunityHouseNotice,
  CommunityHouseNoticeLevel,
  CommunityRelato,
  CommunityRelatoDraftInput,
  CommunityVerdict,
  GeneroPerfume,
  MaceracaoRecord,
} from '../types/atelier';

export const COMMUNITY_PDF_URL =
  '/assets/aistudio/Estudo_Comparativo_Essencias_Dezembro_2026_9a9c2bff.pdf';

export const CASAS_COMUNIDADE: string[] = Array.from(
  new Set([
    ...CASAS_FIXAS_MAC,
    'Interessência',
    'JS Ribeiro',
    'Peter Paiva',
    'Select Essências',
    'Sentir La Vie',
  ])
).sort((a, b) => a.localeCompare(b, 'pt-BR'));

export const RESSALVAS_COMUNS_COMUNIDADE = [
  'Baixa Similaridade',
  'Baixa Performance / Fixação',
  'Forte Demais / Pungente',
  'Perfil Nicho / Venda Difícil',
  'Precisa Mais Tempo de Maceração',
  'Melhor com Base Turbo',
];

export const CONSENSO_META: Record<
  CommunityConsensusCategory,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeCls: string;
  }
> = {
  consenso_forte: {
    label: 'Consenso forte',
    shortLabel: 'Consenso forte',
    description: '3 ou mais aprovações, 0 reprovações e sem ressalvas relevantes.',
    badgeCls: 'border-[#25D366]/65 bg-[#25D366]/15 text-[#7ef3a8]',
  },
  positivo: {
    label: 'Positivo',
    shortLabel: 'Positivo',
    description: '2 aprovações e 0 reprovações.',
    badgeCls: 'border-[#25D366]/50 bg-[#25D366]/10 text-[#9ff4be]',
  },
  relato_unico: {
    label: 'Relato único',
    shortLabel: 'Relato único',
    description: '1 aprovação registrada até o momento.',
    badgeCls: 'border-[#4a90e2]/55 bg-[#4a90e2]/12 text-[#8dc2ff]',
  },
  pre_dez_26: {
    label: 'Pré-Dez/26',
    shortLabel: 'Pré-Dez/26',
    description: 'Aprovação referente a lote anterior à observação de queda de qualidade.',
    badgeCls: 'border-[#c9a227]/65 bg-[#c9a227]/15 text-[#f5d97a]',
  },
  aprovado_ressalva: {
    label: 'Aprovado c/ ressalva',
    shortLabel: 'Aprov. c/ ressalva',
    description: 'Aprovado na qualidade geral, mas com observação prática de similaridade ou performance.',
    badgeCls: 'border-[#ff9800]/65 bg-[#ff9800]/15 text-[#ffd48a]',
  },
  misto: {
    label: 'Misto',
    shortLabel: 'Misto',
    description: 'Opiniões divididas entre membros (aprovações e reprovações).',
    badgeCls: 'border-[#9c27b0]/65 bg-[#9c27b0]/15 text-[#e1bee7]',
  },
  reprovado_isolado: {
    label: 'Reprovado (isolado)',
    shortLabel: 'Reprov. isolado',
    description: '1 reprovação registrada até o momento.',
    badgeCls: 'border-[#c94a4a]/60 bg-[#c94a4a]/12 text-[#ff9b9b]',
  },
  reprovado_consenso: {
    label: 'Reprovado (consenso)',
    shortLabel: 'Reprov. consenso',
    description: '2 ou mais reprovações sem aprovações.',
    badgeCls: 'border-[#c94a4a]/80 bg-[#c94a4a]/22 text-[#ff7b7b]',
  },
  macerando: {
    label: 'Macerando',
    shortLabel: 'Macerando',
    description: 'Relatos em fase de maceração aguardando veredito final.',
    badgeCls: 'border-[#ff9800]/50 bg-[#ff9800]/10 text-[#ffb74d]',
  },
};

export const VEREDICTO_META: Record<
  CommunityVerdict,
  {
    label: string;
    icon: string;
    badgeCls: string;
  }
> = {
  macerando: {
    label: 'Macerando',
    icon: '⏳',
    badgeCls: 'border-[#ff9800]/60 bg-[#ff9800]/15 text-[#ffb74d]',
  },
  aprovado: {
    label: 'Aprovado',
    icon: '✅',
    badgeCls: 'border-[#25D366]/65 bg-[#25D366]/15 text-[#7ef3a8]',
  },
  aprovado_ressalva: {
    label: 'Ressalva',
    icon: '⚠️',
    badgeCls: 'border-[#ff9800]/65 bg-[#ff9800]/15 text-[#ffd48a]',
  },
  reprovado: {
    label: 'Reprovado',
    icon: '❌',
    badgeCls: 'border-[#c94a4a]/70 bg-[#c94a4a]/18 text-[#ff8585]',
  },
};

export const DEFAULT_HOUSE_NOTICES: CommunityHouseNotice[] = [
  {
    houseSlug: 'vaporo',
    casaNome: 'Vaporo',
    titulo: 'Em observação — Pré-Dez/26',
    nivel: 'observacao',
    mensagem:
      'Relatos apontam queda na qualidade/potência em lotes recentes e envio pausado. Recomenda-se aguardar estabilização ou testar volumes menores (10–20ml). Aprovações antigas levam a tag Pré-Dez/26.',
    ativo: true,
  },
  {
    houseSlug: 'big-essencias',
    casaNome: 'Big Essências',
    titulo: 'Logística & Suporte',
    nivel: 'logistica',
    mensagem:
      'Relatos recorrentes de atraso no envio/postagem e demora no suporte ao cliente. Considere prazo de entrega estendido ao programar seus lotes.',
    ativo: true,
  },
  {
    houseSlug: 'essencial-essencias',
    casaNome: 'Essencial Essências',
    titulo: 'Atenção aos lotes recentes',
    nivel: 'lote',
    mensagem:
      'Observada queda de concentração/intensidade em lotes recentes de algumas referências (ex.: Le Male Le Parfum, Hypnotic Poison, Libre Intense).',
    ativo: true,
  },
  {
    houseSlug: 'nova-essencia',
    casaNome: 'Nova Essência',
    titulo: 'Atenção aos lotes recentes',
    nivel: 'lote',
    mensagem:
      'Relatos recentes indicam variação de potência em lotes de Dez/26 em diante (ex.: Burberry Her Elixir, Hypnotic Poison).',
    ativo: true,
  },
  {
    houseSlug: 'peter-paiva',
    casaNome: 'Peter Paiva',
    titulo: 'Não recomendada para perfumaria fina',
    nivel: 'nao_recomendada',
    mensagem:
      'Relatos comparativos apontam desempenho fraco em fixação e projeção para uso em perfumaria fina.',
    ativo: true,
  },
];

export const NOTAS_TECNICAS_COMUNIDADE = [
  {
    titulo: 'Base Clean × Base Turbo',
    texto:
      'Base Clean (álcool, água deionizada e propilenoglicol) entrega o aroma mais fiel da essência. Base Turbo (com Iso-e Super, Ambroxan ou Blend Turbo) ajuda na fixação e projeção quando a fragrância pede reforço.',
  },
  {
    titulo: 'Peso × Volume',
    texto:
      'Na manipulação por peso (g) vs volume (ml), a diferença de densidade entre álcool e óleo essencial altera levemente o rendimento percebido. Sempre informe qual método usou ao compartilhar sua fórmula.',
  },
];

export function houseSlugify(casaNome: string): string {
  const norm = normalizarTexto(casaNome)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return norm || 'casa-nao-informada';
}

export function buildEssenceGroupKey(
  casaEssencia: string,
  insp: string,
  essenciaNome: string
): string {
  const casaKey = houseSlugify(casaEssencia);
  const ref = normalizarTexto(insp || essenciaNome || 'sem-referencia').replace(
    /[^a-z0-9]+/g,
    '-'
  );
  return `${casaKey}::${ref || 'sem-referencia'}`;
}

export function formatAutorComunidade(
  autorNomeReal: string,
  uid: string,
  anonimo: boolean
): string {
  const suffix = (uid || '0000').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || '0000';
  if (anonimo) {
    return `Anônimo (${suffix})`;
  }
  const clean = formatTitleCase(autorNomeReal || '').trim();
  if (!clean) return `Perfumista (${suffix})`;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 60);
  const first = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`.slice(0, 60);
}

export function buildSanitizedCommunityRelatoInput(
  draft: CommunityRelatoDraftInput,
  uid: string
): Omit<CommunityRelato, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> {
  const autorExibicao = formatAutorComunidade(draft.autorNomeReal, uid, draft.anonimo);
  const sim = Math.min(10, Math.max(0, Math.round(Number(draft.notaSimilaridade) || 0)));
  const proj = Math.min(10, Math.max(0, Math.round(Number(draft.notaProjecao) || 0)));
  const fix = Math.min(10, Math.max(0, Math.round(Number(draft.notaFixacao) || 0)));
  const validScores = [sim, proj, fix].filter((n) => n > 0);
  const notaMedia =
    validScores.length > 0
      ? Number((validScores.reduce((a, b) => a + b, 0) / validScores.length).toFixed(1))
      : 0;

  const shareFormula = Boolean(draft.compartilharFormula);
  const cleanRes =
    draft.statusExperiencia === 'aprovado_ressalva'
      ? formatTitleCase(draft.ressalvaMotivo).slice(0, 120)
      : '';

  const cleanConc = shareFormula
    ? String(draft.concentracao || '').trim().slice(0, 20)
    : '';
  const cleanManipulado =
    shareFormula && (draft.manipulado === 'peso' || draft.manipulado === 'volume')
      ? draft.manipulado
      : '';
  const cleanBaseNome = shareFormula
    ? String(draft.baseNome || '').replace('⭐ ', '').trim().slice(0, 120)
    : '';
  const cleanBaseDetalhes = shareFormula
    ? String(draft.baseDetalhes || '').trim().slice(0, 900)
    : '';

  const inspClean = formatTitleCase(draft.insp || draft.essenciaNome).slice(0, 120);
  const essenciaClean = formatTitleCase(draft.essenciaNome || draft.insp).slice(0, 140);

  return {
    macId: String(draft.macId || '').trim().slice(0, 128),
    autorExibicao,
    anonimo: Boolean(draft.anonimo),
    casaEssencia: formatTitleCase(draft.casaEssencia || 'Outra Casa').slice(0, 120),
    essenciaNome: essenciaClean || inspClean || 'Essência',
    insp: inspClean || essenciaClean || 'Criação Autoral',
    genero:
      draft.genero === 'feminino' ||
      draft.genero === 'masculino' ||
      draft.genero === 'compartilhado'
        ? draft.genero
        : 'compartilhado',
    statusExperiencia: draft.statusExperiencia,
    ressalvaMotivo: cleanRes,
    contextoLote: String(draft.contextoLote || '').trim().slice(0, 40),
    diasMacerados: Math.min(36500, Math.max(0, Math.round(Number(draft.diasMacerados) || 0))),
    diasTotais: Math.min(3650, Math.max(1, Math.round(Number(draft.diasTotais) || 30))),
    fixacaoTexto: formatTitleCase(draft.fixacaoTexto).slice(0, 60),
    projecaoTexto: formatTitleCase(draft.projecaoTexto).slice(0, 60),
    notaSimilaridade: sim,
    notaProjecao: proj,
    notaFixacao: fix,
    notaMedia,
    comentario: formatTitleCase(draft.comentario).slice(0, 1500),
    compartilharFormula: shareFormula,
    concentracao: cleanConc,
    manipulado: cleanManipulado,
    baseNome: cleanBaseNome,
    baseDetalhes: cleanBaseDetalhes,
  };
}

export function prefillDraftFromMaceracao(
  rec: MaceracaoRecord,
  autorNomeReal: string
): CommunityRelatoDraftInput {
  const calc = calcularDiasMac(rec.dataInicio, rec.diasTotais);
  const diasAtual = rec.arquivadoHistorico
    ? rec.diasMaceradosFinal ?? calc.decorridos
    : calc.decorridos;

  let statusExperiencia: CommunityVerdict = 'macerando';
  if (rec.resultado === 'aprovado') {
    statusExperiencia = 'aprovado';
  } else if (rec.resultado === 'reprovado') {
    statusExperiencia = 'reprovado';
  } else if (rec.arquivadoHistorico || calc.pronto) {
    statusExperiencia = 'aprovado';
  }

  const ultimoDiario = rec.diario?.[0]?.texto || '';
  const comentarioBase = rec.feedback?.trim() || ultimoDiario || '';

  return {
    macId: rec.id,
    autorNomeReal,
    anonimo: false,
    casaEssencia: rec.casaEssencia || '',
    essenciaNome: rec.essenciaNome || rec.nome || rec.insp || '',
    insp: rec.insp || rec.nome || rec.essenciaNome || '',
    genero: rec.genero || 'compartilhado',
    statusExperiencia,
    ressalvaMotivo: '',
    contextoLote: '',
    diasMacerados: diasAtual,
    diasTotais: rec.diasTotais || 30,
    fixacaoTexto: '',
    projecaoTexto: '',
    notaSimilaridade: rec.notaSimilaridade || 0,
    notaProjecao: rec.notaProjecao || 0,
    notaFixacao: rec.notaFixacao || 0,
    comentario: comentarioBase,
    compartilharFormula: true,
    concentracao: rec.concentracao || '',
    manipulado: rec.manipulado || 'volume',
    baseNome: (rec.baseNome || rec.baseId || '').replace('⭐ ', ''),
    baseDetalhes: rec.baseDetalhes || '',
  };
}

export function calcularConsensoGrupo(relatos: CommunityRelato[]): CommunityConsensusSummary {
  let aprovados = 0;
  let ressalvas = 0;
  let reprovados = 0;
  let macerando = 0;
  const ressalvaCounts = new Map<string, number>();

  for (const r of relatos) {
    if (r.statusExperiencia === 'aprovado') {
      aprovados += 1;
    } else if (r.statusExperiencia === 'aprovado_ressalva') {
      ressalvas += 1;
      const reason = (r.ressalvaMotivo || '').trim();
      if (reason) {
        ressalvaCounts.set(reason, (ressalvaCounts.get(reason) || 0) + 1);
      }
    } else if (r.statusExperiencia === 'reprovado') {
      reprovados += 1;
    } else {
      macerando += 1;
    }
  }

  const aprovTotal = aprovados + ressalvas;
  const total = relatos.length;

  const hasOnlyPreDez26 =
    aprovTotal > 0 &&
    reprovados === 0 &&
    relatos
      .filter((r) => r.statusExperiencia === 'aprovado' || r.statusExperiencia === 'aprovado_ressalva')
      .every((r) => normalizarTexto(r.contextoLote).includes('pre-dez'));

  let categoria: CommunityConsensusCategory = 'macerando';

  if (aprovTotal === 0 && reprovados === 0) {
    categoria = 'macerando';
  } else if (aprovTotal > 0 && reprovados > 0) {
    categoria = 'misto';
  } else if (reprovados >= 2 && aprovTotal === 0) {
    categoria = 'reprovado_consenso';
  } else if (reprovados === 1 && aprovTotal === 0) {
    categoria = 'reprovado_isolado';
  } else if (hasOnlyPreDez26) {
    categoria = 'pre_dez_26';
  } else if (ressalvas > 0 && ressalvas >= aprovados) {
    categoria = 'aprovado_ressalva';
  } else if (aprovados >= 3) {
    categoria = 'consenso_forte';
  } else if (aprovados === 2) {
    categoria = 'positivo';
  } else if (aprovados === 1 && ressalvas === 0) {
    categoria = 'relato_unico';
  } else {
    categoria = 'aprovado_ressalva';
  }

  const parts: string[] = [];
  if (aprovados > 0) {
    parts.push(`${aprovados} aprovaç${aprovados === 1 ? 'ão' : 'ões'}`);
  }
  if (ressalvas > 0) {
    parts.push(`${ressalvas} ressalva${ressalvas === 1 ? '' : 's'}`);
  }
  if (reprovados > 0) {
    parts.push(`${reprovados} reprovaç${reprovados === 1 ? 'ão' : 'ões'}`);
  }
  if (macerando > 0) {
    parts.push(`${macerando} macerando`);
  }

  let ressalvaPrincipal = '';
  let maxCount = 0;
  for (const [label, count] of ressalvaCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      ressalvaPrincipal = label;
    }
  }

  return {
    categoria,
    aprovados,
    ressalvas,
    reprovados,
    macerando,
    total,
    resumoContagem: parts.join(' · '),
    ressalvaPrincipal,
  };
}

export function noticeLevelLabel(level: CommunityHouseNoticeLevel): string {
  switch (level) {
    case 'observacao':
      return 'Em observação';
    case 'logistica':
      return 'Logística & Suporte';
    case 'lote':
      return 'Atenção aos lotes';
    case 'nao_recomendada':
      return 'Não recomendada';
  }
}

export function agruparRelatosPorCasa(
  relatos: CommunityRelato[],
  houseNoticesMap: Map<string, CommunityHouseNotice>
): CommunityHouseGroup[] {
  const houses = new Map<
    string,
    {
      casaNome: string;
      perfumes: Map<string, CommunityRelato[]>;
    }
  >();

  for (const r of relatos) {
    const casaLabel = (r.casaEssencia || 'Outra Casa').trim();
    const hKey = houseSlugify(casaLabel);
    let hBucket = houses.get(hKey);
    if (!hBucket) {
      hBucket = { casaNome: casaLabel, perfumes: new Map() };
      houses.set(hKey, hBucket);
    }
    const pKey = buildEssenceGroupKey(casaLabel, r.insp, r.essenciaNome);
    const list = hBucket.perfumes.get(pKey) || [];
    list.push(r);
    hBucket.perfumes.set(pKey, list);
  }

  const result: CommunityHouseGroup[] = [];
  for (const [houseKey, bucket] of houses.entries()) {
    const perfumes: CommunityEssenceGroup[] = [];
    let relatosCount = 0;

    for (const [groupKey, pRelatos] of bucket.perfumes.entries()) {
      const sortedRelatos = [...pRelatos].sort((a, b) =>
        String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt))
      );
      relatosCount += sortedRelatos.length;

      const latest = sortedRelatos[0];
      const inspDisplay =
        sortedRelatos.find((x) => x.insp)?.insp ||
        latest.essenciaNome ||
        'Essência';
      const essenciaDisplay =
        sortedRelatos.find((x) => x.essenciaNome)?.essenciaNome || inspDisplay;

      // Pick dominant gender
      const genCounts: Record<GeneroPerfume, number> = {
        masculino: 0,
        feminino: 0,
        compartilhado: 0,
      };
      sortedRelatos.forEach((x) => {
        genCounts[x.genero] = (genCounts[x.genero] || 0) + 1;
      });
      const genero = (
        Object.entries(genCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
        'compartilhado'
      ) as GeneroPerfume;

      perfumes.push({
        groupKey,
        casaEssencia: bucket.casaNome,
        essenciaDisplay,
        inspDisplay,
        genero,
        consenso: calcularConsensoGrupo(sortedRelatos),
        relatos: sortedRelatos,
        updatedAt: latest.updatedAt || latest.createdAt,
      });
    }

    perfumes.sort((a, b) => a.inspDisplay.localeCompare(b.inspDisplay, 'pt-BR'));

    const notice = houseNoticesMap.get(houseKey) || null;
    result.push({
      houseKey,
      casaNome: bucket.casaNome,
      perfumesCount: perfumes.length,
      relatosCount,
      notice: notice && notice.ativo ? notice : null,
      perfumes,
    });
  }

  result.sort((a, b) => a.casaNome.localeCompare(b.casaNome, 'pt-BR'));
  return result;
}
