import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  EyeOff,
  FileText,
  FlaskConical,
  Lock,
  MessageSquarePlus,
  RotateCcw,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CASAS_COMUNIDADE,
  COMMUNITY_PDF_URL,
  CONSENSO_META,
  DEFAULT_HOUSE_NOTICES,
  NOTAS_TECNICAS_COMUNIDADE,
  VEREDICTO_META,
  agruparRelatosPorCasa,
  houseSlugify,
  noticeLevelLabel,
} from '../lib/communityEngine';
import {
  deleteCommunityHouseNotice,
  deleteCommunityRelato,
  saveCommunityHouseNotice,
} from '../lib/atelierFirestore';
import { formatPtBrDateUTC, normalizarTexto } from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import type { AppUserProfile } from '../lib/atelierFirestore';
import {
  CommunityConsensusCategory,
  CommunityEvaluatorBadge,
  CommunityHouseNotice,
  CommunityHouseNoticeLevel,
  CommunityRelato,
  CommunityVerdict,
  GeneroPerfume,
} from '../types/atelier';

interface ComunidadeViewProps {
  currentUser: AppUserProfile;
  relatos: CommunityRelato[];
  customNotices: CommunityHouseNotice[];
  evaluators: Record<string, CommunityEvaluatorBadge>;
  loading: boolean;
  onOpenPublish: () => void;
  onEditRelato: (relato: CommunityRelato) => void;
  onRevertToClassic: () => void;
}

const NOTICE_STYLES: Record<
  CommunityHouseNoticeLevel,
  { border: string; bg: string; badge: string; text: string }
> = {
  observacao: {
    border: 'border-[#ff9800]/55',
    bg: 'bg-[#ff9800]/10',
    badge: 'border-[#ff9800]/65 bg-[#ff9800]/20 text-[#ffd48a]',
    text: 'text-[#ffd48a]',
  },
  logistica: {
    border: 'border-[#4a90e2]/55',
    bg: 'bg-[#4a90e2]/10',
    badge: 'border-[#4a90e2]/65 bg-[#4a90e2]/20 text-[#9dc9ff]',
    text: 'text-[#9dc9ff]',
  },
  lote: {
    border: 'border-[#c9a227]/60',
    bg: 'bg-[#c9a227]/10',
    badge: 'border-[#c9a227]/65 bg-[#c9a227]/20 text-[#f5d97a]',
    text: 'text-[#f5d97a]',
  },
  nao_recomendada: {
    border: 'border-[#c94a4a]/65',
    bg: 'bg-[#c94a4a]/12',
    badge: 'border-[#c94a4a]/70 bg-[#c94a4a]/25 text-[#ff9b9b]',
    text: 'text-[#ff9b9b]',
  },
};

const GENERO_LABEL: Record<GeneroPerfume, string> = {
  masculino: 'Masc.',
  feminino: 'Fem.',
  compartilhado: 'Compart.',
};

export const ComunidadeView: React.FC<ComunidadeViewProps> = ({
  currentUser,
  relatos,
  customNotices,
  evaluators,
  loading,
  onOpenPublish,
  onEditRelato,
  onRevertToClassic,
}) => {
  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'super_admin';

  const [search, setSearch] = useState('');
  const [filterCasa, setFilterCasa] = useState('todas');
  const [filterVerdict, setFilterVerdict] = useState<'todos' | CommunityVerdict>('todos');
  const [filterGenero, setFilterGenero] = useState<'todos' | GeneroPerfume>('todos');
  const [filterConsenso, setFilterConsenso] = useState<'todos' | CommunityConsensusCategory>('todos');
  const [onlyWithFormula, setOnlyWithFormula] = useState(false);
  const [onlyReference, setOnlyReference] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);

  const [showLegend, setShowLegend] = useState(false);
  const [showWarnings, setShowWarnings] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Admin House Notice modal state
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeCasaNome, setNoticeCasaNome] = useState('');
  const [noticeTitulo, setNoticeTitulo] = useState('');
  const [noticeNivel, setNoticeNivel] = useState<CommunityHouseNoticeLevel>('observacao');
  const [noticeMensagem, setNoticeMensagem] = useState('');
  const [noticeAtivo, setNoticeAtivo] = useState(true);
  const [savingNotice, setSavingNotice] = useState(false);

  const mergedNoticesMap = useMemo(() => {
    const map = new Map<string, CommunityHouseNotice>();
    DEFAULT_HOUSE_NOTICES.forEach((n) => {
      map.set(n.houseSlug, n);
    });
    customNotices.forEach((n) => {
      map.set(n.houseSlug, n);
    });
    return map;
  }, [customNotices]);

  const activeNoticesList = useMemo(
    () =>
      Array.from(mergedNoticesMap.values())
        .filter((n) => n.ativo)
        .sort((a, b) => a.casaNome.localeCompare(b.casaNome, 'pt-BR')),
    [mergedNoticesMap]
  );

  const availableHouses = useMemo(() => {
    const set = new Set<string>();
    relatos.forEach((r) => {
      if (r.casaEssencia.trim()) set.add(r.casaEssencia.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [relatos]);

  const filteredRelatos = useMemo(() => {
    const q = normalizarTexto(search);
    return relatos.filter((r) => {
      if (filterCasa !== 'todas' && houseSlugify(r.casaEssencia) !== filterCasa) {
        return false;
      }
      if (filterVerdict !== 'todos' && r.statusExperiencia !== filterVerdict) {
        return false;
      }
      if (filterGenero !== 'todos' && r.genero !== filterGenero) {
        return false;
      }
      if (onlyWithFormula && !r.compartilharFormula) {
        return false;
      }
      if (onlyReference && !evaluators[r.ownerId]) {
        return false;
      }
      if (onlyMine && r.ownerId !== currentUser.uid) {
        return false;
      }
      if (!q) return true;
      const hay = normalizarTexto(
        `${r.casaEssencia} ${r.insp} ${r.essenciaNome} ${r.autorExibicao} ${r.comentario} ${r.ressalvaMotivo} ${r.baseNome}`
      );
      return hay.includes(q);
    });
  }, [
    relatos,
    search,
    filterCasa,
    filterVerdict,
    filterGenero,
    onlyWithFormula,
    onlyReference,
    onlyMine,
    evaluators,
    currentUser.uid,
  ]);

  const houseGroups = useMemo(() => {
    const grouped = agruparRelatosPorCasa(filteredRelatos, mergedNoticesMap);
    if (filterConsenso === 'todos') return grouped;
    return grouped
      .map((g) => {
        const perfumes = g.perfumes.filter((p) => p.consenso.categoria === filterConsenso);
        return {
          ...g,
          perfumes,
          perfumesCount: perfumes.length,
          relatosCount: perfumes.reduce((s, p) => s + p.relatos.length, 0),
        };
      })
      .filter((g) => g.perfumes.length > 0);
  }, [filteredRelatos, mergedNoticesMap, filterConsenso]);

  const kpis = useMemo(() => {
    const allGrouped = agruparRelatosPorCasa(relatos, mergedNoticesMap);
    const totalPerfumes = allGrouped.reduce((s, g) => s + g.perfumesCount, 0);
    const macerandoCount = relatos.filter((r) => r.statusExperiencia === 'macerando').length;
    const comFormulaCount = relatos.filter((r) => r.compartilharFormula).length;
    return {
      casas: allGrouped.length,
      perfumes: totalPerfumes,
      relatos: relatos.length,
      macerando: macerandoCount,
      comFormula: comFormulaCount,
    };
  }, [relatos, mergedNoticesMap]);

  const handleDeleteRelato = async (relato: CommunityRelato) => {
    setBusyId(relato.id);
    try {
      await deleteCommunityRelato(relato.id);
      setConfirmDeleteId(null);
      notifyAppToast('Relato removido da comunidade.', 'info');
    } catch (err: unknown) {
      notifyAppToast(
        err instanceof Error ? err.message : 'Não foi possível excluir o relato.',
        'error'
      );
    } finally {
      setBusyId(null);
    }
  };

  const openNoticeEditor = (existing?: CommunityHouseNotice) => {
    if (existing) {
      setNoticeCasaNome(existing.casaNome);
      setNoticeTitulo(existing.titulo);
      setNoticeNivel(existing.nivel);
      setNoticeMensagem(existing.mensagem);
      setNoticeAtivo(existing.ativo);
    } else {
      setNoticeCasaNome('');
      setNoticeTitulo('');
      setNoticeNivel('observacao');
      setNoticeMensagem('');
      setNoticeAtivo(true);
    }
    setNoticeModalOpen(true);
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeCasaNome.trim() || !noticeTitulo.trim() || !noticeMensagem.trim()) {
      notifyAppToast('Preencha Casa, Título e Mensagem do aviso.', 'warning');
      return;
    }
    setSavingNotice(true);
    try {
      await saveCommunityHouseNotice(currentUser, {
        casaNome: noticeCasaNome,
        titulo: noticeTitulo,
        nivel: noticeNivel,
        mensagem: noticeMensagem,
        ativo: noticeAtivo,
      });
      setNoticeModalOpen(false);
      notifyAppToast('Aviso da casa salvo com sucesso!');
    } catch (err: unknown) {
      notifyAppToast(
        err instanceof Error ? err.message : 'Erro ao salvar aviso da casa.',
        'error'
      );
    } finally {
      setSavingNotice(false);
    }
  };

  const handleRemoveNotice = async (houseSlug: string) => {
    try {
      await deleteCommunityHouseNotice(currentUser, houseSlug);
      notifyAppToast('Aviso personalizado removido.', 'info');
    } catch (err: unknown) {
      notifyAppToast(
        err instanceof Error ? err.message : 'Erro ao remover aviso.',
        'error'
      );
    }
  };

  const hasActiveFilters =
    filterCasa !== 'todas' ||
    filterVerdict !== 'todos' ||
    filterGenero !== 'todos' ||
    filterConsenso !== 'todos' ||
    onlyWithFormula ||
    onlyReference ||
    onlyMine ||
    Boolean(search.trim());

  const clearFilters = () => {
    setSearch('');
    setFilterCasa('todas');
    setFilterVerdict('todos');
    setFilterGenero('todos');
    setFilterConsenso('todos');
    setOnlyWithFormula(false);
    setOnlyReference(false);
    setOnlyMine(false);
  };

  return (
    <div className="space-y-5">
      {/* Header & Reversible Control */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#d4af37]/25 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
              Painel da Comunidade · Experiência Real
            </p>
            <span className="px-2 py-0.5 rounded-md border border-[#25D366]/50 bg-[#25D366]/10 text-[10px] font-bold text-[#7ef3a8]">
              Macerando &amp; Pronto
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a]">
            Estudo &amp; Comparativo de Essências
          </h1>
          <p className="text-xs text-[#999999] max-w-2xl leading-relaxed">
            Compartilhe sua experiência durante a maceração ou após avaliação final, escolhendo exibir ou ocultar sua fórmula. O consenso é atualizado automaticamente com os relatos da comunidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPublish}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            <span>Compartilhar Experiência</span>
          </button>

          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="min-h-[44px] px-3.5 py-2.5 rounded-xl border border-[#4a90e2]/65 bg-[#4a90e2]/12 text-[#8dc2ff] hover:bg-[#4a90e2] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>PDF Base (Dez/26)</span>
          </button>

          <button
            type="button"
            onClick={onRevertToClassic}
            title="Ocultar o painel da comunidade e voltar ao layout clássico"
            className="min-h-[44px] px-3 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#151515] text-[#bbbbbb] hover:border-[#ff9800]/70 hover:text-[#ffd48a] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Voltar ao layout anterior</span>
            <span className="sm:hidden">Layout anterior</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="p-3.5 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Casas avaliadas
          </p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
            {kpis.casas}
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Essências comparadas
          </p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-white tabular-nums mt-1">
            {kpis.perfumes}
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-[#25D366]/40 bg-[#25D366]/8">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Relatos ({kpis.macerando} macerando)
          </p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#25D366] tabular-nums mt-1">
            {kpis.relatos}
          </p>
        </div>
        <div className="p-3.5 rounded-xl border border-[#c9a227]/45 bg-[#c9a227]/10">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Com fórmula aberta
          </p>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
            {kpis.comFormula}
          </p>
        </div>
      </div>

      {/* Avisos Importantes Antes de Comprar */}
      {activeNoticesList.length > 0 && (
        <div className="rounded-xl border border-[#ff9800]/45 bg-[#151515] overflow-hidden">
          <div className="px-4 py-3 bg-[#1a1610] border-b border-[#ff9800]/25 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowWarnings((v) => !v)}
              className="flex items-center gap-2 text-left cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-[#ff9800] shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-[#ffd48a]">
                Avisos Importantes Antes de Comprar ({activeNoticesList.length})
              </span>
              {showWarnings ? (
                <ChevronUp className="w-4 h-4 text-[#ff9800]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#ff9800]" />
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => openNoticeEditor()}
                className="px-2.5 py-1.5 rounded-lg border border-[#c9a227]/55 bg-[#c9a227]/12 text-[11px] font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] cursor-pointer"
              >
                + Aviso de Casa (Admin)
              </button>
            )}
          </div>

          {showWarnings && (
            <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activeNoticesList.map((notice) => {
                const tone = NOTICE_STYLES[notice.nivel];
                const isCustom = customNotices.some((c) => c.houseSlug === notice.houseSlug);
                return (
                  <div
                    key={notice.houseSlug}
                    className={`p-3 rounded-xl border ${tone.border} ${tone.bg} space-y-1.5`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-xs font-bold text-white">
                          {notice.casaNome}
                        </strong>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${tone.badge}`}
                        >
                          {notice.titulo || noticeLevelLabel(notice.nivel)}
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openNoticeEditor(notice)}
                            className="p-1 rounded border border-[#444444] text-[#dddddd] hover:border-[#c9a227] cursor-pointer"
                            aria-label={`Editar aviso ${notice.casaNome}`}
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => handleRemoveNotice(notice.houseSlug)}
                              className="p-1 rounded border border-[#c94a4a]/60 text-[#ff8585] hover:bg-[#c94a4a] hover:text-white cursor-pointer"
                              aria-label={`Remover aviso customizado ${notice.casaNome}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-[#dddddd] leading-relaxed">
                      {notice.mensagem}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Legend (9 Consensus Categories) & Technical Guide */}
      <div className="rounded-xl border border-[#2c2c2c] bg-[#141414] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLegend((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#191919]"
        >
          <span className="inline-flex items-center gap-2 text-xs font-bold text-[#f5d97a]">
            <BookOpen className="w-4 h-4 text-[#c9a227]" />
            <span>Legenda do Consenso (9 categorias) &amp; Notas Técnicas Rápidas</span>
          </span>
          {showLegend ? (
            <ChevronUp className="w-4 h-4 text-[#999999]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#999999]" />
          )}
        </button>

        {showLegend && (
          <div className="px-4 pb-4 pt-2 border-t border-[#262626] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(Object.keys(CONSENSO_META) as CommunityConsensusCategory[]).map((cat) => {
                const m = CONSENSO_META[cat];
                return (
                  <div
                    key={cat}
                    className="p-2.5 rounded-lg border border-[#2a2a2a] bg-[#101010] space-y-1"
                  >
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${m.badgeCls}`}
                    >
                      {m.label}
                    </span>
                    <p className="text-[11px] text-[#bbbbbb] leading-snug">{m.description}</p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {NOTAS_TECNICAS_COMUNIDADE.map((nota) => (
                <div
                  key={nota.titulo}
                  className="p-3 rounded-lg border border-[#c9a227]/30 bg-[#101010] space-y-1"
                >
                  <p className="text-xs font-bold text-[#f5d97a]">{nota.titulo}</p>
                  <p className="text-[11px] text-[#cccccc] leading-relaxed">{nota.texto}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Search + Filter Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoCapitalize="words"
              value={search}
              onChange={(e) => onTitleCaseChange(e, setSearch)}
              placeholder="Buscar casa, perfume, essência, relato ou base..."
              className="w-full min-h-[44px] pl-10 pr-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs sm:text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              showFilters || hasActiveFilters
                ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                : 'border-[#3a3a3a] bg-[#151515] text-[#cccccc] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[44px] px-3 py-2 rounded-xl border border-[#c94a4a]/60 bg-[#c94a4a]/10 text-xs font-semibold text-[#ff8585] hover:bg-[#c94a4a] hover:text-white cursor-pointer"
            >
              Limpar
            </button>
          )}
        </div>

        {/* Quick Status Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'macerando', label: '⏳ Macerando' },
              { id: 'aprovado', label: '✅ Aprovados' },
              { id: 'aprovado_ressalva', label: '⚠️ Ressalvas' },
              { id: 'reprovado', label: '❌ Reprovados' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterVerdict(f.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                filterVerdict === f.id
                  ? 'border-[#c9a227] bg-[#c9a227] text-[#0d0d0d]'
                  : 'border-[#333333] bg-[#151515] text-[#bbbbbb] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {showFilters && (
          <div className="p-3.5 rounded-xl border border-[#333333] bg-[#141414] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#999999] font-semibold mb-1">
                  Casa / Fornecedor
                </label>
                <select
                  value={filterCasa}
                  onChange={(e) => setFilterCasa(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                >
                  <option value="todas">Todas as casas</option>
                  {availableHouses.map((c) => (
                    <option key={c} value={houseSlugify(c)}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#999999] font-semibold mb-1">
                  Gênero
                </label>
                <select
                  value={filterGenero}
                  onChange={(e) =>
                    setFilterGenero(e.target.value as 'todos' | GeneroPerfume)
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                >
                  <option value="todos">Todos os gêneros</option>
                  <option value="masculino">Masculino</option>
                  <option value="feminino">Feminino</option>
                  <option value="compartilhado">Compartilhado</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider text-[#999999] font-semibold mb-1">
                  Consenso do Grupo
                </label>
                <select
                  value={filterConsenso}
                  onChange={(e) =>
                    setFilterConsenso(
                      e.target.value as 'todos' | CommunityConsensusCategory
                    )
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                >
                  <option value="todos">Todos os consensos</option>
                  {(Object.keys(CONSENSO_META) as CommunityConsensusCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CONSENSO_META[cat].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setOnlyWithFormula((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  onlyWithFormula
                    ? 'border-[#25D366] bg-[#25D366]/15 text-[#7ef3a8]'
                    : 'border-[#333333] bg-[#111111] text-[#aaaaaa]'
                }`}
              >
                <Unlock className="w-3.5 h-3.5" />
                Com fórmula aberta
              </button>

              <button
                type="button"
                onClick={() => setOnlyReference((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  onlyReference
                    ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                    : 'border-[#333333] bg-[#111111] text-[#aaaaaa]'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                Avaliadores de Referência (★)
              </button>

              <button
                type="button"
                onClick={() => setOnlyMine((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  onlyMine
                    ? 'border-[#4a90e2] bg-[#4a90e2]/15 text-[#8dc2ff]'
                    : 'border-[#333333] bg-[#111111] text-[#aaaaaa]'
                }`}
              >
                Meus relatos
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Content: Grouped Houses */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#888888]">
          Carregando relatos da comunidade...
        </div>
      ) : houseGroups.length === 0 ? (
        <div className="p-8 sm:p-10 rounded-2xl border border-[#333333] bg-[#151515] text-center space-y-3">
          <FlaskConical className="w-9 h-9 text-[#c9a227] mx-auto" />
          <h2 className="font-serif text-2xl font-bold text-[#f5d97a]">
            {hasActiveFilters
              ? 'Nenhum relato encontrado com esses filtros'
              : 'Seja o primeiro a publicar uma experiência'}
          </h2>
          <p className="text-xs text-[#999999] max-w-md mx-auto leading-relaxed">
            {hasActiveFilters
              ? 'Tente limpar os filtros ou buscar outro perfume/casa.'
              : 'Compartilhe um lote em maceração ou já finalizado. Você decide em cada publicação se deseja mostrar ou ocultar sua fórmula.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#c9a227] text-xs font-bold text-[#f5d97a] cursor-pointer"
              >
                Limpar filtros
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenPublish}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                Publicar Primeira Experiência
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {houseGroups.map((house) => {
            const noticeTone = house.notice ? NOTICE_STYLES[house.notice.nivel] : null;
            return (
              <section
                key={house.houseKey}
                className="rounded-2xl border border-[#333333] bg-[#141414] overflow-hidden"
              >
                {/* House Header */}
                <div className="px-4 sm:px-5 py-3.5 bg-[#191713] border-b border-[#d4af37]/25 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#f5d97a]">
                      {house.casaNome}
                    </h2>
                    <span className="text-xs font-mono text-[#aaaaaa] tabular-nums">
                      {house.perfumesCount} perfume{house.perfumesCount === 1 ? '' : 's'} ·{' '}
                      {house.relatosCount} relato{house.relatosCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                {/* Inline House Warning if active */}
                {house.notice && noticeTone && (
                  <div
                    className={`px-4 sm:px-5 py-2.5 border-b ${noticeTone.border} ${noticeTone.bg} flex items-start gap-2`}
                  >
                    <AlertTriangle className="w-4 h-4 text-[#ff9800] shrink-0 mt-0.5" />
                    <p className="text-[11px] text-[#eeeeee] leading-relaxed">
                      <strong className={noticeTone.text}>{house.notice.titulo}:</strong>{' '}
                      {house.notice.mensagem}
                    </p>
                  </div>
                )}

                {/* Perfume Rows / Cards */}
                <div className="divide-y divide-[#242424]">
                  {house.perfumes.map((perfume) => {
                    const consMeta = CONSENSO_META[perfume.consenso.categoria];
                    return (
                      <div key={perfume.groupKey} className="p-4 sm:p-5 space-y-3.5">
                        {/* Perfume Summary Row */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-serif text-lg font-bold text-white break-words">
                                {perfume.inspDisplay}
                              </h3>
                              <span className="px-2 py-0.5 rounded-md border border-[#3a3a3a] bg-[#1c1c1c] text-[10px] font-semibold text-[#cccccc]">
                                {GENERO_LABEL[perfume.genero]}
                              </span>
                            </div>
                            {normalizarTexto(perfume.essenciaDisplay) !==
                              normalizarTexto(perfume.inspDisplay) && (
                              <p className="text-xs text-[#999999]">
                                Essência na casa: {perfume.essenciaDisplay}
                              </p>
                            )}
                          </div>

                          {/* Consensus Summary */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span
                              className={`px-2.5 py-1 rounded-md border text-[11px] font-bold ${consMeta.badgeCls}`}
                            >
                              {consMeta.label}
                            </span>
                            <span className="text-[11px] font-mono text-[#aaaaaa] tabular-nums">
                              {perfume.consenso.resumoContagem}
                            </span>
                            {perfume.consenso.ressalvaPrincipal && (
                              <span className="px-2 py-0.5 rounded-md border border-[#ff9800]/45 bg-[#ff9800]/10 text-[10px] font-semibold text-[#ffd48a]">
                                {perfume.consenso.ressalvaPrincipal}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Relatos Grid */}
                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                          {perfume.relatos.map((relato) => {
                            const vMeta = VEREDICTO_META[relato.statusExperiencia];
                            const isRef = Boolean(evaluators[relato.ownerId]);
                            const isOwner = relato.ownerId === currentUser.uid;
                            const canDelete = isOwner || isAdmin;

                            return (
                              <article
                                key={relato.id}
                                className={`p-3.5 rounded-xl border bg-[#101010] flex flex-col justify-between gap-3 ${
                                  isRef
                                    ? 'border-[#c9a227]/60 shadow-[inset_0_1px_0_rgba(245,217,122,0.08)]'
                                    : 'border-[#2a2a2a]'
                                }`}
                              >
                                <div className="space-y-2.5">
                                  {/* Author + Verdict */}
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p
                                        className={`text-xs font-bold truncate flex items-center gap-1 ${
                                          isRef ? 'text-[#f5d97a]' : 'text-[#eeeeee]'
                                        }`}
                                      >
                                        {isRef && (
                                          <Star
                                            className="w-3.5 h-3.5 text-[#f5d97a] fill-[#f5d97a] shrink-0"
                                            aria-label="Avaliador de Referência"
                                          />
                                        )}
                                        <span className="truncate">{relato.autorExibicao}</span>
                                      </p>
                                      <p className="text-[10px] font-mono text-[#888888] tabular-nums mt-0.5">
                                        {relato.diasMacerados}d/{relato.diasTotais}d maceração ·{' '}
                                        {formatPtBrDateUTC(relato.updatedAt || relato.createdAt)}
                                      </p>
                                    </div>

                                    <span
                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap shrink-0 ${vMeta.badgeCls}`}
                                    >
                                      {vMeta.icon} {vMeta.label}
                                    </span>
                                  </div>

                                  {/* Ressalva & Context tags */}
                                  {(relato.ressalvaMotivo || relato.contextoLote) && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {relato.ressalvaMotivo && (
                                        <span className="px-2 py-0.5 rounded-md border border-[#ff9800]/45 bg-[#ff9800]/10 text-[10px] font-semibold text-[#ffd48a]">
                                          Ressalva: {relato.ressalvaMotivo}
                                        </span>
                                      )}
                                      {relato.contextoLote && (
                                        <span className="px-2 py-0.5 rounded-md border border-[#c9a227]/45 bg-[#c9a227]/10 text-[10px] font-mono font-semibold text-[#f5d97a]">
                                          {relato.contextoLote}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {/* Performance & Scores */}
                                  {(relato.fixacaoTexto ||
                                    relato.projecaoTexto ||
                                    relato.notaMedia > 0) && (
                                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums">
                                      {relato.fixacaoTexto && (
                                        <span className="px-2 py-0.5 rounded-md border border-[#2c2c2c] bg-[#161616] text-[#cccccc]">
                                          Fix.: {relato.fixacaoTexto}
                                        </span>
                                      )}
                                      {relato.projecaoTexto && (
                                        <span className="px-2 py-0.5 rounded-md border border-[#2c2c2c] bg-[#161616] text-[#cccccc]">
                                          Proj.: {relato.projecaoTexto}
                                        </span>
                                      )}
                                      {relato.notaMedia > 0 && (
                                        <span className="px-2 py-0.5 rounded-md border border-[#d4af37]/35 bg-[#d4af37]/10 text-[#f5d97a] font-bold">
                                          ⭐ {relato.notaMedia.toFixed(1)}/10
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  {/* Relato Comment */}
                                  <p className="text-xs text-[#dddddd] leading-relaxed whitespace-pre-line break-words">
                                    {relato.comentario}
                                  </p>

                                  {/* Formula Block (Shared vs Private) */}
                                  {relato.compartilharFormula ? (
                                    <div className="p-2.5 rounded-lg border border-[#25D366]/35 bg-[#25D366]/6 space-y-1 text-[11px]">
                                      <p className="font-bold text-[#7ef3a8] flex items-center gap-1">
                                        <Unlock className="w-3 h-3 shrink-0" />
                                        <span>Fórmula compartilhada</span>
                                      </p>
                                      <p className="font-mono text-[#eeeeee] tabular-nums">
                                        {relato.concentracao ? `${relato.concentracao}%` : '—'}
                                        {relato.manipulado
                                          ? ` · ${
                                              relato.manipulado === 'peso'
                                                ? 'Peso (g)'
                                                : 'Volume (ml)'
                                            }`
                                          : ''}
                                        {relato.baseNome ? ` · ${relato.baseNome}` : ''}
                                      </p>
                                      {relato.baseDetalhes && (
                                        <p className="text-[10px] text-[#aaaaaa] whitespace-pre-line leading-snug">
                                          {relato.baseDetalhes}
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <div className="px-2.5 py-2 rounded-lg border border-[#262626] bg-[#151515] flex items-center gap-1.5 text-[11px] text-[#888888]">
                                      <Lock className="w-3 h-3 shrink-0" />
                                      <span>Fórmula mantida privada pelo autor</span>
                                    </div>
                                  )}
                                </div>

                                {/* Author / Admin Actions */}
                                {(isOwner || canDelete) && (
                                  <div className="pt-2 border-t border-[#1e1e1e] flex flex-wrap items-center justify-end gap-1.5">
                                    {confirmDeleteId === relato.id ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busyId === relato.id}
                                          onClick={() => handleDeleteRelato(relato)}
                                          className="px-2.5 py-1.5 rounded-lg bg-[#c94a4a] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                        >
                                          Confirmar exclusão
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="px-2.5 py-1.5 rounded-lg border border-[#444444] text-[11px] text-[#cccccc] cursor-pointer"
                                        >
                                          Cancelar
                                        </button>
                                      </>
                                    ) : (
                                      <>
                                        {isOwner && (
                                          <button
                                            type="button"
                                            onClick={() => onEditRelato(relato)}
                                            className="px-2.5 py-1.5 rounded-lg border border-[#c9a227]/55 bg-[#c9a227]/10 text-[11px] font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Edit3 className="w-3 h-3" />
                                            Editar
                                          </button>
                                        )}
                                        {canDelete && (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(relato.id)}
                                            className="px-2.5 py-1.5 rounded-lg border border-[#c94a4a]/55 bg-[#c94a4a]/10 text-[11px] font-semibold text-[#ff8585] hover:bg-[#c94a4a] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            {!isOwner && isAdmin ? (
                                              <Shield className="w-3 h-3" />
                                            ) : (
                                              <Trash2 className="w-3 h-3" />
                                            )}
                                            Remover
                                          </button>
                                        )}
                                      </>
                                    )}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Subtle footer hint about reversibility */}
      <div className="p-3.5 rounded-xl border border-[#2a2a2a] bg-[#121212] flex flex-wrap items-center justify-between gap-2 text-xs text-[#999999]">
        <span className="flex items-center gap-2">
          <EyeOff className="w-4 h-4 text-[#c9a227] shrink-0" />
          <span>
            Prefere usar apenas o MaceraPro clássico? Você pode ocultar este painel a qualquer momento sem perder seus lotes.
          </span>
        </span>
        <button
          type="button"
          onClick={onRevertToClassic}
          className="text-[#f5d97a] font-semibold hover:underline cursor-pointer"
        >
          Voltar ao layout anterior →
        </button>
      </div>

      {/* Reference PDF Modal */}
      {pdfModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-ref-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPdfModalOpen(false);
          }}
        >
          <div className="bg-[#151515] border border-[#c9a227]/70 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
            <div className="px-4 sm:px-6 py-3.5 border-b border-[#d4af37]/25 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.15em] text-[#c9a227] font-semibold">
                  Documento Base de Referência
                </p>
                <h2
                  id="pdf-ref-title"
                  className="font-serif text-lg sm:text-xl font-bold text-[#f5d97a] truncate"
                >
                  Estudo Comparativo de Essências — Dezembro de 2026
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={COMMUNITY_PDF_URL}
                  download="Estudo_Comparativo_Essencias_Dezembro_2026.pdf"
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-[#25D366]/65 bg-[#25D366]/12 text-xs font-semibold text-[#7ef3a8] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Baixar PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPdfModalOpen(false)}
                  aria-label="Fechar visualizador de PDF"
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl border border-[#3a3a3a] text-[#f5d97a] hover:bg-[#222222] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[#0b0b0b]">
              <iframe
                src={COMMUNITY_PDF_URL}
                title="Estudo Comparativo de Essências Dezembro 2026"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* Admin House Notice Editor Modal */}
      {isAdmin && noticeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notice-modal-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingNotice) setNoticeModalOpen(false);
          }}
        >
          <div className="bg-[#161616] border border-[#c9a227]/70 rounded-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 id="notice-modal-title" className="font-serif text-xl font-bold text-[#f5d97a]">
                Aviso de Casa (Admin)
              </h2>
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="p-2 rounded-lg border border-[#333333] text-[#aaaaaa] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNotice} className="space-y-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Casa / Fornecedor *
                </label>
                <input
                  type="text"
                  list="casas-notice-list"
                  autoCapitalize="words"
                  value={noticeCasaNome}
                  onChange={(e) => onTitleCaseChange(e, setNoticeCasaNome)}
                  placeholder="Ex.: Vaporo"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
                <datalist id="casas-notice-list">
                  {CASAS_COMUNIDADE.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Nível do Aviso
                  </label>
                  <select
                    value={noticeNivel}
                    onChange={(e) =>
                      setNoticeNivel(e.target.value as CommunityHouseNoticeLevel)
                    }
                    className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                  >
                    <option value="observacao">Em observação</option>
                    <option value="logistica">Logística &amp; Suporte</option>
                    <option value="lote">Atenção aos lotes</option>
                    <option value="nao_recomendada">Não recomendada</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Título curto *
                  </label>
                  <input
                    type="text"
                    autoCapitalize="words"
                    value={noticeTitulo}
                    onChange={(e) => onTitleCaseChange(e, setNoticeTitulo)}
                    placeholder="Ex.: Atenção aos lotes"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Mensagem para a comunidade *
                </label>
                <textarea
                  rows={3}
                  autoCapitalize="words"
                  value={noticeMensagem}
                  onChange={(e) => onTitleCaseChange(e, setNoticeMensagem)}
                  placeholder="Descreva os cuidados ou observações recentes sobre esta casa..."
                  className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#dddddd] cursor-pointer">
                <input
                  type="checkbox"
                  checked={noticeAtivo}
                  onChange={(e) => setNoticeAtivo(e.target.checked)}
                  className="accent-[#c9a227] w-4 h-4"
                />
                <span>Exibir este aviso no painel da comunidade</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#3a3a3a] text-xs font-semibold text-[#cccccc] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingNotice}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#c9a227] text-[#0d0d0d] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingNotice ? 'Salvando...' : 'Salvar Aviso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
