import React, { useEffect, useState } from 'react';
import { ArrowLeft, FlaskConical, Link2Off, Sparkles } from 'lucide-react';
import { getSharedFichaByToken } from '../lib/atelierFirestore';
import {
  calcularDataFinalMac,
  calcularDiasMac,
  formatPtBrDateUTC,
  formatVolumeMl,
} from '../lib/costEngine';
import { SharedFichaRecord } from '../types/atelier';

interface SharedFichaViewProps {
  shareToken: string;
  onExitShare: () => void;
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
          <p className="font-serif text-2xl font-bold">Bancada Olfativa</p>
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
            Acessar a Bancada Olfativa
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
  const loteVolEstimado =
    Number(ficha.concentracao) > 0 && ficha.essenciaLoteMl > 0
      ? ficha.essenciaLoteMl / (Number(ficha.concentracao) / 100)
      : 0;

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex flex-col">
      <header className="border-b border-[#d4af37]/25 bg-[#111111]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FlaskConical className="w-5 h-5 text-[#c9a227]" />
            <span className="font-serif text-xl font-bold text-[#f5d97a]">
              Bancada Olfativa
            </span>
          </div>
          <button
            type="button"
            onClick={onExitShare}
            className="px-4 py-2 rounded-xl border border-[#c9a227]/60 bg-[#c9a227]/12 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center gap-1.5 cursor-pointer transition-all duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Ir para minha Bancada
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-7 space-y-5">
        <div className="p-5 sm:p-6 rounded-2xl border border-[#c9a227]/60 bg-[#151515] space-y-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2a2a2a] pb-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#c9a227] font-bold">
                Ficha Técnica Compartilhada · Somente Leitura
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

          {/* Formula Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Essência & Proporções
              </p>
              <p className="text-xs text-[#dddddd]">
                Casa da Essência: <strong>{ficha.casaEssencia || 'Não informada'}</strong>
              </p>
              <p className="text-xs text-[#dddddd] font-mono tabular-nums">
                Concentração: <strong>{ficha.concentracao}%</strong> · Qtd.:{' '}
                <strong>{ficha.volumeLote}</strong>
              </p>
              {loteVolEstimado > 0 && (
                <p className="text-xs text-[#25D366] font-mono tabular-nums">
                  Rendimento estimado: {formatVolumeMl(loteVolEstimado)}ml
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#c9a227] font-bold">
                Base Utilizada & Fórmula
              </p>
              <p className="text-sm font-bold text-white">
                {ficha.baseNome || ficha.baseId}
              </p>
              <p className="text-xs text-[#bbbbbb] whitespace-pre-line leading-relaxed font-mono">
                {ficha.baseDetalhes || 'Sem detalhes da fórmula.'}
              </p>
            </div>
          </div>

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
                {ficha.diario.map((entry, idx) => (
                  <div
                    key={`${entry.data}_${idx}`}
                    className="p-3 rounded-lg border border-[#2a2a2a] bg-[#0b0b0b] space-y-0.5"
                  >
                    <p className="text-xs font-bold text-[#f5d97a]">
                      {entry.titulo}{' '}
                      <span className="font-mono font-normal text-[#888888] ml-1">
                        {formatPtBrDateUTC(entry.data)}
                      </span>
                    </p>
                    <p className="text-xs text-[#cccccc]">{entry.texto}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
