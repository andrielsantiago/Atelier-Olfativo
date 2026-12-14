import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Link2,
  Link2Off,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Tag,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  ASPECTOS_DIARIO_MAC,
  ESTAGIOS_DIARIO_MAC,
  MARCOS_DIARIO_MAC,
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularDiasMac,
  calcularPrecificacaoPerfume,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatPtBrDateUTC,
  formatTitleCase,
  formatVolumeMl,
  fraseSituacaoMac,
  gerarArquivoIcsMaceracao,
  gerarTextoFichaMac,
  gerarUrlGoogleAgendaMaceracao,
  parseDecimalInput,
  safeExternalUrl,
  sanitizeDecimalInput,
} from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import {
  buildSharedFichaUrl,
  concludeMaceracao,
  refreshSharedMaceracaoFicha,
  reopenMaceracao,
  revokeMaceracaoShare,
  shareMaceracaoFicha,
  updateMaceracaoDiario,
} from '../lib/atelierFirestore';
import {
  CostProductionConfig,
  DiarioMacEntry,
  InsumoCompra,
  MaceracaoRecord,
  TamanhoML,
} from '../types/atelier';

interface MaceracaoFichaModalProps {
  record: MaceracaoRecord | null;
  uid: string;
  autorNome?: string;
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  onClose: () => void;
  onEdit: (record: MaceracaoRecord) => void;
  onDuplicate: (record: MaceracaoRecord) => void;
  onPreviewShared?: (shareToken: string) => void;
  onOpenEtiqueta?: (record: MaceracaoRecord) => void;
  onShareCommunity?: (record: MaceracaoRecord) => void;
  isPublishedInCommunity?: boolean;
}

function formatFichaActionError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        return `${fallback} (${parsed.error}). Tente novamente em instantes.`;
      }
    } catch {
      // fallback
    }
  }
  return raw || fallback;
}

function loadPricingPrefs(storageKey: string): { lucro: string; taxa: string } {
  if (typeof window === 'undefined') return { lucro: '100', taxa: '0' };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { lucro: '100', taxa: '0' };
    const parsed = JSON.parse(raw);
    return {
      lucro: typeof parsed?.lucro === 'string' ? parsed.lucro : '100',
      taxa: typeof parsed?.taxa === 'string' ? parsed.taxa : '0',
    };
  } catch {
    return { lucro: '100', taxa: '0' };
  }
}

export const MaceracaoFichaModal: React.FC<MaceracaoFichaModalProps> = ({
  record,
  uid,
  autorNome,
  compras,
  costConfig,
  onClose,
  onEdit,
  onDuplicate,
  onPreviewShared,
  onOpenEtiqueta,
  onShareCommunity,
  isPublishedInCommunity = false,
}) => {
  const [diarioTitulo, setDiarioTitulo] = useState('');
  const [diarioTexto, setDiarioTexto] = useState('');
  const [diarioMarcoDias, setDiarioMarcoDias] = useState<number | undefined>(undefined);
  const [diarioEstagio, setDiarioEstagio] = useState('');
  const [diarioAspecto, setDiarioAspecto] = useState('');
  const [savingDiario, setSavingDiario] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareRefreshed, setShareRefreshed] = useState(false);
  const [confirmDeleteEntryIdx, setConfirmDeleteEntryIdx] = useState<number | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const pricingStorageKey = `macerapro_pricing_prefs_${uid || 'guest'}`;
  const [lucroInput, setLucroInput] = useState<string>(
    () => loadPricingPrefs(`macerapro_pricing_prefs_${uid || 'guest'}`).lucro
  );
  const [taxaInput, setTaxaInput] = useState<string>(
    () => loadPricingPrefs(`macerapro_pricing_prefs_${uid || 'guest'}`).taxa
  );

  useEffect(() => {
    const prefs = loadPricingPrefs(pricingStorageKey);
    setLucroInput(prefs.lucro);
    setTaxaInput(prefs.taxa);
  }, [pricingStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        pricingStorageKey,
        JSON.stringify({ lucro: lucroInput, taxa: taxaInput })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [pricingStorageKey, lucroInput, taxaInput]);

  const lucroDesejadoPct = useMemo(
    () => Math.max(0, parseDecimalInput(lucroInput)),
    [lucroInput]
  );
  const taxaVendaPct = useMemo(
    () => Math.max(0, Math.min(95, parseDecimalInput(taxaInput))),
    [taxaInput]
  );

  const indice = useMemo(
    () => construirIndiceItensInsumo(compras, costConfig),
    [compras, costConfig]
  );

  const custoRes = useMemo(() => {
    if (!record) return null;
    return calcularCustoPerfumeCatalogo(
      {
        baseId: record.baseId,
        ingredientesCustom: record.ingredientesCustom,
        concentracao: record.concentracao,
        essenciaInsumoKey: record.essenciaInsumoKey,
        essenciaModoCusto: record.essenciaModoCusto,
        essenciaCustoMl: record.essenciaCustoMl,
        volumeLote: record.volumeLote,
        modoCalculoLote: record.modoCalculoLote,
        essenciaLoteMl: record.essenciaLoteMl,
        frascosLote: record.frascosLote,
        absorverSobraCusto: record.absorverSobraCusto,
        tamanhosCatalogo: record.tamanhosCatalogo,
        frascosCustom: record.frascosCustom,
      },
      compras,
      costConfig,
      indice
    );
  }, [record, compras, costConfig, indice]);

  if (!record) return null;

  const calc = calcularDiasMac(record.dataInicio, record.diasTotais);
  const dataFinal = calcularDataFinalMac(record.dataInicio, record.diasTotais);
  const situacao = fraseSituacaoMac(record, calc);
  const tams: TamanhoML[] = record.tamanhosCatalogo;

  const handleCopyFicha = async () => {
    const txt = gerarTextoFichaMac(record, custoRes);
    try {
      await navigator.clipboard.writeText(txt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setActionError('Não foi possível copiar automaticamente neste navegador.');
    }
  };

  const handleDownloadIcs = () => {
    const ics = gerarArquivoIcsMaceracao(record);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (record.numeroLote || record.nome || record.insp || 'maceracao')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-');
    a.download = `lembrete-${safeName}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifyAppToast('Lembrete de calendário (.ics) baixado!');
  };

  const handleAddDiario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diarioTexto.trim()) return;
    setActionError(null);
    setSavingDiario(true);
    const tituloFinal =
      formatTitleCase(diarioTitulo) ||
      (diarioMarcoDias ? `Checkpoint ${diarioMarcoDias}d` : `Dia ${calc.decorridos} de Maceração`);
    const newEntry: DiarioMacEntry = {
      titulo: tituloFinal,
      texto: formatTitleCase(diarioTexto),
      data: new Date().toISOString(),
      ...(typeof diarioMarcoDias === 'number' ? { marcoDias: diarioMarcoDias } : {}),
      ...(diarioEstagio ? { estagio: diarioEstagio } : {}),
      ...(diarioAspecto ? { aspecto: diarioAspecto } : {}),
    };
    try {
      await updateMaceracaoDiario(
        uid,
        record.id,
        [newEntry, ...(record.diario || [])],
        record.compartilhada ? record.shareToken : undefined
      );
      setDiarioTitulo('');
      setDiarioTexto('');
      setDiarioMarcoDias(undefined);
      setDiarioEstagio('');
      setDiarioAspecto('');
      notifyAppToast('Anotação salva no diário com sucesso!');
    } catch (err: unknown) {
      setActionError(
        formatFichaActionError(err, 'Erro ao registrar anotação no diário.')
      );
    } finally {
      setSavingDiario(false);
    }
  };

  const handleDeleteDiario = async (idx: number) => {
    setActionError(null);
    setSavingDiario(true);
    try {
      const next = (record.diario || []).filter((_, i) => i !== idx);
      await updateMaceracaoDiario(
        uid,
        record.id,
        next,
        record.compartilhada ? record.shareToken : undefined
      );
      setConfirmDeleteEntryIdx(null);
      notifyAppToast('Anotação removida do diário.', 'info');
    } catch (err: unknown) {
      setActionError(formatFichaActionError(err, 'Erro ao excluir anotação.'));
    } finally {
      setSavingDiario(false);
    }
  };

  const handleConcludeOrReopen = async () => {
    setActionError(null);
    setStatusBusy(true);
    try {
      if (record.arquivadoHistorico) {
        await reopenMaceracao(
          uid,
          record.id,
          record.compartilhada ? record.shareToken : undefined
        );
        notifyAppToast('Maceração reaberta e salva com sucesso!');
      } else {
        await concludeMaceracao(
          uid,
          record.id,
          calc.decorridos,
          record.compartilhada ? record.shareToken : undefined
        );
        notifyAppToast('Maceração concluída e salva no histórico!');
      }
      onClose();
    } catch (err: unknown) {
      setActionError(formatFichaActionError(err, 'Erro ao atualizar status do lote.'));
    } finally {
      setStatusBusy(false);
    }
  };

  const shareUrl =
    record.compartilhada && record.shareToken
      ? buildSharedFichaUrl(record.shareToken)
      : '';

  const handleGenerateShare = async () => {
    setActionError(null);
    setShareBusy(true);
    try {
      const token = await shareMaceracaoFicha(uid, record, {
        autorNome,
        compras,
        costConfig,
      });
      const url = buildSharedFichaUrl(token);
      try {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2500);
      } catch {
        // Clipboard permission optional
      }
      notifyAppToast('Link compartilhável gerado e salvo!');
    } catch (err: unknown) {
      setActionError(
        formatFichaActionError(err, 'Não foi possível gerar o link da ficha.')
      );
    } finally {
      setShareBusy(false);
    }
  };

  const handleRefreshShare = async () => {
    setActionError(null);
    setShareBusy(true);
    try {
      await refreshSharedMaceracaoFicha(uid, record, {
        autorNome,
        compras,
        costConfig,
      });
      setShareRefreshed(true);
      setTimeout(() => setShareRefreshed(false), 2500);
      notifyAppToast('Ficha compartilhada atualizada e salva!');
    } catch (err: unknown) {
      setActionError(
        formatFichaActionError(err, 'Não foi possível atualizar os dados da ficha compartilhada.')
      );
    } finally {
      setShareBusy(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2200);
    } catch {
      setActionError('Não foi possível copiar o link automaticamente.');
    }
  };

  const handleRevokeShare = async () => {
    setActionError(null);
    setShareBusy(true);
    try {
      await revokeMaceracaoShare(uid, record.id, record.shareToken);
      setShareCopied(false);
      setShareRefreshed(false);
      notifyAppToast('Link compartilhado revogado.', 'info');
    } catch (err: unknown) {
      setActionError(formatFichaActionError(err, 'Não foi possível revogar o link.'));
    } finally {
      setShareBusy(false);
    }
  };

  const externalSite = safeExternalUrl(record.linkSite);
  const cleanWhatsapp = record.whatsappVendedor.replace(/\D/g, '');

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#1a1a1a] border border-[#c9a227] rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden text-[#eeeeee]">
        {/* Top bar */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#d4af37]/25 bg-[#151515] flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#c9a227]">
              {record.numeroLote || 'LOTE'} · Inspirado em {record.insp}
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a] mt-0.5">
              {record.nome || record.essenciaNome || record.insp || record.numeroLote || 'Sem nome'}
            </h2>
            <p className="text-xs text-[#bbbbbb] mt-1">
              {record.genero} · {record.concentracao}% ·{' '}
              {record.manipulado === 'peso' ? 'Manipulado por peso' : 'Manipulado por volume'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#3a3a3a] text-[#f5d97a] hover:bg-[#222222] cursor-pointer"
            aria-label="Fechar ficha"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {actionError && (
            <div className="p-3 rounded-lg border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b] break-words">
              {actionError}
            </div>
          )}

          {/* Progress & Situation */}
          <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#f5d97a]">{situacao}</span>
              <span className="font-mono text-xs text-[#aaaaaa]">
                Início {formatPtBrDateUTC(record.dataInicio)} · Previsão {dataFinal.formatted}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] overflow-hidden">
              <div
                className={`h-full transition-all rounded-full ${
                  record.arquivadoHistorico || calc.pronto
                    ? 'bg-gradient-to-r from-[#25D366] to-[#4caf50]'
                    : 'bg-gradient-to-r from-[#ff9800] to-[#ffc107]'
                }`}
                style={{ width: `${record.arquivadoHistorico ? 100 : calc.pct}%` }}
              />
            </div>
            <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#222222]">
              <span className="text-[11px] text-[#999999]">
                Agendar aviso da data final no celular:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="px-3 py-1.5 rounded-lg border border-[#c9a227]/55 bg-[#c9a227]/12 text-[11px] font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Baixar .ics
                </button>
                <a
                  href={gerarUrlGoogleAgendaMaceracao(record)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-[#4a90e2]/55 bg-[#4a90e2]/12 text-[11px] font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white inline-flex items-center gap-1.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Google Agenda
                </a>
              </div>
            </div>
          </div>

          {/* Share & Revoke Block */}
          <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold inline-flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5" />
                Compartilhar Ficha com Outros Usuários
              </p>
              {record.compartilhada && record.shareToken && (
                <span className="px-2.5 py-0.5 rounded-full border border-[#25D366]/50 bg-[#25D366]/10 text-[10px] font-bold text-[#25D366]">
                  Link ativo
                </span>
              )}
            </div>

            {record.compartilhada && record.shareToken ? (
              <div className="space-y-2.5">
                <p className="text-xs text-[#bbbbbb] leading-relaxed">
                  Link somente leitura ativo para{' '}
                  <strong className="text-[#f5d97a]">&ldquo;{record.insp}&rdquo;</strong>. Exibe seu nome, a fórmula, notas e os links/vendedores de essência e insumos — sem custos, frascos ou quantidade produzida.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onClick={(e) => (e.target as HTMLInputElement).select()}
                    className="flex-1 px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#0b0b0b] font-mono text-xs text-[#f5d97a] min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="px-4 py-2 rounded-xl bg-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {shareCopied ? 'Link Copiado!' : 'Copiar Link'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Confira a ficha técnica de "${record.insp}" no MaceraPro: ${shareUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl border border-[#25D366]/60 bg-[#25D366]/12 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 transition-all duration-150"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Enviar no WhatsApp
                  </a>
                  {onPreviewShared && (
                    <button
                      type="button"
                      onClick={() => onPreviewShared(record.shareToken!)}
                      className="px-3.5 py-2 rounded-xl border border-[#4a90e2]/60 bg-[#4a90e2]/12 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Visualizar Link
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRefreshShare}
                    disabled={shareBusy}
                    className="px-3.5 py-2 rounded-xl border border-[#c9a227]/60 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all duration-150"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {shareRefreshed ? 'Atualizado!' : 'Atualizar Ficha'}
                  </button>
                  <button
                    type="button"
                    onClick={handleRevokeShare}
                    disabled={shareBusy}
                    className="px-3.5 py-2 rounded-xl border border-[#c94a4a]/70 bg-[#c94a4a]/15 text-xs font-semibold text-[#ff6b6b] hover:bg-[#c94a4a] hover:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all duration-150"
                  >
                    <Link2Off className="w-3.5 h-3.5" />
                    {shareBusy ? 'Revogando...' : 'Revogar Link'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#999999] leading-relaxed">
                  Gere um link somente leitura com seu nome, fórmula, notas, diário e links/vendedores de essência e insumos (sem custos, frascos ou quantidades).
                </p>
                <button
                  type="button"
                  onClick={handleGenerateShare}
                  disabled={shareBusy}
                  className="px-4 py-2.5 rounded-xl border border-[#25D366]/70 bg-[#25D366]/15 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 transition-all duration-150"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  {shareBusy ? 'Gerando link...' : 'Gerar & Copiar Link'}
                </button>
              </div>
            )}

            {onShareCommunity && (
              <div className="pt-3 border-t border-[#222222] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-[11px] text-[#aaaaaa] leading-relaxed">
                  Quer ajudar outros perfumistas no <strong className="text-[#f5d97a]">Estudo da Comunidade</strong>? Publique sua experiência durante a maceração ou após finalizado (com fórmula aberta ou privada).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onShareCommunity(record);
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#c9a227]/70 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {isPublishedInCommunity ? 'Atualizar na Comunidade' : 'Publicar na Comunidade'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Formula & Supplier */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Essência & Fornecedor
              </p>
              <p className="text-sm font-bold text-white">
                {record.essenciaNome || record.nome || record.insp}
              </p>
              <p className="text-xs text-[#bbbbbb]">
                Casa: {record.casaEssencia || 'Não informada'} · Custo:{' '}
                <span className="font-mono text-[#f5d97a]">
                  {custoRes ? formatMlCost(custoRes.essenciaMl) : '—'}
                </span>
              </p>
              {record.tipoOnde === 'site' && externalSite && (
                <a
                  href={externalSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#7bb4f5] hover:underline"
                >
                  <span>Abrir site do fornecedor</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {record.tipoOnde === 'vendedor' && (record.nomeVendedor || cleanWhatsapp) && (
                <div className="text-xs text-[#bbbbbb] flex flex-wrap items-center gap-2">
                  {record.nomeVendedor && <span>Vendedor: {record.nomeVendedor}</span>}
                  {cleanWhatsapp && (
                    <a
                      href={`https://wa.me/${cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#25D366] hover:underline font-bold"
                    >
                      WhatsApp ↗
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Base & Rendimento do Lote
              </p>
              <p className="text-sm font-bold text-white">
                {record.baseNome || record.baseId}
              </p>
              <p className="text-xs text-[#bbbbbb] whitespace-pre-line leading-relaxed">
                {record.baseDetalhes || 'Sem detalhes da fórmula.'}
              </p>
              {custoRes?.custoLote && (
                <div className="pt-2 border-t border-[#262626] text-xs font-mono text-[#25D366]">
                  Total: {formatVolumeMl(custoRes.custoLote.volumeMl)}ml (
                  {formatVolumeMl(custoRes.custoLote.volEssLote)}ml ess. +{' '}
                  {formatVolumeMl(custoRes.custoLote.volBaseLote)}ml base) ·{' '}
                  {formatCurrency(custoRes.custoLote.totalLiquido)}
                </div>
              )}
            </div>
          </div>

          {/* Cost Breakdown Table */}
          {custoRes && (
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                    Custo Detalhado &amp; Preço Sugerido por Frasco
                  </p>
                  {custoRes.sobraRateadaAtiva && (
                    <span className="text-[11px] font-mono text-[#25D366] block mt-0.5">
                      Sobra de {formatVolumeMl(custoRes.sobraMl)}ml rateada nos frascos
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <label className="inline-flex items-center gap-1.5 text-[#bbbbbb]">
                    <TrendingUp className="w-3.5 h-3.5 text-[#25D366]" />
                    <span>Lucro %</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lucroInput}
                      onChange={(e) => setLucroInput(sanitizeDecimalInput(e.target.value))}
                      className="w-16 px-2 py-1 rounded-lg border border-[#3a3a3a] bg-[#0b0b0b] text-white font-mono text-xs text-right"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[#bbbbbb]">
                    <span>Taxa %</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={taxaInput}
                      onChange={(e) => setTaxaInput(sanitizeDecimalInput(e.target.value))}
                      className="w-14 px-2 py-1 rounded-lg border border-[#3a3a3a] bg-[#0b0b0b] text-white font-mono text-xs text-right"
                    />
                  </label>
                </div>
              </div>

              {tams.length === 0 ? (
                <p className="text-xs text-[#999999]">
                  Nenhum frasco vinculado a este lote ainda. Edite esta maceração para selecionar os frascos após cadastrá-los em Insumos.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {tams.map((tam) => {
                    const b = custoRes.tamanhos[tam];
                    const qtd = record.frascosLote?.[String(tam) as '30' | '50' | '100'] || 0;
                    const pricing = calcularPrecificacaoPerfume(
                      b.total,
                      lucroDesejadoPct,
                      taxaVendaPct
                    );
                    return (
                      <div
                        key={tam}
                        className="p-3 rounded-lg border border-[#d4af37]/30 bg-[#0d0d0d] space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between border-b border-dashed border-[#262626] pb-1.5">
                          <span className="font-bold text-[#f5d97a]">
                            {tam}ml {qtd > 0 ? `(${qtd} un)` : ''}
                          </span>
                          <span className="font-serif text-base font-bold text-[#25D366] tabular-nums">
                            {formatCurrency(b.total)}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#aaaaaa] space-y-0.5 font-mono tabular-nums">
                          <div className="flex justify-between">
                            <span>Essência ({formatVolumeMl(b.volEss)}ml)</span>
                            <span>{formatCurrency(b.custoEss)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Base ({formatVolumeMl(b.volBase)}ml)</span>
                            <span>{formatCurrency(b.custoBase)}</span>
                          </div>
                          {b.custoRateioSobra > 0 && (
                            <div className="flex justify-between text-[#ff9800]">
                              <span>Rateio sobra</span>
                              <span>{formatCurrency(b.custoRateioSobra)}</span>
                            </div>
                          )}
                          <div className="flex justify-between">
                            <span>Frasco + Embalagens</span>
                            <span>{formatCurrency(b.custoEmbalagem)}</span>
                          </div>
                        </div>

                        {b.total > 0 && (
                          <div className="pt-1.5 mt-1 border-t border-[#262626] space-y-0.5 text-[11px] font-mono tabular-nums">
                            <div className="flex justify-between text-[#f5d97a] font-bold">
                              <span>Preço sugerido</span>
                              <span>{formatCurrency(pricing.precoSugerido)}</span>
                            </div>
                            <div className="flex justify-between text-[#25D366]">
                              <span>Lucro líq. ({pricing.margemLiquidaPct.toFixed(0)}%)</span>
                              <span>+{formatCurrency(pricing.lucroLiquido)}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Notes & Evaluation */}
          {(record.notasOlfativas.length > 0 || record.notaMedia > 0 || record.feedback) && (
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-3">
              {record.notasOlfativas.length > 0 && (
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold mb-1">
                    Notas Olfativas
                  </p>
                  <p className="text-xs text-[#eeeeee]">
                    {record.notasOlfativas.join(' · ')}
                  </p>
                </div>
              )}
              {record.notaMedia > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#262626] text-xs font-mono">
                  <div>
                    <span className="text-[#888888]">Similaridade: </span>
                    <strong>{record.notaSimilaridade}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#888888]">Projeção: </span>
                    <strong>{record.notaProjecao}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#888888]">Fixação: </span>
                    <strong>{record.notaFixacao}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#888888]">Média: </span>
                    <strong className="text-[#f5d97a]">{record.notaMedia.toFixed(1)}/10</strong>
                  </div>
                </div>
              )}
              {record.feedback && (
                <p className="text-xs text-[#cccccc] pt-2 border-t border-[#262626] whitespace-pre-line">
                  {record.feedback}
                </p>
              )}
            </div>
          )}

          {/* Diário de Maceração */}
          <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
              Diário de Maceração ({(record.diario || []).length})
            </h3>

            <form onSubmit={handleAddDiario} className="space-y-3">
              {/* Guided Checkpoints */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#999999] mr-1">
                    Marco:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDiarioMarcoDias(undefined);
                      if (/^Checkpoint \d+d$/i.test(diarioTitulo.trim())) {
                        setDiarioTitulo('');
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      diarioMarcoDias === undefined
                        ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                        : 'border-[#333333] bg-[#0b0b0b] text-[#999999] hover:text-white'
                    }`}
                  >
                    Livre
                  </button>
                  {MARCOS_DIARIO_MAC.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDiarioMarcoDias(d);
                        if (!diarioTitulo.trim() || /^Checkpoint \d+d$/i.test(diarioTitulo.trim())) {
                          setDiarioTitulo(`Checkpoint ${d}d`);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                        diarioMarcoDias === d
                          ? 'border-[#c9a227] bg-[#c9a227] text-[#0d0d0d]'
                          : 'border-[#333333] bg-[#0b0b0b] text-[#cccccc] hover:border-[#c9a227]/60'
                      }`}
                    >
                      {d}d
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={diarioEstagio}
                    onChange={(e) => setDiarioEstagio(e.target.value)}
                    aria-label="Estágio olfativo"
                    className="px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#0b0b0b] text-xs text-white"
                  >
                    <option value="">Estágio olfativo (opcional)</option>
                    {ESTAGIOS_DIARIO_MAC.map((est) => (
                      <option key={est} value={est}>
                        {est}
                      </option>
                    ))}
                  </select>
                  <select
                    value={diarioAspecto}
                    onChange={(e) => setDiarioAspecto(e.target.value)}
                    aria-label="Aspecto visual"
                    className="px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#0b0b0b] text-xs text-white"
                  >
                    <option value="">Aspecto visual (opcional)</option>
                    {ASPECTOS_DIARIO_MAC.map((asp) => (
                      <option key={asp} value={asp}>
                        {asp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  autoCapitalize="words"
                  value={diarioTitulo}
                  onChange={(e) => onTitleCaseChange(e, setDiarioTitulo)}
                  placeholder={
                    diarioMarcoDias
                      ? `Checkpoint ${diarioMarcoDias}d`
                      : `Dia ${calc.decorridos} de maceração`
                  }
                  className="sm:col-span-4 px-3 py-2.5 rounded-lg border border-[#3a3a3a] text-xs bg-[#0b0b0b] text-white"
                />
                <input
                  type="text"
                  autoCapitalize="words"
                  value={diarioTexto}
                  onChange={(e) => onTitleCaseChange(e, setDiarioTexto)}
                  placeholder="Registre evolução de cor, aroma, testes na pele..."
                  className="sm:col-span-6 px-3 py-2.5 rounded-lg border border-[#3a3a3a] text-xs bg-[#0b0b0b] text-white"
                />
                <button
                  type="submit"
                  disabled={savingDiario || !diarioTexto.trim()}
                  className="sm:col-span-2 px-3.5 py-2.5 min-h-[40px] rounded-xl bg-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-105 disabled:opacity-50 inline-flex items-center justify-center gap-1 transition-all duration-150 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Registrar
                </button>
              </div>
            </form>

            {(record.diario || []).length === 0 ? (
              <p className="text-xs text-[#777777]">
                Nenhuma anotação registrada ainda para este lote.
              </p>
            ) : (
              <div className="space-y-2">
                {(record.diario || []).map((entry, idx) => {
                  const metaLine = [
                    typeof entry.marcoDias === 'number' ? `Marco ${entry.marcoDias}d` : '',
                    entry.estagio || '',
                    entry.aspecto || '',
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={`${entry.data}_${idx}`}
                      className="p-3 rounded-lg border border-[#2a2a2a] bg-[#0b0b0b] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-bold text-[#f5d97a]">
                          {entry.titulo}{' '}
                          <span className="font-mono font-normal text-[#888888] ml-1">
                            {formatPtBrDateUTC(entry.data)}
                          </span>
                        </p>
                        {metaLine && (
                          <p className="text-[11px] font-mono text-[#c9a227]">
                            {metaLine}
                          </p>
                        )}
                        <p className="text-xs text-[#cccccc]">{entry.texto}</p>
                      </div>
                      {confirmDeleteEntryIdx === idx ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteDiario(idx)}
                            disabled={savingDiario}
                            className="px-2 py-1 rounded bg-[#c94a4a] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Excluir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteEntryIdx(null)}
                            className="px-2 py-1 rounded border border-[#444444] text-[#cccccc] text-[11px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEntryIdx(idx)}
                          className="p-1 text-[#777777] hover:text-[#ff6b6b] cursor-pointer"
                          aria-label="Excluir anotação"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-t border-[#d4af37]/25 bg-[#151515] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyFicha}
              className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[#4a90e2] bg-[#4a90e2]/15 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Ficha Copiada!' : 'Copiar Ficha'}
            </button>
            {onOpenEtiqueta && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEtiqueta(record);
                }}
                className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[#c9a227]/65 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                Etiqueta
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onDuplicate(record);
              }}
              className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[#9c27b0] bg-[#9c27b0]/15 text-xs font-semibold text-[#ce93d8] hover:bg-[#9c27b0] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
            >
              Duplicar Lote
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(record);
              }}
              className="px-3.5 py-2 min-h-[38px] rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Editar
            </button>
          </div>

          <button
            type="button"
            onClick={handleConcludeOrReopen}
            disabled={statusBusy}
            className="w-full sm:w-auto px-4 py-2.5 min-h-[42px] rounded-xl bg-[#25D366] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(37,211,102,0.2),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-105 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-all duration-150 cursor-pointer"
          >
            {record.arquivadoHistorico ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Reabrir Maceração
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                Concluir e Mover para Histórico
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
