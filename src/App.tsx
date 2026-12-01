import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { Calculator, FlaskConical, LogOut, Menu, Package, X } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InsumoCompraModal } from './components/InsumoCompraModal';
import { InsumosView } from './components/InsumosView';
import { MaceracaoFichaModal } from './components/MaceracaoFichaModal';
import { MaceracaoModal } from './components/MaceracaoModal';
import { MaceracaoView } from './components/MaceracaoView';
import { SharedFichaView } from './components/SharedFichaView';
import { SimuladorCustosView } from './components/SimuladorCustosView';
import {
  calcularDiasMac,
  calcularTotaisCompra,
  criarConfigCustosPadrao,
  formatCurrency,
} from './lib/costEngine';
import { auth } from './lib/firebase';
import {
  AppUserProfile,
  ensureUserProfile,
  subscribeAtelierData,
} from './lib/atelierFirestore';
import {
  CostProductionConfig,
  InsumoCompra,
  MaceracaoRecord,
  SimulatorSeedPayload,
} from './types/atelier';
import cardMaceracaoImg from './assets/images/figura_card_maceracao_1796112675573.jpg';
import cardInsumosImg from './assets/images/figura_card_insumos_1796112676203.jpg';
import cardSimuladorImg from './assets/images/figura_card_simulador_1796112676116.jpg';

type AppTab = 'maceracao' | 'insumos' | 'simulador';

interface PanelCardFigureProps {
  src: string;
  alt: string;
  fallback: React.ReactNode;
}

const PanelCardFigure: React.FC<PanelCardFigureProps> = ({ src, alt, fallback }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-12 h-12 rounded-xl border border-[#c9a227]/40 bg-[#111111] flex items-center justify-center shrink-0">
        {fallback}
      </div>
    );
  }

  return (
    <div className="w-12 h-12 rounded-xl border border-[#c9a227]/40 bg-[#151515] overflow-hidden shrink-0">
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};

function readFichaParamFromUrl(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('ficha')?.trim() || '';
}

function AppShell() {
  const [sharedFichaToken, setSharedFichaToken] = useState<string>(() =>
    readFichaParamFromUrl()
  );
  const [user, setUser] = useState<AppUserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tab, setTab] = useState<AppTab>('maceracao');
  const [insumosSubTab, setInsumosSubTab] = useState<'compras' | 'custos'>('compras');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [compras, setCompras] = useState<InsumoCompra[]>([]);
  const [costConfig, setCostConfig] = useState<CostProductionConfig>(() =>
    criarConfigCustosPadrao()
  );
  const [maceracoes, setMaceracoes] = useState<MaceracaoRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Modals state
  const [macModalOpen, setMacModalOpen] = useState(false);
  const [editingMac, setEditingMac] = useState<MaceracaoRecord | null>(null);
  const [duplicateMac, setDuplicateMac] = useState<MaceracaoRecord | null>(null);
  const [simulatorSeed, setSimulatorSeed] = useState<SimulatorSeedPayload | null>(null);
  const [fichaMacId, setFichaMacId] = useState<string | null>(null);

  const [compraModalOpen, setCompraModalOpen] = useState(false);
  const [editingCompra, setEditingCompra] = useState<InsumoCompra | null>(null);
  const [repeatCompra, setRepeatCompra] = useState<InsumoCompra | null>(null);

  useEffect(() => {
    const onPopState = () => setSharedFichaToken(readFichaParamFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let unsubData: (() => void) | null = null;
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubData) {
        unsubData();
        unsubData = null;
      }

      if (!fbUser) {
        if (!active) return;
        setUser(null);
        setCompras([]);
        setCostConfig(criarConfigCustosPadrao());
        setMaceracoes([]);
        setLoadingData(false);
        setAuthReady(true);
        return;
      }

      setLoadingData(true);
      setSyncError(null);
      try {
        const profile = await ensureUserProfile(fbUser);
        if (!active) return;
        setUser(profile);
        setAuthReady(true);

        let comprasLoaded = false;
        let macLoaded = false;
        const markDone = () => {
          if (comprasLoaded && macLoaded) setLoadingData(false);
        };

        unsubData = subscribeAtelierData(fbUser.uid, {
          onCompras: (items) => {
            setCompras(items);
            comprasLoaded = true;
            markDone();
          },
          onCostConfig: setCostConfig,
          onMaceracoes: (items) => {
            setMaceracoes(items);
            macLoaded = true;
            markDone();
          },
          onError: (err) => {
            setSyncError(err.message);
            setLoadingData(false);
          },
        });
      } catch (err: any) {
        if (!active) return;
        setSyncError(err?.message || 'Erro ao inicializar sessão no Firebase.');
        setLoadingData(false);
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubAuth();
      if (unsubData) unsubData();
    };
  }, []);

  const fichaRecord = useMemo(
    () => (fichaMacId ? maceracoes.find((m) => m.id === fichaMacId) || null : null),
    [fichaMacId, maceracoes]
  );

  const macStats = useMemo(() => {
    const ativos = maceracoes.filter((m) => !m.arquivadoHistorico);
    const prontos = ativos.filter(
      (m) => calcularDiasMac(m.dataInicio, m.diasTotais).pronto
    ).length;
    return { ativos: ativos.length, prontos };
  }, [maceracoes]);

  const totalInvestidoInsumos = useMemo(
    () =>
      compras.reduce((acc, compra) => acc + calcularTotaisCompra(compra).total, 0),
    [compras]
  );

  const openNewMaceracao = () => {
    setEditingMac(null);
    setDuplicateMac(null);
    setSimulatorSeed(null);
    setMacModalOpen(true);
    setMobileMenuOpen(false);
  };

  const openEditMaceracao = (record: MaceracaoRecord) => {
    setEditingMac(record);
    setDuplicateMac(null);
    setSimulatorSeed(null);
    setMacModalOpen(true);
  };

  const openDuplicateMaceracao = (record: MaceracaoRecord) => {
    setEditingMac(null);
    setDuplicateMac(record);
    setSimulatorSeed(null);
    setMacModalOpen(true);
  };

  const openFromSimulator = (seed: SimulatorSeedPayload) => {
    setEditingMac(null);
    setDuplicateMac(null);
    setSimulatorSeed(seed);
    setTab('maceracao');
    setMacModalOpen(true);
  };

  const openNewCompra = () => {
    setEditingCompra(null);
    setRepeatCompra(null);
    setCompraModalOpen(true);
  };

  const openEditCompra = (c: InsumoCompra) => {
    setEditingCompra(c);
    setRepeatCompra(null);
    setCompraModalOpen(true);
  };

  const openRepeatCompra = (c: InsumoCompra) => {
    setEditingCompra(null);
    setRepeatCompra(c);
    setCompraModalOpen(true);
  };

  const handleLogout = async () => {
    await signOut(auth);
    setTab('maceracao');
  };

  const handleExitSharedFicha = () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('ficha');
      window.history.replaceState({}, '', url.toString());
    }
    setSharedFichaToken('');
  };

  if (sharedFichaToken) {
    return (
      <SharedFichaView
        shareToken={sharedFichaToken}
        onExitShare={handleExitSharedFicha}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0d0d0d] text-[#f5d97a] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-[3px] border-[#d4af37]/30 border-t-[#c9a227] animate-spin mx-auto" />
          <p className="font-serif text-2xl font-bold">Bancada Olfativa</p>
          <p className="text-xs text-[#888888]">Verificando sessão...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'maceracao', label: 'Maceração' },
    { id: 'insumos', label: 'Insumos' },
    { id: 'simulador', label: 'Simulador' },
  ];

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-sm border-b border-[#d4af37]/25 no-print">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setTab('maceracao')}
            className="font-serif text-2xl font-bold tracking-tight text-[#f5d97a] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Bancada Olfativa
          </button>

          {/* Zone 2: Primary Navigation (3 modules) */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-bold uppercase tracking-[0.08em]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  tab === item.id
                    ? 'text-[#f5d97a] border-[#c9a227]'
                    : 'text-[#888888] border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={openNewMaceracao}
              className="hidden sm:inline-flex px-4 py-2 rounded-full bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Nova maceração
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-[#c9a227]/50 text-[#f5d97a] cursor-pointer"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#d4af37]/25 bg-[#151515] px-4 py-4 space-y-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-bold ${
                  tab === item.id
                    ? 'bg-[#c9a227] text-[#0d0d0d]'
                    : 'text-[#cccccc] hover:bg-[#222222]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={openNewMaceracao}
              className="block w-full text-center px-3 py-2.5 rounded-full bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-sm font-bold"
            >
              Nova maceração
            </button>
          </div>
        )}
      </header>

      {/* Slim Secondary Workspace Bar */}
      <div className="border-b border-[#222222] bg-[#151515] no-print">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#999999]">
          <div className="flex items-center gap-3 tabular-nums">
            <span>{macStats.ativos} em maceração</span>
            <span aria-hidden="true" className="text-[#444444]">·</span>
            <span>{compras.length} compras registradas</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="truncate max-w-[220px] font-semibold text-[#f5d97a]">
              {user.name}
            </span>
            <span aria-hidden="true" className="text-[#444444]">·</span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#c94a4a]/60 text-[#ff6b6b] hover:bg-[#c94a4a] hover:text-white transition-colors cursor-pointer whitespace-nowrap font-bold text-[11px]"
            >
              <LogOut className="w-3 h-3" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-7 space-y-7">
        {syncError && (
          <div className="p-4 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
            Erro de sincronização com o banco de dados: {syncError}
          </div>
        )}

        {/* 3-Card Panel Switcher inspired by painel.html (.menu-cards) */}
        <section
          aria-label="Módulos da Bancada Olfativa"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print"
        >
          <button
            type="button"
            onClick={() => setTab('maceracao')}
            className={`relative p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
              tab === 'maceracao'
                ? 'border-[#c9a227] bg-[#c9a227]/12 shadow-[0_6px_18px_rgba(201,162,39,0.18)]'
                : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/60'
            }`}
          >
            <PanelCardFigure
              src={cardMaceracaoImg}
              alt="Figura do módulo de Maceração"
              fallback={<FlaskConical className="w-6 h-6 text-[#f5d97a]" />}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-extrabold uppercase tracking-[0.06em] ${
                    tab === 'maceracao' ? 'text-white' : 'text-[#f5d97a]'
                  }`}
                >
                  Maceração
                </span>
                {macStats.prontos > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-gradient-to-br from-[#25D366] to-[#4caf50] text-[#0d0d0d] text-[10px] font-extrabold tabular-nums">
                    {macStats.prontos} pronto{macStats.prontos > 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-[#999999] tabular-nums mt-1 truncate">
                {macStats.ativos} lote{macStats.ativos === 1 ? '' : 's'} em andamento
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('insumos')}
            className={`relative p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
              tab === 'insumos'
                ? 'border-[#c9a227] bg-[#c9a227]/12 shadow-[0_6px_18px_rgba(201,162,39,0.18)]'
                : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/60'
            }`}
          >
            <PanelCardFigure
              src={cardInsumosImg}
              alt="Figura do módulo de Insumos e Gastos"
              fallback={<Package className="w-6 h-6 text-[#f5d97a]" />}
            />
            <div className="min-w-0 flex-1">
              <span
                className={`block text-xs font-extrabold uppercase tracking-[0.06em] ${
                  tab === 'insumos' ? 'text-white' : 'text-[#f5d97a]'
                }`}
              >
                Insumos & Gastos
              </span>
              <p className="font-mono text-xs text-[#999999] tabular-nums mt-1 truncate">
                {formatCurrency(totalInvestidoInsumos)} · {compras.length} compra
                {compras.length === 1 ? '' : 's'}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTab('simulador')}
            className={`relative p-4 rounded-xl border text-left flex items-center gap-3.5 transition-all cursor-pointer ${
              tab === 'simulador'
                ? 'border-[#c9a227] bg-[#c9a227]/12 shadow-[0_6px_18px_rgba(201,162,39,0.18)]'
                : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/60'
            }`}
          >
            <PanelCardFigure
              src={cardSimuladorImg}
              alt="Figura do módulo Simulador de Custos"
              fallback={<Calculator className="w-6 h-6 text-[#f5d97a]" />}
            />
            <div className="min-w-0 flex-1">
              <span
                className={`block text-xs font-extrabold uppercase tracking-[0.06em] ${
                  tab === 'simulador' ? 'text-white' : 'text-[#f5d97a]'
                }`}
              >
                Simulador de Custos
              </span>
              <p className="font-mono text-xs text-[#999999] tabular-nums mt-1 truncate">
                30 · 50 · 100ml por lote
              </p>
            </div>
          </button>
        </section>

        {tab === 'maceracao' && (
          <MaceracaoView
            uid={user.uid}
            maceracoes={maceracoes}
            compras={compras}
            costConfig={costConfig}
            loading={loadingData}
            onNewMaceracao={openNewMaceracao}
            onEditMaceracao={openEditMaceracao}
            onDuplicateMaceracao={openDuplicateMaceracao}
            onOpenFicha={(rec) => setFichaMacId(rec.id)}
          />
        )}

        {tab === 'insumos' && (
          <InsumosView
            uid={user.uid}
            compras={compras}
            costConfig={costConfig}
            maceracoes={maceracoes}
            loading={loadingData}
            activeSubTab={insumosSubTab}
            onChangeSubTab={setInsumosSubTab}
            onNewCompra={openNewCompra}
            onEditCompra={openEditCompra}
            onRepeatCompra={openRepeatCompra}
          />
        )}

        {tab === 'simulador' && (
          <SimuladorCustosView
            compras={compras}
            costConfig={costConfig}
            onGoToCustos={() => {
              setTab('insumos');
              setInsumosSubTab('custos');
            }}
            onUseInNewMaceracao={openFromSimulator}
          />
        )}
      </main>

      <footer className="border-t border-[#d4af37]/20 py-5 text-center text-xs text-[#777777] no-print">
        Bancada Olfativa — Maceração, Insumos & Simulador de Custos
      </footer>

      {/* Modals */}
      <MaceracaoModal
        open={macModalOpen}
        uid={user.uid}
        compras={compras}
        costConfig={costConfig}
        maceracoes={maceracoes}
        editingRecord={editingMac}
        duplicateSource={duplicateMac}
        simulatorSeed={simulatorSeed}
        onClose={() => setMacModalOpen(false)}
        onSaved={() => setTab('maceracao')}
        onOpenCustos={() => {
          setTab('insumos');
          setInsumosSubTab('custos');
        }}
      />

      <MaceracaoFichaModal
        record={fichaRecord}
        uid={user.uid}
        compras={compras}
        costConfig={costConfig}
        onClose={() => setFichaMacId(null)}
        onEdit={openEditMaceracao}
        onDuplicate={openDuplicateMaceracao}
        onPreviewShared={(token) => {
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('ficha', token);
            window.history.pushState({}, '', url.toString());
          }
          setFichaMacId(null);
          setSharedFichaToken(token);
        }}
      />

      <InsumoCompraModal
        open={compraModalOpen}
        uid={user.uid}
        compras={compras}
        editingCompra={editingCompra}
        repeatSource={repeatCompra}
        onClose={() => setCompraModalOpen(false)}
        onSaved={() => {
          setTab('insumos');
          setInsumosSubTab('compras');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
