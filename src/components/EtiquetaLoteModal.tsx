import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { jsPDF } from 'jspdf';
import { Check, Download, Printer, Tag, X } from 'lucide-react';
import {
  calcularDataFinalMac,
  formatPtBrDateUTC,
  formatVolumeMl,
} from '../lib/costEngine';
import { notifyAppToast } from '../lib/toastBus';
import { MaceracaoRecord } from '../types/atelier';

type LabelFormat = '60x40' | '50x30' | 'a4';

interface EtiquetaLoteModalProps {
  record: MaceracaoRecord | null;
  onClose: () => void;
}

export const EtiquetaLoteModal: React.FC<EtiquetaLoteModalProps> = ({
  record,
  onClose,
}) => {
  const [formato, setFormato] = useState<LabelFormat>('60x40');
  const [copias, setCopias] = useState<number>(1);
  const [volumeEtiqueta, setVolumeEtiqueta] = useState<string>('lote');
  const [showLote, setShowLote] = useState(true);
  const [showPerfume, setShowPerfume] = useState(true);
  const [showConcBase, setShowConcBase] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showDatas, setShowDatas] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('printing-labels');
      }
    };
  }, []);

  useEffect(() => {
    if (!record) return;
    setVolumeEtiqueta('lote');
    if (formato !== 'a4') {
      setCopias(1);
    }
  }, [record?.id]);

  const labelData = useMemo(() => {
    if (!record) return null;
    const titulo = record.nome || record.essenciaNome || record.insp || 'Criação Autoral';
    const subtituloInsp =
      record.insp && record.insp.toLowerCase() !== titulo.toLowerCase()
        ? `Ref.: ${record.insp}`
        : '';
    const lote = record.numeroLote || 'LOTE';
    const baseCurta = (record.baseNome || record.baseId || '').replace('⭐ ', '');
    const concStr = record.concentracao ? `${record.concentracao}%` : '';
    const concBaseStr = [concStr, baseCurta].filter(Boolean).join(' · ');
    const dataIni = formatPtBrDateUTC(record.dataInicio);
    const dataFim = calcularDataFinalMac(record.dataInicio, record.diasTotais).formatted;

    let volTexto = '';
    if (volumeEtiqueta === 'lote') {
      if (record.essenciaLoteMl > 0 && Number(record.concentracao) > 0) {
        const total = record.essenciaLoteMl / (Number(record.concentracao) / 100);
        volTexto = `Lote ${formatVolumeMl(total)}ml`;
      } else if (record.volumeLote) {
        volTexto = record.volumeLote;
      }
    } else {
      volTexto = `${volumeEtiqueta}ml`;
    }

    return {
      titulo,
      subtituloInsp,
      lote,
      concBaseStr,
      volTexto,
      dataIni,
      dataFim,
      diasMeta: record.diasTotais || 30,
    };
  }, [record, volumeEtiqueta]);

  if (!record || !labelData) return null;

  const activeCopies = formato === 'a4' ? copias : 1;

  const handleSelectFormato = (next: LabelFormat) => {
    setFormato(next);
    if (next === 'a4' && copias === 1) {
      setCopias(8);
    } else if (next !== 'a4') {
      setCopias(1);
    }
  };

  const handlePrint = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    document.body.classList.add('printing-labels');

    const cleanup = () => {
      document.body.classList.remove('printing-labels');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    requestAnimationFrame(() => {
      window.print();
      setTimeout(cleanup, 1500);
    });
  };

  const drawLabelPdf = (
    pdf: jsPDF,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    const pad = w <= 52 ? 2.8 : 3.6;
    const innerW = w - pad * 2;
    const isSmall = w <= 52;

    pdf.setDrawColor(40, 40, 40);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(x, y, w, h, 1.5, 1.5);

    let cursorY = y + pad + 2.4;

    // Top row: Lot + Brand
    if (showLote || showVolume) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isSmall ? 7 : 8);
      pdf.setTextColor(15, 15, 15);
      const topLeft = showLote ? labelData.lote : 'MACERAPRO';
      pdf.text(topLeft.slice(0, 22), x + pad, cursorY);

      if (showVolume && labelData.volTexto) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isSmall ? 6.8 : 7.5);
        pdf.text(labelData.volTexto.slice(0, 16), x + w - pad, cursorY, {
          align: 'right',
        });
      }
      cursorY += isSmall ? 1.6 : 2.2;
      pdf.setDrawColor(190, 190, 190);
      pdf.setLineWidth(0.2);
      pdf.line(x + pad, cursorY, x + w - pad, cursorY);
      cursorY += isSmall ? 3.5 : 4.2;
    }

    // Main title + inspiration
    if (showPerfume) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isSmall ? 9.2 : 11);
      pdf.setTextColor(0, 0, 0);
      const titleLines = pdf.splitTextToSize(labelData.titulo, innerW).slice(0, 2);
      pdf.text(titleLines, x + pad, cursorY);
      cursorY += titleLines.length * (isSmall ? 3.6 : 4.3);

      if (labelData.subtituloInsp) {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(isSmall ? 6.4 : 7.4);
        pdf.setTextColor(75, 75, 75);
        const inspLines = pdf
          .splitTextToSize(labelData.subtituloInsp, innerW)
          .slice(0, 1);
        pdf.text(inspLines, x + pad, cursorY);
        cursorY += isSmall ? 3.0 : 3.6;
      }
    }

    // Concentration & Base
    if (showConcBase && labelData.concBaseStr) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(isSmall ? 6.5 : 7.5);
      pdf.setTextColor(35, 35, 35);
      const baseLines = pdf
        .splitTextToSize(labelData.concBaseStr, innerW)
        .slice(0, 2);
      pdf.text(baseLines, x + pad, cursorY);
    }

    // Footer dates pinned near bottom
    if (showDatas) {
      const footerY = y + h - pad - 0.5;
      pdf.setDrawColor(210, 210, 210);
      pdf.setLineWidth(0.2);
      pdf.line(x + pad, footerY - 3.6, x + w - pad, footerY - 3.6);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(isSmall ? 6.2 : 7);
      pdf.setTextColor(25, 25, 25);
      pdf.text(`Ini: ${labelData.dataIni}`, x + pad, footerY);
      pdf.text(
        `Pronto: ${labelData.dataFim} (${labelData.diasMeta}d)`,
        x + w - pad,
        footerY,
        { align: 'right' }
      );
    }
  };

  const handleDownloadPdf = () => {
    setDownloadingPdf(true);
    try {
      const slugNome = (record.numeroLote || record.nome || record.insp || 'lote')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-');

      if (formato === '60x40' || formato === '50x30') {
        const w = formato === '60x40' ? 60 : 50;
        const h = formato === '60x40' ? 40 : 30;
        const pdf = new jsPDF({
          orientation: 'landscape',
          unit: 'mm',
          format: [w, h],
        });
        drawLabelPdf(pdf, 1, 1, w - 2, h - 2);
        pdf.save(`etiqueta-${slugNome}-${formato}.pdf`);
      } else {
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4',
        });
        const cols = 3;
        const labelW = 60;
        const labelH = 40;
        const gapX = 5;
        const gapY = 6;
        const marginX = (210 - (cols * labelW + (cols - 1) * gapX)) / 2;
        const marginY = 14;

        for (let i = 0; i < activeCopies; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = marginX + col * (labelW + gapX);
          const y = marginY + row * (labelH + gapY);
          drawLabelPdf(pdf, x, y, labelW, labelH);
        }
        pdf.save(`etiquetas-${slugNome}-a4.pdf`);
      }
      notifyAppToast('Etiqueta em PDF baixada com sucesso!');
    } catch {
      notifyAppToast('Não foi possível gerar o PDF da etiqueta.', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const renderLabelCardHtml = (key: string, compactSize: boolean) => (
    <div
      key={key}
      className="bg-white text-black border border-neutral-800 rounded-[4px] flex flex-col justify-between box-border overflow-hidden"
      style={
        formato === '60x40'
          ? { width: '60mm', height: '40mm', padding: '3.2mm' }
          : formato === '50x30'
            ? { width: '50mm', height: '30mm', padding: '2.5mm' }
            : { width: '60mm', height: '40mm', padding: '3.2mm' }
      }
    >
      <div className="space-y-1">
        {(showLote || showVolume) && (
          <div className="flex items-center justify-between gap-1.5 border-b border-neutral-300 pb-1">
            <span
              className={`font-mono font-bold uppercase tracking-wider text-neutral-900 ${
                compactSize ? 'text-[9px]' : 'text-[10px]'
              }`}
            >
              {showLote ? labelData.lote : 'MACERAPRO'}
            </span>
            {showVolume && labelData.volTexto && (
              <span
                className={`font-mono font-bold text-neutral-900 ${
                  compactSize ? 'text-[9px]' : 'text-[10px]'
                }`}
              >
                {labelData.volTexto}
              </span>
            )}
          </div>
        )}

        {showPerfume && (
          <div>
            <p
              className={`font-bold text-black leading-tight line-clamp-2 ${
                compactSize ? 'text-[11px]' : 'text-[13px]'
              }`}
            >
              {labelData.titulo}
            </p>
            {labelData.subtituloInsp && (
              <p
                className={`italic text-neutral-700 leading-tight truncate ${
                  compactSize ? 'text-[8.5px]' : 'text-[9.5px]'
                }`}
              >
                {labelData.subtituloInsp}
              </p>
            )}
          </div>
        )}

        {showConcBase && labelData.concBaseStr && (
          <p
            className={`font-medium text-neutral-800 leading-snug line-clamp-2 ${
              compactSize ? 'text-[8.5px]' : 'text-[9.5px]'
            }`}
          >
            {labelData.concBaseStr}
          </p>
        )}
      </div>

      {showDatas && (
        <div
          className={`flex items-center justify-between gap-1 border-t border-neutral-300 pt-1 font-mono font-semibold text-neutral-900 ${
            compactSize ? 'text-[8px]' : 'text-[9px]'
          }`}
        >
          <span>Início {labelData.dataIni}</span>
          <span>
            Pronto {labelData.dataFim} ({labelData.diasMeta}d)
          </span>
        </div>
      )}
    </div>
  );

  const printPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div className="hidden print-labels-sheet">
            {formato === 'a4' ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 60mm)',
                  gap: '5mm',
                  padding: '10mm',
                  justifyContent: 'center',
                }}
              >
                {Array.from({ length: activeCopies }).map((_, idx) =>
                  renderLabelCardHtml(`print-a4-${idx}`, false)
                )}
              </div>
            ) : (
              <div style={{ padding: '2mm' }}>
                {renderLabelCardHtml('print-thermal', formato === '50x30')}
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="etiqueta-lote-title"
        className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto no-print"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="bg-[#1a1a1a] border border-[#c9a227] rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden text-[#eeeeee]">
          {/* Header */}
          <div className="px-5 py-4 border-b border-[#d4af37]/25 bg-[#151515] flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#c9a227] font-semibold inline-flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5" />
                Etiqueta Rápida do Frasco
              </p>
              <h2
                id="etiqueta-lote-title"
                className="font-serif text-xl sm:text-2xl font-bold text-[#f5d97a] truncate mt-0.5"
              >
                {labelData.titulo}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gerador de etiqueta"
              className="p-2 rounded-lg border border-[#3a3a3a] text-[#f5d97a] hover:bg-[#222222] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Format + Volume selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                  Tamanho / Folha
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: '60x40', label: '60×40mm' },
                      { id: '50x30', label: '50×30mm' },
                      { id: 'a4', label: 'Folha A4' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectFormato(opt.id)}
                      className={`min-h-[40px] px-2 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                        formato === opt.id
                          ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                          : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                  Volume exibido na etiqueta
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'lote', label: 'Lote' },
                      { id: '30', label: '30ml' },
                      { id: '50', label: '50ml' },
                      { id: '100', label: '100ml' },
                    ] as const
                  ).map((vol) => (
                    <button
                      key={vol.id}
                      type="button"
                      onClick={() => setVolumeEtiqueta(vol.id)}
                      className={`min-h-[40px] px-2 py-2 rounded-xl border font-mono text-xs font-semibold cursor-pointer transition-all ${
                        volumeEtiqueta === vol.id
                          ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                          : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:text-white'
                      }`}
                    >
                      {vol.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {formato === 'a4' && (
              <div className="space-y-1.5">
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                  Quantidade de etiquetas na folha A4
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 4, 8, 12].map((qtd) => (
                    <button
                      key={qtd}
                      type="button"
                      onClick={() => setCopias(qtd)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-mono text-xs font-semibold cursor-pointer ${
                        copias === qtd
                          ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a]'
                          : 'border-[#333333] bg-[#111111] text-[#aaaaaa] hover:text-white'
                      }`}
                    >
                      {qtd} {qtd === 1 ? 'cópia' : 'cópias'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggleable fields */}
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold">
                Campos da Etiqueta
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { label: 'Nº Lote', val: showLote, set: setShowLote },
                  { label: 'Perfume', val: showPerfume, set: setShowPerfume },
                  { label: '% e Base', val: showConcBase, set: setShowConcBase },
                  { label: 'Volume', val: showVolume, set: setShowVolume },
                  { label: 'Datas', val: showDatas, set: setShowDatas },
                ].map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    onClick={() => f.set((v) => !v)}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      f.val
                        ? 'border-[#25D366]/60 bg-[#25D366]/12 text-[#7ef3a8]'
                        : 'border-[#333333] bg-[#111111] text-[#888888]'
                    }`}
                  >
                    {f.val && <Check className="w-3 h-3 shrink-0" />}
                    <span>{f.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Visual Preview */}
            <div className="p-5 rounded-xl border border-[#2c2c2c] bg-[#111111] flex flex-col items-center justify-center gap-3">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#888888] font-semibold">
                Pré-visualização da Etiqueta ({formato === 'a4' ? `${activeCopies}× em A4` : formato})
              </p>
              <div className="shadow-[0_12px_32px_rgba(0,0,0,0.65)] rounded-[4px]">
                {renderLabelCardHtml('preview', formato === '50x30')}
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="px-5 py-4 border-t border-[#d4af37]/25 bg-[#151515] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs font-semibold text-[#cccccc] hover:text-white cursor-pointer"
            >
              Fechar
            </button>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="min-h-[42px] px-4 py-2.5 rounded-xl border border-[#c9a227]/70 bg-[#c9a227]/15 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? 'Gerando PDF...' : 'Baixar PDF'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="min-h-[42px] px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir Etiqueta</span>
              </button>
            </div>
          </div>
        </div>
      </div>
      {printPortal}
    </>
  );
};
