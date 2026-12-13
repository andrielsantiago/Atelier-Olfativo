import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Droplets,
  ExternalLink,
  FlaskConical,
  Globe,
  Link2Off,
  MessageCircle,
  Package,
  Sparkles,
  Store,
  User,
} from 'lucide-react';
import { getSharedFichaByToken } from '../lib/atelierFirestore';
import {
  calcularDataFinalMac,
  calcularDiasMac,
  formatPtBrDateUTC,
  safeExternalUrl,
} from '../lib/costEngine';
import { SharedFichaRecord } from '../types/atelier';

interface SharedFichaViewProps {
  shareToken: string;
  onExitShare: () => void;
}

function buildWhatsappHref(digits: string): string {
  const clean = digits.replace(/\D/g, '');
  if (!clean) return '';
  return `https://wa.me/${clean.startsWith('55') ? clean : `55${clean}`}`;
}

export const SharedFichaView: React.FC<SharedFichaViewProps> = ({
  shareToken,
  onExitShare,
}) => {
  const [loading, setLoading] = useState(true);
  const [ficha, setFicha] = useState<SharedFichaRecord | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    getSharedFichaByToken(shareToken)
      .then((res) => {
        if (!active) return;
        setFicha(res);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setFicha(null);
        setErrorMsg('Não foi possível carregar esta ficha compartilhada.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareToken]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] text-[#f5d97a] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-[3px] border-[#d4af37]/30 border-t-[#c9a227] animate-spin mx-auto" />
          <p className="font-serif text-2xl font-bold">MaceraPro</p>
          <p className="text-xs text-[#888888]">Carregando ficha compartilhada...</p>
        </div>
      </div>
    );
  }

  if (!ficha || errorMsg) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex items-center justify-center p-5">
        <div className="max-w-md w-full p-7 rounded-2xl border border-[#c94a4a]/60 bg-[#151515] text-center space-y-4">
          <div className="w-12 h-12 rounded-full border border-[#c94a4a]/50 bg-[#c94a4a]/10 flex items-center justify-center mx-auto">
            <Link2Off className="w-6 h-6 text-[#ff6b6b]" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#ff6b6b] font-bold">
            Link Indisponível
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a]">
            Esta ficha não está mais disponível
          </h1>
          <p className="text-xs text-[#bbbbbb] leading-relaxed">
            {errorMsg ||
              'Este link compartilhado foi revogado pelo autor, o lote foi excluído ou o endereço informado não é válido.'}
          </p>
          <button
            type="button"
            onClick={onExitShare}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center justify-center gap-2 transition-all duration-150 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Acessar o MaceraPro
          </button>
        </div>
      </div>
    );
  }

  const calc = calcularDiasMac(ficha.dataInicio, ficha.diasTotais);
  const dataFinal = calcularDataFinalMac(ficha.dataInicio, ficha.diasTotais);
  const generoLabel =
    ficha.genero === 'feminino'
      ? 'Feminino'
      : ficha.genero === 'masculino'
        ? 'Masculino'
        : 'Compartilhado';

  const autorDisplay = ficha.autorNome || 'Perfumista do MaceraPro';
  const directEssenceUrl =
    ficha.tipoOnde === 'site' ? safeExternalUrl(ficha.linkSite) : '';
  const directEssenceWa =
    ficha.tipoOnde === 'vendedor'
      ? buildWhatsappHref(ficha.whatsappVendedor)
      : '';
  const hasDirectEssenceContact = Boolean(
    directEssenceUrl || directEssenceWa || (ficha.tipoOnde === 'vendedor' && ficha.nomeVendedor)
  );

  // Deduplicate direct essence contact from purchased essence entries if identical
  const extraFontes = (ficha.fornecedoresInsumos || []).filter((src) => {
    if (
      src.categoria === 'Essência' &&
      hasDirectEssenceContact &&
      ((directEssenceUrl && src.link === directEssenceUrl) ||
        (directEssenceWa && buildWhatsappHref(src.whatsapp) === directEssenceWa))
    ) {
      return false;
    }
    return Boolean(src.item && (src.fornecedor || src.link || src.whatsapp));
  });

  const essenceFontes = extraFontes.filter((s) => s.categoria === 'Essência');
  const insumoFontes = extraFontes.filter((s) => s.categoria !== 'Essência');
  const hasAnySourcingBlock =
    hasDirectEssenceContact ||
    essenceFontes.length > 0 ||
    insumoFontes.length > 0;

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex flex-col">
      <header className="border-b border-[#d4af37]/25 bg-[#111111]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-5 h-5 text-[#c9a227]" />
            <span className="font-serif text-xl font-bold text-[#f5d97a]">
              MaceraPro
            </span>
          </div>
          <button
            type="button"
            onClick={onExitShare}
            className="px-4 py-2 rounded-xl border border-[#c9a227]/60 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Ir para o MaceraPro
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="p-5 sm:p-6 rounded-2xl border border-[#c9a227]/60 bg-[#151515] space-y-5">
          {/* Author Banner at Top */}
          <div className="px-3.5 py-2.5 rounded-xl border border-[#c9a227]/40 bg-[#c9a227]/10 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#c9a227]/20 border border-[#c9a227]/50 flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5 text-[#f5d97a]" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-[0.12em] text-[#c9a227] font-bold block leading-none">
                  Autor da Ficha
                </span>
                <p className="text-sm font-bold text-[#f5d97a] truncate mt-0.5">
                  Ficha de {autorDisplay}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#bbbbbb]">
              Somente Leitura
            </span>
          </div>

          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2a2a2a] pb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#c9a227] font-bold">
                Ficha Técnica Compartilhada
                {ficha.numeroLote ? ` · ${ficha.numeroLote}` : ''}
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a] mt-1">
                Inspirado em &ldquo;{ficha.insp}&rdquo;
              </h1>
              <p className="text-xs text-[#bbbbbb] mt-1">
                {generoLabel} · {ficha.concentracao}% ·{' '}
                {ficha.manipulado === 'peso'
                  ? 'Manipulado por peso'
                  : 'Manipulado por volume'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ficha.resultado === 'aprovado' && (
                <span className="px-3 py-1 rounded-full border border-[#25D366]/60 bg-[#25D366]/12 text-[11px] font-extrabold uppercase tracking-wider text-[#25D366] whitespace-nowrap">
                  ✅ Aprovado
                </span>
              )}
              {ficha.resultado === 'reprovado' && (
                <span className="px-3 py-1 rounded-full border border-[#c94a4a]/60 bg-[#c94a4a]/15 text-[11px] font-extrabold uppercase tracking-wider text-[#ff6b6b] whitespace-nowrap">
                  ❌ Reprovado
                </span>
              )}
              <span
                className={`px-3 py-1 rounded-full border text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap ${
                  ficha.arquivadoHistorico || calc.pronto
                    ? 'border-[#25D366] bg-[#25D366]/15 text-[#25D366]'
                    : 'border-[#ff9800] bg-[#ff9800]/15 text-[#ff9800]'
                }`}
              >
                {ficha.arquivadoHistorico ? '✅ Concluído' : '⏳ Em maceração'}
              </span>
            </div>
          </div>

          {/* 2x2 Timeline Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
              <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                Início
              </span>
              <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                {formatPtBrDateUTC(ficha.dataInicio)}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
              <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                Data Final
              </span>
              <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                {dataFinal.formatted}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
              <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                {ficha.arquivadoHistorico ? 'Macerado' : 'Decorridos'}
              </span>
              <span className="font-serif text-base font-extrabold text-[#f5d97a] tabular-nums block mt-1">
                {ficha.arquivadoHistorico
                  ? `${ficha.diasMaceradosFinal ?? calc.decorridos}d`
                  : `${calc.decorridos}d`}
              </span>
            </div>
            <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] text-center">
              <span className="text-[10px] uppercase tracking-wider text-[#888888] block font-bold">
                Meta
              </span>
              <span className="font-serif text-base font-extrabold text-[#25D366] tabular-nums block mt-1">
                {ficha.diasTotais}d
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-3 rounded-full bg-[#111111] border border-[#2a2a2a] overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  ficha.arquivadoHistorico || calc.pronto
                    ? 'bg-gradient-to-r from-[#25D366] to-[#4caf50]'
                    : 'bg-gradient-to-r from-[#ff9800] to-[#ffc107]'
                }`}
                style={{
                  width: `${ficha.arquivadoHistorico ? 100 : Math.max(calc.pct, calc.decorridos > 0 ? 4 : 0)}%`,
                }}
              />
            </div>
            <p className="text-xs text-[#999999] text-center tabular-nums">
              {ficha.arquivadoHistorico
                ? `Concluído após ${ficha.diasMaceradosFinal ?? calc.decorridos} dias.`
                : `${calc.decorridos} de ${ficha.diasTotais} dias (${calc.pct}%)`}
            </p>
          </div>

          {/* Relevant Formula Details (No produced quantity, no bottles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Essência &amp; Concentração
              </p>
              {ficha.essenciaNome && (
                <p className="text-sm font-bold text-white">{ficha.essenciaNome}</p>
              )}
              <p className="text-xs text-[#dddddd]">
                Casa da Essência: <strong>{ficha.casaEssencia || 'Não informada'}</strong>
              </p>
              <p className="text-xs text-[#dddddd] font-mono tabular-nums">
                Concentração: <strong className="text-[#f5d97a]">{ficha.concentracao}%</strong>
              </p>
              <p className="text-xs text-[#aaaaaa]">
                Manipulação:{' '}
                <strong className="text-[#eeeeee]">
                  {ficha.manipulado === 'peso' ? 'Por peso (g)' : 'Por volume (ml)'}
                </strong>
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Base Utilizada &amp; Fórmula
              </p>
              <p className="text-sm font-bold text-white">
                {ficha.baseNome || ficha.baseId}
              </p>
              <p className="text-xs text-[#bbbbbb] whitespace-pre-line leading-relaxed font-mono">
                {ficha.baseDetalhes || 'Sem detalhes da fórmula.'}
              </p>
            </div>
          </div>

          {/* Organized Sourcing Section: Essence & Supplies Links / Vendors */}
          {hasAnySourcingBlock && (
            <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-[#111111] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold inline-flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5" />
                  Onde Adquirir · Essência &amp; Insumos
                </p>
              </div>

              <div className="space-y-2.5">
                {/* Direct Essence Source from Maceracao */}
                {hasDirectEssenceContact && (
                  <div className="p-3.5 rounded-xl border border-[#c9a227]/35 bg-[#151515] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#c9a227]/50 bg-[#c9a227]/12 text-[10px] font-bold uppercase tracking-wider text-[#f5d97a]">
                          <Droplets className="w-3 h-3" />
                          Essência
                        </span>
                        <span className="text-sm font-bold text-white truncate">
                          {ficha.essenciaNome || ficha.insp}
                        </span>
                      </div>
                      <p className="text-xs text-[#bbbbbb]">
                        {ficha.casaEssencia
                          ? `Casa: ${ficha.casaEssencia}`
                          : 'Fornecedor da essência'}
                        {ficha.tipoOnde === 'vendedor' && ficha.nomeVendedor
                          ? ` · Vendedor(a): ${ficha.nomeVendedor}`
                          : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {directEssenceUrl && (
                        <a
                          href={directEssenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-lg border border-[#4a90e2]/65 bg-[#4a90e2]/15 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Acessar Site</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {directEssenceWa && (
                        <a
                          href={directEssenceWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-lg border border-[#25D366]/65 bg-[#25D366]/15 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Purchased Essence & Supplies */}
                {[...essenceFontes, ...insumoFontes].map((src, idx) => {
                  const isEss = src.categoria === 'Essência';
                  const srcUrl = safeExternalUrl(src.link);
                  const srcWa = buildWhatsappHref(src.whatsapp);
                  return (
                    <div
                      key={`${src.categoria}_${src.item}_${idx}`}
                      className="p-3.5 rounded-xl border border-[#2c2c2c] bg-[#151515] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${
                              isEss
                                ? 'border-[#c9a227]/50 bg-[#c9a227]/12 text-[#f5d97a]'
                                : 'border-[#4a90e2]/45 bg-[#4a90e2]/12 text-[#7bb4f5]'
                            }`}
                          >
                            {isEss ? (
                              <Droplets className="w-3 h-3" />
                            ) : (
                              <Package className="w-3 h-3" />
                            )}
                            {src.categoria}
                          </span>
                          <span className="text-sm font-bold text-white truncate">
                            {src.item}
                          </span>
                        </div>
                        {src.fornecedor && (
                          <p className="text-xs text-[#bbbbbb]">
                            Loja / Vendedor:{' '}
                            <strong className="text-[#eeeeee]">{src.fornecedor}</strong>
                          </p>
                        )}
                      </div>

                      {(srcUrl || srcWa) && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {srcUrl && (
                            <a
                              href={srcUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg border border-[#4a90e2]/65 bg-[#4a90e2]/15 text-xs font-semibold text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Globe className="w-3.5 h-3.5" />
                              <span>Site</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {srcWa && (
                            <a
                              href={srcWa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg border border-[#25D366]/65 bg-[#25D366]/15 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes & Evaluation */}
          {(ficha.notasOlfativas.length > 0 || ficha.notaMedia > 0 || ficha.feedback) && (
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-3">
              {ficha.notasOlfativas.length > 0 && (
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold mb-1">
                    Notas Olfativas
                  </p>
                  <p className="text-xs text-[#eeeeee]">
                    {ficha.notasOlfativas.join(' · ')}
                  </p>
                </div>
              )}
              {ficha.notaMedia > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#262626] text-xs font-mono">
                  <div>
                    <span className="text-[#888888]">Similaridade: </span>
                    <strong>{ficha.notaSimilaridade}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#888888]">Projeção: </span>
                    <strong>{ficha.notaProjecao}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#888888]">Fixação: </span>
                    <strong>{ficha.notaFixacao}/10</strong>
                  </div>
                  <div className="inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-[#c9a227]" />
                    <span className="text-[#888888]">Média: </span>
                    <strong className="text-[#f5d97a]">
                      {ficha.notaMedia.toFixed(1)}/10
                    </strong>
                  </div>
                </div>
              )}
              {ficha.feedback && (
                <p className="text-xs text-[#cccccc] pt-2 border-t border-[#262626] whitespace-pre-line">
                  {ficha.feedback}
                </p>
              )}
            </div>
          )}

          {/* Read-only Diary */}
          {ficha.diario.length > 0 && (
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-3">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Diário de Maceração ({ficha.diario.length})
              </p>
              <div className="space-y-2">
                {ficha.diario.map((entry, idx) => {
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
                      className="p-3 rounded-lg border border-[#2a2a2a] bg-[#0b0b0b] space-y-1"
                    >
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
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
