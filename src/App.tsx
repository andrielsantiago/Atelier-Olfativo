import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { LogOut, Menu, X } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InsumoCompraModal } from './components/InsumoCompraModal';
import { InsumosView } from './components/InsumosView';
import { MaceracaoFichaModal } from './components/MaceracaoFichaModal';
import { MaceracaoModal } from './components/MaceracaoModal';
import { MaceracaoView } from './components/MaceracaoView';
import { SimuladorCustosView } from './components/SimuladorCustosView';
import { criarConfigCustosPadrao } from './lib/costEngine';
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

type AppTab = 'maceracao' | 'insumos' | 'simulador';

function AppShell() {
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] text-[#171412] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-serif text-2xl font-semibold">Atelier Olfativo</p>
          <p className="text-xs text-[#6E5A49]">Verificando sessão...</p>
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
    <div className="min-h-screen bg-[#FAF7F2] text-[#171412] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FAF7F2]/95 backdrop-blur-sm border-b border-[#E4D8C5] no-print">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand */}
          <button
            type="button"
            onClick={() => setTab('maceracao')}
            className="font-serif text-2xl font-semibold tracking-tight text-[#171412] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Atelier Olfativo
          </button>

          {/* Zone 2: Primary Navigation (3 modules) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  tab === item.id
                    ? 'text-[#171412] border-[#B08D57]'
                    : 'text-[#6E5A49] border-transparent hover:text-[#171412]'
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
              className="hidden sm:inline-flex px-4 py-2 rounded-lg bg-[#171412] text-[#FAF7F2] text-xs font-medium hover:bg-[#3B2B20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Nova maceração
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-[#D8CBB8] text-[#171412] cursor-pointer"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E4D8C5] bg-[#FAF7F2] px-4 py-4 space-y-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  tab === item.id
                    ? 'bg-[#171412] text-[#FAF7F2]'
                    : 'text-[#5C4332] hover:bg-[#F2ECE1]'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={openNewMaceracao}
              className="block w-full text-center px-3 py-2.5 rounded-lg bg-[#B08D57] text-white text-sm font-medium"
            >
              Nova maceração
            </button>
          </div>
        )}
      </header>

      {/* Slim Secondary Workspace Bar */}
      <div className="border-b border-[#E4D8C5]/70 bg-[#F2ECE1]/60 no-print">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E5A49]">
          <div className="flex items-center gap-3">
            <span>
              {maceracoes.filter((m) => !m.arquivadoHistorico).length} em maceração
            </span>
            <span aria-hidden="true" className="text-[#C7B8A1]">·</span>
            <span>{compras.length} compras registradas</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="truncate max-w-[220px] font-medium text-[#5C4332]">
              {user.name}
            </span>
            <span aria-hidden="true" className="text-[#C7B8A1]">·</span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 hover:text-[#171412] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-8">
        {syncError && (
          <div className="mb-6 p-4 rounded-xl border border-[#9E3B33]/30 bg-[#9E3B33]/5 text-xs text-[#7A2720]">
            Erro de sincronização com o banco de dados: {syncError}
          </div>
        )}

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

      <footer className="border-t border-[#E4D8C5] py-5 text-center text-xs text-[#8C7A68] no-print">
        Atelier Olfativo — Maceração, Insumos & Simulador de Custos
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
