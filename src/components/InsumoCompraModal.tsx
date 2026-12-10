import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { CurrencyInput } from './CurrencyInput';
import {
  CARTAO_BANCOS,
  CATEGORIAS_INSUMO_ITEM,
  NOMES_INSUMO_SUGERIDOS,
  QuantidadeUnidade,
  combinarQuantidadeUnidade,
  defaultUnidadePorCategoria,
  extrairNumeroEUnidade,
  formatCurrency,
  formatTitleCase,
  formatUnitCost,
  normalizarItensCompra,
  parseQuantidadeInsumo,
  sanitizeDecimalInput,
} from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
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

interface ItemDraft extends InsumoCompraItem {
  qtdNum: string;
  qtdUnidade: QuantidadeUnidade;
}

function emptyItem(): ItemDraft {
  return {
    nome: '',
    categoria: 'essencia',
    quantidade: '',
    valor: 0,
    qtdNum: '',
    qtdUnidade: 'ml',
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
  const [canalCompra, setCanalCompra] = useState<'' | 'site' | 'whatsapp' | 'ambos'>('');
  const [link, setLink] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [itens, setItens] = useState<ItemDraft[]>([emptyItem()]);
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
      const hasLink = Boolean(src.link && src.link.trim());
      const hasWhatsapp = Boolean(src.whatsapp && src.whatsapp.trim());
      setCanalCompra(
        hasLink && hasWhatsapp
          ? 'ambos'
          : hasWhatsapp
            ? 'whatsapp'
            : hasLink
              ? 'site'
              : ''
      );
      setLink(src.link || '');
      setWhatsapp(src.whatsapp || '');
      setItens(
        normalizarItensCompra(src).map((it) => {
          const fallback = defaultUnidadePorCategoria(it.categoria);
          const { numero, unidade } = extrairNumeroEUnidade(it.quantidade, fallback);
          return {
            ...it,
            qtdNum: numero,
            qtdUnidade: unidade,
            quantidade: combinarQuantidadeUnidade(numero, unidade, true) || it.quantidade,
          };
        })
      );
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
    setCanalCompra('');
    setLink('');
    setWhatsapp('');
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

  const handleUpdateItem = (idx: number, patch: Partial<ItemDraft>) => {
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

    const normalizedItens: InsumoCompraItem[] = validItens.map((it) => ({
      nome: formatTitleCase(it.nome),
      categoria: it.categoria,
      quantidade: combinarQuantidadeUnidade(it.qtdNum, it.qtdUnidade, true),
      valor: Number(it.valor || 0),
    }));
    const cleanFornecedor = formatTitleCase(fornecedor) || 'Fornecedor Não Informado';
    const cleanObs = formatTitleCase(obs);

    setSaving(true);
    try {
      await saveInsumoCompra(
        uid,
        {
          fornecedor: cleanFornecedor,
          dataCompra,
          link:
            canalCompra === 'site' || canalCompra === 'ambos' ? link.trim() : '',
          whatsapp:
            canalCompra === 'whatsapp' || canalCompra === 'ambos'
              ? whatsapp.replace(/\D/g, '').slice(0, 20)
              : '',
          itens: normalizedItens,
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
          nome: normalizedItens[0].nome,
          categoria: normalizedItens[0].categoria,
          quantidade: normalizedItens[0].quantidade,
          obs: cleanObs,
        },
        editingCompra?.id
      );
      notifyAppToast(
        editingCompra
          ? 'Alterações da compra salvas com sucesso!'
          : 'Compra registrada e salva com sucesso!'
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
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#1a1a1a] border border-[#c9a227] rounded-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(201,162,39,0.22)]">
        {/* Header */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#d4af37]/25 bg-[#151515] flex items-center justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
              {editingCompra
                ? 'Editar Compra'
                : repeatSource
                  ? 'Repetir Compra Anterior'
                  : 'Nova Nota / Compra de Insumos'}
            </p>
            <h2 className="font-serif text-2xl font-bold text-[#f5d97a]">
              {editingCompra ? editingCompra.fornecedor : 'Registrar Compra'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#444444] text-[#c9a227] hover:bg-[#c9a227]/15 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {error && (
            <div className="p-3 rounded-lg border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
              {error}
            </div>
          )}

          {/* Fornecedor & Data */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Fornecedor / Loja
              </label>
              <input
                type="text"
                autoCapitalize="words"
                list="fornecedores-insumo-list"
                value={fornecedor}
                onChange={(e) => onTitleCaseChange(e, setFornecedor)}
                placeholder="Ex.: Império das Essências"
                className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
              />
              <datalist id="fornecedores-insumo-list">
                {fornecedoresExistentes.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Data da Compra
              </label>
              <input
                type="date"
                value={dataCompra}
                onChange={(e) => setDataCompra(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-[#f5d97a] focus:outline-none focus:border-[#c9a227]"
              />
            </div>
          </div>

          {/* Canal da Compra (Site / WhatsApp) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Canal da compra (opcional)
              </label>
              <select
                value={canalCompra}
                onChange={(e) =>
                  setCanalCompra(
                    e.target.value as '' | 'site' | 'whatsapp' | 'ambos'
                  )
                }
                className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white focus:outline-none focus:border-[#c9a227]"
              >
                <option value="">Não informado</option>
                <option value="site">Site / Loja Online</option>
                <option value="whatsapp">WhatsApp / Vendedor</option>
                <option value="ambos">Site e WhatsApp</option>
              </select>
            </div>

            {(canalCompra === 'site' || canalCompra === 'ambos') && (
              <div
                className={
                  canalCompra === 'ambos' ? 'sm:col-span-4' : 'sm:col-span-8'
                }
              >
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  Link do site / pedido
                </label>
                <input
                  type="text"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            )}

            {(canalCompra === 'whatsapp' || canalCompra === 'ambos') && (
              <div
                className={
                  canalCompra === 'ambos' ? 'sm:col-span-4' : 'sm:col-span-8'
                }
              >
                <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                  WhatsApp
                </label>
                <input
                  type="text"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) =>
                    setWhatsapp(e.target.value.replace(/\D/g, '').slice(0, 20))
                  }
                  placeholder="11999999999"
                  className="w-full px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] font-mono text-sm text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
                />
              </div>
            )}
          </div>

          {/* Items list */}
          <div className="space-y-3 pt-3 border-t border-[#d4af37]/25">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-[#f5d97a]">
                Itens da Compra ({itens.length})
              </h3>
              <button
                type="button"
                onClick={() => setItens((prev) => [...prev, emptyItem()])}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-xs font-semibold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] cursor-pointer transition-all duration-150"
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
                    className="p-3.5 rounded-xl border border-[#333333] bg-[#151515] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#888888] font-semibold">
                        Item #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setItens((prev) => prev.filter((_, i) => i !== idx))
                        }
                        disabled={itens.length <= 1}
                        className="p-1.5 text-[#ff6b6b] hover:bg-[#c94a4a]/15 rounded-lg disabled:opacity-30 cursor-pointer"
                        aria-label={`Remover item ${idx + 1}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-7">
                        <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                          Nome do Item *
                        </label>
                        <input
                          type="text"
                          autoCapitalize="words"
                          list="nomes-insumo-sugeridos"
                          value={it.nome}
                          onChange={(e) =>
                            onTitleCaseChange(e, (formatted) =>
                              handleUpdateItem(idx, { nome: formatted })
                            )
                          }
                          placeholder="Ex.: Álcool 96 GL / Essência Bleu"
                          className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                          Categoria
                        </label>
                        <select
                          value={it.categoria}
                          onChange={(e) => {
                            const newCat = e.target.value as InsumoCategoriaId;
                            if (!it.qtdNum.trim()) {
                              const defUnit = defaultUnidadePorCategoria(newCat);
                              handleUpdateItem(idx, {
                                categoria: newCat,
                                qtdUnidade: defUnit,
                              });
                            } else {
                              handleUpdateItem(idx, { categoria: newCat });
                            }
                          }}
                          className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white focus:outline-none focus:border-[#c9a227]"
                        >
                          {CATEGORIAS_INSUMO_ITEM.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                          Quantidade & Unidade
                        </label>
                        <div className="flex items-stretch gap-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={it.qtdNum}
                            onChange={(e) => {
                              const clean = sanitizeDecimalInput(e.target.value);
                              handleUpdateItem(idx, {
                                qtdNum: clean,
                                quantidade: combinarQuantidadeUnidade(
                                  clean,
                                  it.qtdUnidade
                                ),
                              });
                            }}
                            placeholder={it.qtdUnidade === 'un' ? 'Ex.: 50' : 'Ex.: 100'}
                            className="flex-1 min-w-0 px-2.5 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227] tabular-nums"
                          />
                          <select
                            value={it.qtdUnidade}
                            onChange={(e) => {
                              const newUnit = e.target.value as QuantidadeUnidade;
                              handleUpdateItem(idx, {
                                qtdUnidade: newUnit,
                                quantidade: combinarQuantidadeUnidade(
                                  it.qtdNum,
                                  newUnit
                                ),
                              });
                            }}
                            aria-label="Unidade de quantidade"
                            className="w-[74px] shrink-0 px-2 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] font-mono text-xs font-semibold text-[#f5d97a] focus:outline-none focus:border-[#c9a227] cursor-pointer"
                          >
                            <option value="ml">ml</option>
                            <option value="g">g</option>
                            <option value="un">un</option>
                          </select>
                        </div>
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                          Valor (R$)
                        </label>
                        <CurrencyInput
                          compact
                          value={it.valor}
                          onChange={(v) => handleUpdateItem(idx, { valor: v })}
                        />
                      </div>
                    </div>

                    {custoUnit > 0 && parsed && (
                      <p className="text-[11px] font-mono text-[#25D366] tabular-nums">
                        Custo unitário bruto:{' '}
                        {formatUnitCost(custoUnit, parsed.unidade)}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Frete, Desconto & Pagamento */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-[#d4af37]/25">
            <div className="sm:col-span-3">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Frete
              </label>
              <CurrencyInput value={frete} onChange={setFrete} />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Desconto
              </label>
              <CurrencyInput value={desconto} onChange={setDesconto} />
            </div>
            <div className="sm:col-span-6">
              <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
                Pagamento
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormaPagamento('pix')}
                  className={`py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                    formaPagamento === 'pix'
                      ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                      : 'bg-[#111111] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
                  }`}
                >
                  PIX / À vista
                </button>
                <button
                  type="button"
                  onClick={() => setFormaPagamento('cartao')}
                  className={`py-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                    formaPagamento === 'cartao'
                      ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                      : 'bg-[#111111] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
                  }`}
                >
                  Cartão
                </button>
              </div>
            </div>
          </div>

          {formaPagamento === 'cartao' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-[#333333] bg-[#151515]">
              <div>
                <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                  Banco / Cartão
                </label>
                <select
                  value={cartaoBanco}
                  onChange={(e) => setCartaoBanco(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
                >
                  {CARTAO_BANCOS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                  Modalidade
                </label>
                <select
                  value={cartaoModalidade}
                  onChange={(e) =>
                    setCartaoModalidade(
                      e.target.value === 'parcelado' ? 'parcelado' : 'avista'
                    )
                  }
                  className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] text-xs text-white bg-[#111111] focus:outline-none focus:border-[#c9a227]"
                >
                  <option value="avista">À vista</option>
                  <option value="parcelado">Parcelado</option>
                </select>
              </div>
              {cartaoModalidade === 'parcelado' && (
                <div>
                  <label className="block text-[11px] text-[#aaaaaa] font-semibold mb-1">
                    Parcelas
                  </label>
                  <select
                    value={parcelas}
                    onChange={(e) => setParcelas(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-[#3a3a3a] font-mono text-xs text-[#f5d97a] bg-[#111111] focus:outline-none focus:border-[#c9a227]"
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
            <label className="block text-[11px] uppercase tracking-wider text-[#aaaaaa] font-semibold mb-1">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              autoCapitalize="words"
              value={obs}
              onChange={(e) => onTitleCaseChange(e, setObs)}
              placeholder="Detalhes do lote, nota fiscal, validade..."
              className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
            />
          </div>
        </form>

        {/* Footer with live receipt summary */}
        <div className="px-4 sm:px-7 py-3.5 sm:py-4 border-t border-[#d4af37]/25 bg-[#151515] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="text-xs font-mono text-[#eeeeee] tabular-nums flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="text-[#999999]">Itens: {formatCurrency(subtotal)}</span>
            {frete > 0 && (
              <span className="text-[#999999]">+ Frete {formatCurrency(frete)}</span>
            )}
            {desconto > 0 && (
              <span className="text-[#25D366]">
                - Desc. {formatCurrency(desconto)}
              </span>
            )}
            <span className="font-bold text-[#f5d97a]">
              Total: {formatCurrency(totalCompra)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-xl border border-[#555555] bg-transparent text-xs font-semibold text-[#cccccc] hover:bg-[#222222] transition-all duration-150 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="flex-1 sm:flex-initial px-5 py-2.5 min-h-[42px] rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.25),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 disabled:opacity-60 transition-all duration-150 cursor-pointer"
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
