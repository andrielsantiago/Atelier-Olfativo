import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  CARTAO_BANCOS,
  CATEGORIAS_INSUMO_ITEM,
  NOMES_INSUMO_SUGERIDOS,
  formatCurrency,
  formatMlCost,
  normalizarItensCompra,
  parseQuantidadeInsumo,
} from '../lib/costEngine';
import { saveInsumoCompra } from '../lib/atelierFirestore';
import {
  CartaoModalidade,
  FormaPagamento,
  InsumoCategoriaId,
  InsumoCompra,
  InsumoCompraItem,
} from '../types/atelier';

interface InsumoCompraModalProps {
  open: boolean;
  uid: string;
  compras: InsumoCompra[];
  editingCompra: InsumoCompra | null;
  repeatSource: InsumoCompra | null;
  onClose: () => void;
  onSaved: () => void;
}

function emptyItem(): InsumoCompraItem {
  return {
    nome: '',
    categoria: 'essencia',
    quantidade: '',
    valor: 0,
  };
}

export const InsumoCompraModal: React.FC<InsumoCompraModalProps> = ({
  open,
  uid,
  compras,
  editingCompra,
  repeatSource,
  onClose,
  onSaved,
}) => {
  const [fornecedor, setFornecedor] = useState('');
  const [dataCompra, setDataCompra] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [link, setLink] = useState('');
  const [itens, setItens] = useState<InsumoCompraItem[]>([emptyItem()]);
  const [frete, setFrete] = useState(0);
  const [desconto, setDesconto] = useState(0);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>('pix');
  const [cartaoBanco, setCartaoBanco] = useState('Nubank');
  const [cartaoModalidade, setCartaoModalidade] = useState<CartaoModalidade>('avista');
  const [parcelas, setParcelas] = useState(2);
  const [obs, setObs] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fornecedoresExistentes = useMemo(() => {
    const set = new Set<string>();
    compras.forEach((c) => {
      if (c.fornecedor.trim()) set.add(c.fornecedor.trim());
    });
    return Array.from(set).sort();
  }, [compras]);

  useEffect(() => {
    if (!open) return;
    setError(null);

    const src = editingCompra || repeatSource;
    if (src) {
      setFornecedor(src.fornecedor || '');
      setDataCompra(
        editingCompra
          ? src.dataCompra || new Date().toISOString().slice(0, 10)
          : new Date().toISOString().slice(0, 10)
      );
      setLink(src.link || '');
      setItens(normalizarItensCompra(src).map((it) => ({ ...it })));
      setFrete(Number(src.frete || 0));
      setDesconto(Number(src.desconto || 0));
      setFormaPagamento(src.formaPagamento === 'cartao' ? 'cartao' : 'pix');
      setCartaoBanco(src.cartaoBanco || 'Nubank');
      setCartaoModalidade(
        src.cartaoModalidade === 'parcelado' ? 'parcelado' : 'avista'
      );
      setParcelas(Math.max(2, Number(src.parcelas || 2)));
      setObs(src.obs || '');
      return;
    }

    setFornecedor('');
    setDataCompra(new Date().toISOString().slice(0, 10));
    setLink('');
    setItens([emptyItem()]);
    setFrete(0);
    setDesconto(0);
    setFormaPagamento('pix');
    setCartaoBanco('Nubank');
    setCartaoModalidade('avista');
    setParcelas(2);
    setObs('');
  }, [open, editingCompra, repeatSource]);

  const subtotal = useMemo(
    () => itens.reduce((s, it) => s + Number(it.valor || 0), 0),
    [itens]
  );
  const totalCompra = useMemo(
    () => Math.max(0, subtotal + Number(frete || 0) - Number(desconto || 0)),
    [subtotal, frete, desconto]
  );

  if (!open) return null;

  const handleUpdateItem = (
    idx: number,
    patch: Partial<InsumoCompraItem>
  ) => {
    setItens((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validItens = itens.filter((it) => it.nome.trim() !== '');
    if (validItens.length === 0) {
      setError('Adicione pelo menos um item com nome.');
      return;
    }

    setSaving(true);
    try {
      await saveInsumoCompra(
        uid,
        {
          fornecedor: fornecedor.trim() || 'Fornecedor não informado',
          dataCompra,
          link: link.trim(),
          itens: validItens,
          frete,
          desconto,
          subtotalItens: subtotal,
          valor: totalCompra,
          formaPagamento,
          cartaoBanco: formaPagamento === 'cartao' ? cartaoBanco : '',
          cartaoModalidade: formaPagamento === 'cartao' ? cartaoModalidade : '',
          parcelas:
            formaPagamento === 'cartao' && cartaoModalidade === 'parcelado'
              ? parcelas
              : 1,
          nome: validItens[0].nome,
          categoria: validItens[0].categoria,
          quantidade: validItens[0].quantidade,
          obs: obs.trim(),
        },
        editingCompra?.id
      );
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível salvar a compra.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#171412]/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#FAF7F2] border border-[#E4D8C5] rounded-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#E4D8C5] bg-[#F2ECE1]/70 flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E5A49] font-medium">
              {editingCompra
                ? 'Editar Compra'
                : repeatSource
                  ? 'Repetir Compra Anterior'
                  : 'Nova Nota / Compra de Insumos'}
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#171412]">
              {editingCompra ? editingCompra.fornecedor : 'Registrar Compra'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#D8CBB8] text-[#5C4332] hover:bg-white cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg border border-[#9E3B33]/40 bg-[#9E3B33]/5 text-xs text-[#7A2720]">
              {error}
            </div>
          )}

          {/* Fornecedor & Data */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs text-[#6E5A49] mb-1">Fornecedor / Loja</label>
              <input
                type="text"
                list="fornecedores-insumo-list"
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                placeholder="Ex.: Império das Essências"
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-sm text-[#171412] focus:outline-none focus:border-[#B08D57]"
              />
              <datalist id="fornecedores-insumo-list">
                {fornecedoresExistentes.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-[#6E5A49] mb-1">Data da Compra</label>
              <input
                type="date"
                value={dataCompra}
                onChange={(e) => setDataCompra(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white font-mono text-sm text-[#171412]"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs text-[#6E5A49] mb-1">
                Link do pedido (opcional)
              </label>
              <input
                type="text"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-sm text-[#171412]"
              />
            </div>
          </div>

          {/* Items list */}
          <div className="space-y-3 pt-2 border-t border-[#E4D8C5]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#5C4332]">
                Itens da Compra ({itens.length})
              </h3>
              <button
                type="button"
                onClick={() => setItens((prev) => [...prev, emptyItem()])}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#171412] hover:bg-[#F2ECE1] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar item
              </button>
            </div>

            <datalist id="nomes-insumo-sugeridos">
              {NOMES_INSUMO_SUGERIDOS.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>

            <div className="space-y-2.5">
              {itens.map((it, idx) => {
                const parsed = parseQuantidadeInsumo(it.quantidade, it.categoria);
                const custoUnit =
                  parsed && parsed.qtdBase > 0 && it.valor > 0
                    ? it.valor / parsed.qtdBase
                    : 0;

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-xl border border-[#E4D8C5] bg-white space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-[#6E5A49] mb-1">
                          Nome do Item *
                        </label>
                        <input
                          type="text"
                          list="nomes-insumo-sugeridos"
                          value={it.nome}
                          onChange={(e) => handleUpdateItem(idx, { nome: e.target.value })}
                          placeholder="Ex.: Álcool 96 GL / Essência Bleu"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#171412]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-[#6E5A49] mb-1">
                          Categoria
                        </label>
                        <select
                          value={it.categoria}
                          onChange={(e) =>
                            handleUpdateItem(idx, {
                              categoria: e.target.value as InsumoCategoriaId,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] text-xs text-[#171412] bg-[#FAF7F2]"
                        >
                          {CATEGORIAS_INSUMO_ITEM.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#6E5A49] mb-1">
                          Quantidade
                        </label>
                        <input
                          type="text"
                          value={it.quantidade}
                          onChange={(e) =>
                            handleUpdateItem(idx, { quantidade: e.target.value })
                          }
                          placeholder="100ml, 50un..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#D8CBB8] font-mono text-xs text-[#171412]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#6E5A49] mb-1">
                          Valor (R$)
                        </label>
                        <CurrencyInput
                          compact
                          value={it.valor}
                          onChange={(v) => handleUpdateItem(idx, { valor: v })}
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            setItens((prev) => prev.filter((_, i) => i !== idx))
                          }
                          disabled={itens.length <= 1}
                          className="p-2 text-[#9E3B33] hover:bg-[#9E3B33]/10 rounded-lg disabled:opacity-30 cursor-pointer"
                          aria-label="Remover item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {custoUnit > 0 && parsed && (
                      <p className="text-[11px] font-mono text-[#5C4332]">
                        Custo unitário bruto:{' '}
                        {parsed.tipo === 'unidade'
                          ? `${formatCurrency(custoUnit)}/un`
                          : formatMlCost(custoUnit)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Frete, Desconto & Pagamento */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-[#E4D8C5]">
            <div className="sm:col-span-3">
              <label className="block text-xs text-[#6E5A49] mb-1">Frete</label>
              <CurrencyInput value={frete} onChange={setFrete} />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs text-[#6E5A49] mb-1">Desconto</label>
              <CurrencyInput value={desconto} onChange={setDesconto} />
            </div>
            <div className="sm:col-span-6">
              <label className="block text-xs text-[#6E5A49] mb-1">Pagamento</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormaPagamento('pix')}
                  className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    formaPagamento === 'pix'
                      ? 'bg-[#171412] text-white border-[#171412]'
                      : 'bg-white text-[#5C4332] border-[#D8CBB8]'
                  }`}
                >
                  PIX / À vista
                </button>
                <button
                  type="button"
                  onClick={() => setFormaPagamento('cartao')}
                  className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    formaPagamento === 'cartao'
                      ? 'bg-[#171412] text-white border-[#171412]'
                      : 'bg-white text-[#5C4332] border-[#D8CBB8]'
                  }`}
                >
                  Cartão
                </button>
              </div>
            </div>
          </div>

          {formaPagamento === 'cartao' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-[#E4D8C5] bg-white">
              <div>
                <label className="block text-[11px] text-[#6E5A49] mb-1">Banco / Cartão</label>
                <select
                  value={cartaoBanco}
                  onChange={(e) => setCartaoBanco(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                >
                  {CARTAO_BANCOS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#6E5A49] mb-1">Modalidade</label>
                <select
                  value={cartaoModalidade}
                  onChange={(e) =>
                    setCartaoModalidade(
                      e.target.value === 'parcelado' ? 'parcelado' : 'avista'
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-[#D8CBB8] text-xs bg-[#FAF7F2]"
                >
                  <option value="avista">À vista</option>
                  <option value="parcelado">Parcelado</option>
                </select>
              </div>
              {cartaoModalidade === 'parcelado' && (
                <div>
                  <label className="block text-[11px] text-[#6E5A49] mb-1">Parcelas</label>
                  <select
                    value={parcelas}
                    onChange={(e) => setParcelas(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#D8CBB8] font-mono text-xs bg-[#FAF7F2]"
                  >
                    {Array.from({ length: 23 }, (_, i) => i + 2).map((p) => (
                      <option key={p} value={p}>
                        {p}x de {formatCurrency(totalCompra / p)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs text-[#6E5A49] mb-1">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Detalhes do lote, nota fiscal, validade..."
              className="w-full px-3 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs text-[#171412]"
            />
          </div>
        </form>

        {/* Footer with live receipt summary */}
        <div className="px-5 sm:px-7 py-4 border-t border-[#E4D8C5] bg-[#F2ECE1]/70 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs font-mono text-[#171412]">
            <span className="text-[#6E5A49]">Itens: {formatCurrency(subtotal)}</span>
            {frete > 0 && (
              <span className="text-[#6E5A49] ml-2">+ Frete {formatCurrency(frete)}</span>
            )}
            {desconto > 0 && (
              <span className="text-[#3F6A47] ml-2">
                - Desc. {formatCurrency(desconto)}
              </span>
            )}
            <span className="ml-3 font-semibold">
              Total: {formatCurrency(totalCompra)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#D8CBB8] bg-white text-xs font-medium text-[#5C4332] hover:bg-[#FAF7F2] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? 'Salvando...'
                : editingCompra
                  ? 'Salvar Alterações'
                  : 'Salvar Compra'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
