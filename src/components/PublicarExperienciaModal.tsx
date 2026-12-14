import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  EyeOff,
  FlaskConical,
  Lock,
  Sparkles,
  Unlock,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  CASAS_COMUNIDADE,
  RESSALVAS_COMUNS_COMUNIDADE,
  VEREDICTO_META,
  formatAutorComunidade,
  prefillDraftFromMaceracao,
} from '../lib/communityEngine';
import { formatTitleCase, sanitizeDecimalInput } from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import { publishOrUpdateCommunityRelato } from '../lib/atelierFirestore';
import {
  CommunityRelato,
  CommunityRelatoDraftInput,
  CommunityVerdict,
  GeneroPerfume,
  MaceracaoRecord,
  ManipuladoPor,
} from '../types/atelier';

interface PublicarExperienciaModalProps {
  open: boolean;
  uid: string;
  autorNome: string;
  maceracoes: MaceracaoRecord[];
  initialMac?: MaceracaoRecord | null;
  editingRelato?: CommunityRelato | null;
  existingRelatosByMacId?: Map<string, CommunityRelato>;
  onClose: () => void;
  onPublished?: (relatoId: string) => void;
}

export const PublicarExperienciaModal: React.FC<PublicarExperienciaModalProps> = ({
  open,
  uid,
  autorNome,
  maceracoes,
  initialMac = null,
  editingRelato = null,
  existingRelatosByMacId,
  onClose,
  onPublished,
}) => {
  const [selectedMacId, setSelectedMacId] = useState('');
  const [casaEssencia, setCasaEssencia] = useState('');
  const [insp, setInsp] = useState('');
  const [essenciaNome, setEssenciaNome] = useState('');
  const [genero, setGenero] = useState<GeneroPerfume>('compartilhado');
  const [statusExperiencia, setStatusExperiencia] = useState<CommunityVerdict>('macerando');
  const [ressalvaMotivo, setRessalvaMotivo] = useState('');
  const [contextoLote, setContextoLote] = useState('');
  const [diasMacerados, setDiasMacerados] = useState('15');
  const [diasTotais, setDiasTotais] = useState('30');
  const [fixacaoTexto, setFixacaoTexto] = useState('');
  const [projecaoTexto, setProjecaoTexto] = useState('');
  const [notaSimilaridade, setNotaSimilaridade] = useState(0);
  const [notaProjecao, setNotaProjecao] = useState(0);
  const [notaFixacao, setNotaFixacao] = useState(0);
  const [comentario, setComentario] = useState('');

  const [compartilharFormula, setCompartilharFormula] = useState(true);
  const [concentracao, setConcentracao] = useState('25');
  const [manipulado, setManipulado] = useState<ManipuladoPor>('volume');
  const [baseNome, setBaseNome] = useState('');
  const [baseDetalhes, setBaseDetalhes] = useState('');
  const [anonimo, setAnonimo] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeEditingRelato = useMemo(() => {
    if (editingRelato) return editingRelato;
    if (selectedMacId && existingRelatosByMacId) {
      return existingRelatosByMacId.get(selectedMacId) || null;
    }
    return null;
  }, [editingRelato, selectedMacId, existingRelatosByMacId]);

  const applyFromRelato = (rel: CommunityRelato) => {
    setSelectedMacId(rel.macId || '');
    setCasaEssencia(rel.casaEssencia || '');
    setInsp(rel.insp || '');
    setEssenciaNome(rel.essenciaNome || '');
    setGenero(rel.genero || 'compartilhado');
    setStatusExperiencia(rel.statusExperiencia || 'macerando');
    setRessalvaMotivo(rel.ressalvaMotivo || '');
    setContextoLote(rel.contextoLote || '');
    setDiasMacerados(String(rel.diasMacerados ?? 0));
    setDiasTotais(String(rel.diasTotais ?? 30));
    setFixacaoTexto(rel.fixacaoTexto || '');
    setProjecaoTexto(rel.projecaoTexto || '');
    setNotaSimilaridade(rel.notaSimilaridade || 0);
    setNotaProjecao(rel.notaProjecao || 0);
    setNotaFixacao(rel.notaFixacao || 0);
    setComentario(rel.comentario || '');
    setCompartilharFormula(Boolean(rel.compartilharFormula));
    setConcentracao(rel.concentracao || '25');
    setManipulado(rel.manipulado === 'peso' ? 'peso' : 'volume');
    setBaseNome(rel.baseNome || '');
    setBaseDetalhes(rel.baseDetalhes || '');
    setAnonimo(Boolean(rel.anonimo));
  };

  const applyFromMac = (rec: MaceracaoRecord) => {
    const existing = existingRelatosByMacId?.get(rec.id);
    if (existing) {
      applyFromRelato(existing);
      return;
    }
    const d = prefillDraftFromMaceracao(rec, autorNome);
    setSelectedMacId(d.macId);
    setCasaEssencia(d.casaEssencia);
    setInsp(d.insp);
    setEssenciaNome(d.essenciaNome);
    setGenero(d.genero);
    setStatusExperiencia(d.statusExperiencia);
    setRessalvaMotivo(d.ressalvaMotivo);
    setContextoLote(d.contextoLote);
    setDiasMacerados(String(d.diasMacerados));
    setDiasTotais(String(d.diasTotais));
    setFixacaoTexto(d.fixacaoTexto);
    setProjecaoTexto(d.projecaoTexto);
    setNotaSimilaridade(d.notaSimilaridade);
    setNotaProjecao(d.notaProjecao);
    setNotaFixacao(d.notaFixacao);
    setComentario(d.comentario);
    setCompartilharFormula(true);
    setConcentracao(d.concentracao || '25');
    setManipulado(d.manipulado === 'peso' ? 'peso' : 'volume');
    setBaseNome(d.baseNome);
    setBaseDetalhes(d.baseDetalhes);
    setAnonimo(false);
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingRelato) {
      applyFromRelato(editingRelato);
      return;
    }
    if (initialMac) {
      applyFromMac(initialMac);
      return;
    }
    setSelectedMacId('');
    setCasaEssencia('');
    setInsp('');
    setEssenciaNome('');
    setGenero('compartilhado');
    setStatusExperiencia('macerando');
    setRessalvaMotivo('');
    setContextoLote('');
    setDiasMacerados('15');
    setDiasTotais('30');
    setFixacaoTexto('');
    setProjecaoTexto('');
    setNotaSimilaridade(0);
    setNotaProjecao(0);
    setNotaFixacao(0);
    setComentario('');
    setCompartilharFormula(true);
    setConcentracao('25');
    setManipulado('volume');
    setBaseNome('');
    setBaseDetalhes('');
    setAnonimo(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingRelato, initialMac]);

  if (!open) return null;

  const autorPreview = formatAutorComunidade(autorNome, uid, anonimo);

  const handleSelectMacChange = (macId: string) => {
    setSelectedMacId(macId);
    if (!macId) return;
    const found = maceracoes.find((m) => m.id === macId);
    if (found) {
      applyFromMac(found);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!casaEssencia.trim()) {
      setError('Informe a Casa / Fornecedor da essência.');
      return;
    }
    if (!insp.trim() && !essenciaNome.trim()) {
      setError('Informe o perfume inspirado ou nome da essência.');
      return;
    }
    if (statusExperiencia === 'aprovado_ressalva' && !ressalvaMotivo.trim()) {
      setError('Informe ou selecione qual foi a ressalva observada.');
      return;
    }
    if (comentario.trim().length < 3) {
      setError('Escreva um breve relato sobre a sua experiência.');
      return;
    }

    const draft: CommunityRelatoDraftInput = {
      macId: selectedMacId,
      autorNomeReal: autorNome,
      anonimo,
      casaEssencia,
      essenciaNome: essenciaNome || insp,
      insp: insp || essenciaNome,
      genero,
      statusExperiencia,
      ressalvaMotivo,
      contextoLote,
      diasMacerados: Math.max(0, parseInt(diasMacerados, 10) || 0),
      diasTotais: Math.max(1, parseInt(diasTotais, 10) || 30),
      fixacaoTexto,
      projecaoTexto,
      notaSimilaridade,
      notaProjecao,
      notaFixacao,
      comentario,
      compartilharFormula,
      concentracao: compartilharFormula ? concentracao : '',
      manipulado: compartilharFormula ? manipulado : '',
      baseNome: compartilharFormula ? baseNome : '',
      baseDetalhes: compartilharFormula ? baseDetalhes : '',
    };

    setSaving(true);
    try {
      const relatoId = await publishOrUpdateCommunityRelato(
        uid,
        draft,
        activeEditingRelato?.id || null
      );
      notifyAppToast(
        activeEditingRelato
          ? 'Relato da comunidade atualizado com sucesso!'
          : 'Experiência publicada no painel da comunidade!'
      );
      onPublished?.(relatoId);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível publicar sua experiência. Tente novamente.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="publicar-exp-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="bg-[#161616] border border-[#c9a227]/70 rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-[#eeeeee] shadow-[0_24px_60px_rgba(0,0,0,0.85)]">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#d4af37]/25 bg-[#121212] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.15em] text-[#c9a227] font-semibold">
              Painel da Comunidade · {activeEditingRelato ? 'Atualizar Relato' : 'Novo Relato'}
            </p>
            <h2
              id="publicar-exp-title"
              className="font-serif text-xl sm:text-2xl font-bold text-[#f5d97a] truncate"
            >
              {activeEditingRelato
                ? 'Atualizar Experiência na Comunidade'
                : 'Compartilhar Experiência'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar janela"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#3a3a3a] text-[#f5d97a] hover:bg-[#222222] cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          id="publicar-exp-form"
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5"
        >
          {error && (
            <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/15 text-xs text-[#ff8a8a] font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-[#ff6b6b] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Optional batch picker */}
          {!editingRelato && maceracoes.length > 0 && (
            <div className="p-3.5 rounded-xl border border-[#2d2d2d] bg-[#111111] space-y-2">
              <label className="block text-[11px] uppercase tracking-wider text-[#f5d97a] font-bold">
                Puxar dados de um lote meu (Macerando ou Pronto)
              </label>
              <select
                value={selectedMacId}
                onChange={(e) => handleSelectMacChange(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#161616] text-xs text-white focus:outline-none focus:border-[#c9a227]"
              >
                <option value="">Preencher manualmente (sem vincular lote)</option>
                {maceracoes.map((m) => {
                  const alreadyShared = existingRelatosByMacId?.has(m.id);
                  return (
                    <option key={m.id} value={m.id}>
                      {m.arquivadoHistorico ? '✅' : '⏳'} {m.numeroLote || 'LOTE'} ·{' '}
                      {m.insp || m.nome || m.essenciaNome} ({m.casaEssencia || 'Sem casa'})
                      {alreadyShared ? ' — Já publicado (atualizar)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* 1. Essência & Casa */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              1. Casa &amp; Essência
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Casa / Fornecedor *
                </label>
                <input
                  type="text"
                  list="casas-comunidade-list"
                  autoCapitalize="words"
                  value={casaEssencia}
                  onChange={(e) => onTitleCaseChange(e, setCasaEssencia)}
                  placeholder="Ex.: AZ Fragrâncias, Vaporo..."
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
                <datalist id="casas-comunidade-list">
                  {CASAS_COMUNIDADE.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Perfume / Referência (Inspirado em) *
                </label>
                <input
                  type="text"
                  autoCapitalize="words"
                  value={insp}
                  onChange={(e) => onTitleCaseChange(e, setInsp)}
                  placeholder="Ex.: Sauvage Elixir / Aventus"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Nome da Essência na Casa (opcional)
                </label>
                <input
                  type="text"
                  autoCapitalize="words"
                  value={essenciaNome}
                  onChange={(e) => onTitleCaseChange(e, setEssenciaNome)}
                  placeholder="Igual à referência se vazio"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Gênero
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'masculino', label: 'Masc.' },
                      { id: 'feminino', label: 'Fem.' },
                      { id: 'compartilhado', label: 'Compart.' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setGenero(g.id)}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        genero === g.id
                          ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                          : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:text-white'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Momento & Veredito */}
          <div className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              2. Estágio &amp; Avaliação
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                ['macerando', 'aprovado', 'aprovado_ressalva', 'reprovado'] as const
              ).map((v) => {
                const meta = VEREDICTO_META[v];
                const selected = statusExperiencia === v;
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setStatusExperiencia(v)}
                    className={`min-h-[46px] px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      selected
                        ? meta.badgeCls
                        : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:text-white'
                    }`}
                  >
                    <span aria-hidden="true">{meta.icon}</span>
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>

            {statusExperiencia === 'aprovado_ressalva' && (
              <div className="p-3.5 rounded-xl border border-[#ff9800]/45 bg-[#ff9800]/8 space-y-2.5">
                <label className="block text-[11px] uppercase tracking-wider text-[#ffd48a] font-bold">
                  Qual foi a ressalva? *
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {RESSALVAS_COMUNS_COMUNIDADE.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setRessalvaMotivo(item)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        ressalvaMotivo === item
                          ? 'border-[#ff9800] bg-[#ff9800] text-[#0d0d0d]'
                          : 'border-[#444444] bg-[#151515] text-[#dddddd] hover:border-[#ff9800]'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  autoCapitalize="words"
                  value={ressalvaMotivo}
                  onChange={(e) => onTitleCaseChange(e, setRessalvaMotivo)}
                  placeholder="Ou descreva brevemente (ex.: Baixa Similaridade)"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white focus:outline-none focus:border-[#ff9800]"
                />
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Dias de maceração
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={diasMacerados}
                  onChange={(e) => setDiasMacerados(e.target.value.replace(/\D/g, ''))}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-white tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Fixação (ex: 8h)
                </label>
                <input
                  type="text"
                  autoCapitalize="words"
                  value={fixacaoTexto}
                  onChange={(e) => onTitleCaseChange(e, setFixacaoTexto)}
                  placeholder="Ex.: 8h Na Pele"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Projeção
                </label>
                <input
                  type="text"
                  autoCapitalize="words"
                  value={projecaoTexto}
                  onChange={(e) => onTitleCaseChange(e, setProjecaoTexto)}
                  placeholder="Ex.: 2h Forte"
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Lote / Época
                </label>
                <select
                  value={contextoLote}
                  onChange={(e) => setContextoLote(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white"
                >
                  <option value="">Lote Atual</option>
                  <option value="Pré-Dez/26">Pré-Dez/26</option>
                  <option value="Dez/26+">Lote Dez/26+</option>
                </select>
              </div>
            </div>

            {/* Optional 1-10 ratings */}
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  {
                    label: 'Similaridade',
                    val: notaSimilaridade,
                    set: setNotaSimilaridade,
                  },
                  { label: 'Projeção', val: notaProjecao, set: setNotaProjecao },
                  { label: 'Fixação', val: notaFixacao, set: setNotaFixacao },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-1"
                >
                  <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                    {item.label} (0–10)
                  </label>
                  <select
                    value={item.val}
                    onChange={(e) => item.set(Number(e.target.value))}
                    className="w-full px-2 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#161616] font-mono text-xs text-[#f5d97a]"
                  >
                    <option value={0}>Sem nota</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}/10
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Relato da Experiência *
              </label>
              <textarea
                rows={3}
                autoCapitalize="words"
                value={comentario}
                onChange={(e) => onTitleCaseChange(e, setComentario)}
                placeholder="Conte como foi a evolução na maceração, abertura, similaridade, secagem ou desempenho na pele..."
                className="w-full px-3 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs sm:text-sm text-white focus:outline-none focus:border-[#c9a227]"
              />
            </div>
          </div>

          {/* 3. Compartilhar ou não a fórmula */}
          <div className="space-y-3 pt-3 border-t border-[#2c2c2c]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                3. Compartilhamento da Fórmula
              </h3>
              <span className="text-[11px] text-[#999999]">Escolha sua privacidade</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCompartilharFormula(true)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                  compartilharFormula
                    ? 'border-[#25D366] bg-[#25D366]/12'
                    : 'border-[#333333] bg-[#111111] hover:border-[#555555]'
                }`}
              >
                <Unlock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    compartilharFormula ? 'text-[#25D366]' : 'text-[#888888]'
                  }`}
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    Compartilhar fórmula
                    {compartilharFormula && <Check className="w-3.5 h-3.5 text-[#25D366]" />}
                  </p>
                  <p className="text-[11px] text-[#aaaaaa] leading-snug">
                    Mostra %, método (peso/volume), base e aditivos. Nunca expõe custos em R$.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCompartilharFormula(false)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                  !compartilharFormula
                    ? 'border-[#c9a227] bg-[#c9a227]/12'
                    : 'border-[#333333] bg-[#111111] hover:border-[#555555]'
                }`}
              >
                <Lock
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    !compartilharFormula ? 'text-[#f5d97a]' : 'text-[#888888]'
                  }`}
                />
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    Ocultar fórmula (só relato)
                    {!compartilharFormula && <Check className="w-3.5 h-3.5 text-[#f5d97a]" />}
                  </p>
                  <p className="text-[11px] text-[#aaaaaa] leading-snug">
                    Compartilha apenas sua avaliação, notas e experiência. Sua fórmula fica 100% privada.
                  </p>
                </div>
              </button>
            </div>

            {compartilharFormula ? (
              <div className="p-3.5 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Concentração (%)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={concentracao}
                      onChange={(e) => setConcentracao(sanitizeDecimalInput(e.target.value))}
                      placeholder="25"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#161616] font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Manipulação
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
                          onClick={() => setManipulado(m.id)}
                          className={`min-h-[40px] px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            manipulado === m.id
                              ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                              : 'border-[#333333] bg-[#161616] text-[#999999]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                      Base Utilizada
                    </label>
                    <input
                      type="text"
                      autoCapitalize="words"
                      value={baseNome}
                      onChange={(e) => onTitleCaseChange(e, setBaseNome)}
                      placeholder="Ex.: Base Clean - Nickson"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg border border-[#3a3a3a] bg-[#161616] text-xs text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                    Detalhes da Base / Aditivos (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={baseDetalhes}
                    onChange={(e) => setBaseDetalhes(e.target.value)}
                    placeholder="Ex.: 92% Álcool 96 GL · 4% Água · 2% Iso-e Super · 1% Ambroxan"
                    className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#161616] text-xs text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-[#c9a227]/35 bg-[#c9a227]/8 flex items-center gap-2.5 text-xs text-[#f5d97a]">
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>
                  Sua concentração, base e proporções não serão enviadas para a comunidade.
                </span>
              </div>
            )}
          </div>

          {/* 4. Nome de exibição */}
          <div className="space-y-2.5 pt-3 border-t border-[#2c2c2c]">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              4. Identificação no Estudo
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAnonimo(false)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  !anonimo
                    ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                    : 'border-[#333333] bg-[#111111] text-[#aaaaaa]'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Exibir nome ({formatAutorComunidade(autorNome, uid, false)})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAnonimo(true)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  anonimo
                    ? 'border-[#c9a227] bg-[#c9a227]/15 text-[#f5d97a]'
                    : 'border-[#333333] bg-[#111111] text-[#aaaaaa]'
                }`}
              >
                <UserX className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  Anônimo ({formatAutorComunidade(autorNome, uid, true)})
                </span>
              </button>
            </div>
            <p className="text-[11px] text-[#888888]">
              Será publicado como: <strong className="text-[#eeeeee]">{autorPreview}</strong>
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-[#d4af37]/25 bg-[#121212] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#151515] text-xs font-semibold text-[#dddddd] hover:text-white cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="publicar-exp-form"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {saving ? (
              <>
                <FlaskConical className="w-4 h-4 animate-pulse" />
                Salvando...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {activeEditingRelato ? 'Atualizar Experiência' : 'Publicar na Comunidade'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
