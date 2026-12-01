import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  calcularCustoPerfumeCatalogo,
  calcularDataFinalMac,
  calcularDiasMac,
  construirIndiceItensInsumo,
  formatCurrency,
  formatMlCost,
  formatPtBrDateUTC,
  formatVolumeMl,
  fraseSituacaoMac,
  gerarTextoFichaMac,
  safeExternalUrl,
} from '../lib/costEngine';
import {
  concludeMaceracao,
  reopenMaceracao,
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
  compras: InsumoCompra[];
  costConfig: CostProductionConfig;
  onClose: () => void;
  onEdit: (record: MaceracaoRecord) => void;
  onDuplicate: (record: MaceracaoRecord) => void;
}

export const MaceracaoFichaModal: React.FC<MaceracaoFichaModalProps> = ({
  record,
  uid,
  compras,
  costConfig,
  onClose,
  onEdit,
  onDuplicate,
}) => {
  const [diarioTitulo, setDiarioTitulo] = useState('');
  const [diarioTexto, setDiarioTexto] = useState('');
  const [savingDiario, setSavingDiario] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDeleteEntryIdx, setConfirmDeleteEntryIdx] = useState<number | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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
  const tams: TamanhoML[] =
    record.tamanhosCatalogo.length > 0 ? record.tamanhosCatalogo : [30, 50, 100];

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

  const handleAddDiario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!diarioTexto.trim()) return;
    setActionError(null);
    setSavingDiario(true);
    const tituloFinal =
      diarioTitulo.trim() || `Dia ${calc.decorridos} de maceração`;
    const newEntry: DiarioMacEntry = {
      titulo: tituloFinal,
      texto: diarioTexto.trim(),
      data: new Date().toISOString(),
    };
    try {
      await updateMaceracaoDiario(uid, record.id, [newEntry, ...(record.diario || [])]);
      setDiarioTitulo('');
      setDiarioTexto('');
    } catch (err: any) {
      setActionError(err?.message || 'Erro ao registrar anotação no diário.');
    } finally {
      setSavingDiario(false);
    }
  };

  const handleDeleteDiario = async (idx: number) => {
    setActionError(null);
    setSavingDiario(true);
    try {
      const next = (record.diario || []).filter((_, i) => i !== idx);
      await updateMaceracaoDiario(uid, record.id, next);
      setConfirmDeleteEntryIdx(null);
    } catch (err: any) {
      setActionError(err?.message || 'Erro ao excluir anotação.');
    } finally {
      setSavingDiario(false);
    }
  };

  const handleConcludeOrReopen = async () => {
    setActionError(null);
    setStatusBusy(true);
    try {
      if (record.arquivadoHistorico) {
        await reopenMaceracao(uid, record.id);
      } else {
        await concludeMaceracao(uid, record.id, calc.decorridos);
      }
      onClose();
    } catch (err: any) {
      setActionError(err?.message || 'Erro ao atualizar status do lote.');
    } finally {
      setStatusBusy(false);
    }
  };

  const externalSite = safeExternalUrl(record.linkSite);
  const cleanWhatsapp = record.whatsappVendedor.replace(/\D/g, '');

  return (
    <div className="fixed inset-0 z-50 bg-[#171412]/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#FAF7F2] border border-[#E4D8C5] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#E4D8C5] bg-[#F2ECE1]/70 flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#6E5A49]">
              {record.numeroLote || 'LOTE'} · Inspirado em {record.insp}
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171412] mt-0.5">
              {record.nome}
            </h2>
            <p className="text-xs text-[#5C4332] mt-1">
              {record.genero} · {record.concentracao}% ·{' '}
              {record.manipulado === 'peso' ? 'Manipulado por peso' : 'Manipulado por volume'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#D8CBB8] text-[#5C4332] hover:bg-white cursor-pointer"
            aria-label="Fechar ficha"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-6">
          {actionError && (
            <div className="p-3 rounded-lg border border-[#9E3B33]/40 bg-[#9E3B33]/5 text-xs text-[#7A2720]">
              {actionError}
            </div>
          )}

          {/* Progress & Situation */}
          <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#171412]">{situacao}</span>
              <span className="font-mono text-xs text-[#6E5A49]">
                Início {formatPtBrDateUTC(record.dataInicio)} · Previsão {dataFinal.formatted}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#F2ECE1] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  record.arquivadoHistorico || calc.pronto ? 'bg-[#3F6A47]' : 'bg-[#B08D57]'
                }`}
                style={{ width: `${record.arquivadoHistorico ? 100 : calc.pct}%` }}
              />
            </div>
          </div>

          {/* Formula & Supplier */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5A49] font-medium">
                Essência & Fornecedor
              </p>
              <p className="text-sm font-medium text-[#171412]">
                {record.essenciaNome || record.nome}
              </p>
              <p className="text-xs text-[#5C4332]">
                Casa: {record.casaEssencia || 'Não informada'} · Custo:{' '}
                <span className="font-mono">
                  {custoRes ? formatMlCost(custoRes.essenciaMl) : '—'}
                </span>
              </p>
              {record.tipoOnde === 'site' && externalSite && (
                <a
                  href={externalSite}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#B08D57] hover:underline"
                >
                  <span>Abrir site do fornecedor</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {record.tipoOnde === 'vendedor' && (record.nomeVendedor || cleanWhatsapp) && (
                <div className="text-xs text-[#5C4332] flex flex-wrap items-center gap-2">
                  {record.nomeVendedor && <span>Vendedor: {record.nomeVendedor}</span>}
                  {cleanWhatsapp && (
                    <a
                      href={`https://wa.me/${cleanWhatsapp.startsWith('55') ? cleanWhatsapp : `55${cleanWhatsapp}`}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#3F6A47] hover:underline font-medium"
                    >
                      WhatsApp ↗
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-2">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5A49] font-medium">
                Base & Rendimento do Lote
              </p>
              <p className="text-sm font-medium text-[#171412]">
                {record.baseNome || record.baseId}
              </p>
              <p className="text-xs text-[#5C4332] whitespace-pre-line leading-relaxed">
                {record.baseDetalhes || 'Sem detalhes da fórmula.'}
              </p>
              {custoRes?.custoLote && (
                <div className="pt-2 border-t border-[#E4D8C5] text-xs font-mono text-[#171412]">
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
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5A49] font-medium">
                  Custo Detalhado por Frasco
                </p>
                {custoRes.sobraRateadaAtiva && (
                  <span className="text-[11px] font-mono text-[#5C4332]">
                    Sobra de {formatVolumeMl(custoRes.sobraMl)}ml rateada nos frascos
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {tams.map((tam) => {
                  const b = custoRes.tamanhos[tam];
                  const qtd = record.frascosLote?.[String(tam) as '30' | '50' | '100'] || 0;
                  return (
                    <div
                      key={tam}
                      className="p-3 rounded-lg border border-[#E4D8C5] bg-[#FAF7F2] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#171412]">
                          {tam}ml {qtd > 0 ? `(${qtd} un)` : ''}
                        </span>
                        <span className="font-mono font-semibold text-[#171412]">
                          {formatCurrency(b.total)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6E5A49] space-y-0.5 font-mono">
                        <div className="flex justify-between">
                          <span>Essência ({formatVolumeMl(b.volEss)}ml)</span>
                          <span>{formatCurrency(b.custoEss)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Base ({formatVolumeMl(b.volBase)}ml)</span>
                          <span>{formatCurrency(b.custoBase)}</span>
                        </div>
                        {b.custoRateioSobra > 0 && (
                          <div className="flex justify-between text-[#8C6239]">
                            <span>Rateio sobra</span>
                            <span>{formatCurrency(b.custoRateioSobra)}</span>
                          </div>
                        )}
                        <div className="flex justify-between">
                          <span>Frasco + Embalagens</span>
                          <span>{formatCurrency(b.custoEmbalagem)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes & Evaluation */}
          {(record.notasOlfativas.length > 0 || record.notaMedia > 0 || record.feedback) && (
            <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-3">
              {record.notasOlfativas.length > 0 && (
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[#6E5A49] font-medium mb-1">
                    Notas Olfativas
                  </p>
                  <p className="text-xs text-[#171412]">
                    {record.notasOlfativas.join(' · ')}
                  </p>
                </div>
              )}
              {record.notaMedia > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-[#E4D8C5] text-xs font-mono">
                  <div>
                    <span className="text-[#6E5A49]">Similaridade: </span>
                    <strong>{record.notaSimilaridade}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#6E5A49]">Projeção: </span>
                    <strong>{record.notaProjecao}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#6E5A49]">Fixação: </span>
                    <strong>{record.notaFixacao}/10</strong>
                  </div>
                  <div>
                    <span className="text-[#6E5A49]">Média: </span>
                    <strong className="text-[#B08D57]">{record.notaMedia.toFixed(1)}/10</strong>
                  </div>
                </div>
              )}
              {record.feedback && (
                <p className="text-xs text-[#5C4332] pt-2 border-t border-[#E4D8C5] whitespace-pre-line">
                  {record.feedback}
                </p>
              )}
            </div>
          )}

          {/* Diário de Maceração */}
          <div className="p-4 rounded-xl border border-[#E4D8C5] bg-white space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5C4332]">
              Diário de Maceração ({(record.diario || []).length})
            </h3>

            <form onSubmit={handleAddDiario} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={diarioTitulo}
                  onChange={(e) => setDiarioTitulo(e.target.value)}
                  placeholder={`Dia ${calc.decorridos} de maceração`}
                  className="sm:col-span-4 px-3 py-2 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                />
                <input
                  type="text"
                  value={diarioTexto}
                  onChange={(e) => setDiarioTexto(e.target.value)}
                  placeholder="Registre evolução de cor, aroma, testes na pele..."
                  className="sm:col-span-6 px-3 py-2 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                />
                <button
                  type="submit"
                  disabled={savingDiario || !diarioTexto.trim()}
                  className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] disabled:opacity-50 inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Registrar
                </button>
              </div>
            </form>

            {(record.diario || []).length === 0 ? (
              <p className="text-xs text-[#8C7A68]">
                Nenhuma anotação registrada ainda para este lote.
              </p>
            ) : (
              <div className="space-y-2">
                {(record.diario || []).map((entry, idx) => (
                  <div
                    key={`${entry.data}_${idx}`}
                    className="p-3 rounded-lg border border-[#E4D8C5] bg-[#FAF7F2] flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-[#171412]">
                        {entry.titulo}{' '}
                        <span className="font-mono font-normal text-[#8C7A68] ml-1">
                          {formatPtBrDateUTC(entry.data)}
                        </span>
                      </p>
                      <p className="text-xs text-[#5C4332]">{entry.texto}</p>
                    </div>
                    {confirmDeleteEntryIdx === idx ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDeleteDiario(idx)}
                          disabled={savingDiario}
                          className="px-2 py-1 rounded bg-[#9E3B33] text-white text-[11px] cursor-pointer"
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEntryIdx(null)}
                          className="px-2 py-1 rounded border border-[#D8CBB8] text-[11px] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteEntryIdx(idx)}
                        className="p-1 text-[#8C7A68] hover:text-[#9E3B33] cursor-pointer"
                        aria-label="Excluir anotação"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#E4D8C5] bg-[#F2ECE1]/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyFicha}
              className="px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#171412] hover:bg-[#FAF7F2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Ficha Copiada!' : 'Copiar Ficha'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDuplicate(record);
              }}
              className="px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#171412] hover:bg-[#FAF7F2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              Duplicar Lote
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(record);
              }}
              className="px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#171412] hover:bg-[#FAF7F2] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Editar
            </button>
          </div>

          <button
            type="button"
            onClick={handleConcludeOrReopen}
            disabled={statusBusy}
            className="px-4 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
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
