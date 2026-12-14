import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  FlaskConical,
  LogOut,
  Package,
  PlusCircle,
  Receipt,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  UserCog,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthView } from './components/AuthView';
import { BannedView } from './components/BannedView';
import { ComunidadeView } from './components/ComunidadeView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EtiquetaLoteModal } from './components/EtiquetaLoteModal';
import { InsumoCompraModal } from './components/InsumoCompraModal';
import { InsumosView } from './components/InsumosView';
import { MaceracaoFichaModal } from './components/MaceracaoFichaModal';
import { MaceracaoModal } from './components/MaceracaoModal';
import { MaceracaoView } from './components/MaceracaoView';
import { PublicarExperienciaModal } from './components/PublicarExperienciaModal';
import { SharedFichaView } from './components/SharedFichaView';
import { SimuladorCustosView } from './components/SimuladorCustosView';
import {
  calcularDiasMac,
  calcularEstoqueInsumos,
  calcularTotaisCompra,
  criarConfigCustosPadrao,
  formatCurrency,
} from './lib/costEngine';
import { auth } from './lib/firebase';
import {
  AppUserProfile,
  deleteCurrentUserAccount,
  ensureUserProfile,
  markWelcomeInsumosSeen,
  subscribeAtelierData,
  subscribeCommunityMeta,
  subscribeCommunityRelatos,
  subscribeCurrentUserProfile,
} from './lib/atelierFirestore';
import {
  AppToastMessage,
  notifyAppToast,
  subscribeAppToasts,
} from './lib/toastBus';
import {
  CommunityEvaluatorBadge,
  CommunityHouseNotice,
  CommunityRelato,
  CostProductionConfig,
  InsumoCompra,
  MaceracaoRecord,
  SimulatorSeedPayload,
} from './types/atelier';
import cardMaceracaoImg from './assets/images/figura_card_maceracao_1796112675573.jpg';
import cardInsumosImg from './assets/images/figura_card_insumos_1796112676203.jpg';
import cardSimuladorImg from './assets/images/figura_card_simulador_1796112676116.jpg';

type AppTab = 'maceracao' | 'insumos' | 'simulador' | 'comunidade' | 'admin';

interface PanelCardFigureProps {
  src: string;
  alt: string;
  fallback: React.ReactNode;
  size?: 'sm' | 'md';
}

const PanelCardFigure: React.FC<PanelCardFigureProps> = ({
  src,
  alt,
  fallback,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'w-11 h-11 rounded-xl' : 'w-12 h-12 rounded-xl';

  if (failed) {
    return (
      <div
        className={`${dim} border border-[#c9a227]/40 bg-[#111111] flex items-center justify-center shrink-0`}
      >
        {fallback}
      </div>
    );
  }

  return (
    <div
      className={`${dim} border border-[#c9a227]/40 bg-[#151515] overflow-hidden shrink-0 shadow-[0_2px_8px_rgba(0,0,0,0.45)]`}
    >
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
  const [tab, setTab] = useState<AppTab | null>(null);
  const [insumosSubTab, setInsumosSubTab] = useState<'compras' | 'estoque' | 'custos'>('compras');
  const activeSectionRef = useRef<HTMLDivElement | null>(null);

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
  const [etiquetaMacId, setEtiquetaMacId] = useState<string | null>(null);
  const [custosFocusTarget, setCustosFocusTarget] = useState<{
    key: string;
    label?: string;
    seq: number;
  } | null>(null);
  const custosFocusSeqRef = useRef(0);

  const [compraModalOpen, setCompraModalOpen] = useState(false);
  const [editingCompra, setEditingCompra] = useState<InsumoCompra | null>(null);
  const [repeatCompra, setRepeatCompra] = useState<InsumoCompra | null>(null);

  const [mostrarValorGasto, setMostrarValorGasto] = useState(false);
  const [welcomeDismissedUid, setWelcomeDismissedUid] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  // Community state + reversible preference
  const [localCommunityEnabled, setLocalCommunityEnabled] = useState(true);
  const [globalCommunityEnabled, setGlobalCommunityEnabled] = useState(true);
  const [communityRelatos, setCommunityRelatos] = useState<CommunityRelato[]>([]);
  const [communityNotices, setCommunityNotices] = useState<CommunityHouseNotice[]>([]);
  const [communityEvaluators, setCommunityEvaluators] = useState<
    Record<string, CommunityEvaluatorBadge>
  >({});
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishInitialMac, setPublishInitialMac] = useState<MaceracaoRecord | null>(null);
  const [editingRelato, setEditingRelato] = useState<CommunityRelato | null>(null);

  useEffect(() => {
    const onPopState = () => setSharedFichaToken(readFichaParamFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const authSeqRef = useRef(0);
  const lastAuthUidRef = useRef<string | null>(null);

  const resetWorkspaceState = () => {
    setTab(null);
    setInsumosSubTab('compras');
    setCompras([]);
    setCostConfig(criarConfigCustosPadrao());
    setMaceracoes([]);
    setMacModalOpen(false);
    setEditingMac(null);
    setDuplicateMac(null);
    setSimulatorSeed(null);
    setFichaMacId(null);
    setEtiquetaMacId(null);
    setCustosFocusTarget(null);
    setCompraModalOpen(false);
    setEditingCompra(null);
    setRepeatCompra(null);
    setMostrarValorGasto(false);
    setAccountModalOpen(false);
    setConfirmDeleteStep(false);
    setDeletingAccount(false);
    setDeleteAccountError(null);
    setCommunityRelatos([]);
    setCommunityNotices([]);
    setCommunityEvaluators({});
    setPublishModalOpen(false);
    setPublishInitialMac(null);
    setEditingRelato(null);
  };

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let active = true;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      const seq = ++authSeqRef.current;

      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!fbUser) {
        lastAuthUidRef.current = null;
        if (!active) return;
        setUser(null);
        resetWorkspaceState();
        setLoadingData(false);
        setAuthReady(true);
        return;
      }

      if (lastAuthUidRef.current !== fbUser.uid) {
        lastAuthUidRef.current = fbUser.uid;
        resetWorkspaceState();
        setUser(null);
      }

      setSyncError(null);
      try {
        const profile = await ensureUserProfile(fbUser);
        if (!active || authSeqRef.current !== seq) return;
        setUser(profile);
        setAuthReady(true);

        unsubProfile = subscribeCurrentUserProfile(
          fbUser.uid,
          fbUser.email || '',
          (patch) => {
            if (!active || authSeqRef.current !== seq) return;
            setUser((prev) => (prev ? { ...prev, ...patch } : prev));
            if (patch.banned && patch.role !== 'super_admin') {
              setTab(null);
            } else if (patch.role === 'user') {
              setTab((prevTab) => (prevTab === 'admin' ? null : prevTab));
            }
          },
          (err) => {
            if (!active || authSeqRef.current !== seq) return;
            setSyncError(err.message);
          }
        );
      } catch (err: any) {
        if (!active || authSeqRef.current !== seq) return;
        setSyncError(err?.message || 'Erro ao inicializar sessão no Firebase.');
        setLoadingData(false);
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const isUserBanned = Boolean(user && user.banned && user.role !== 'super_admin');

  useEffect(() => {
    setCompras([]);
    setCostConfig(criarConfigCustosPadrao());
    setMaceracoes([]);

    if (!user?.uid || isUserBanned) {
      setLoadingData(false);
      return;
    }

    const activeUid = user.uid;
    setLoadingData(true);
    let comprasLoaded = false;
    let macLoaded = false;
    const markDone = () => {
      if (comprasLoaded && macLoaded) setLoadingData(false);
    };

    const unsubData = subscribeAtelierData(activeUid, {
      onCompras: (items) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setCompras(items);
        comprasLoaded = true;
        markDone();
      },
      onCostConfig: (cfg) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setCostConfig(cfg);
      },
      onMaceracoes: (items) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setMaceracoes(items);
        macLoaded = true;
        markDone();
      },
      onError: (err) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setSyncError(err.message);
        setLoadingData(false);
      },
    });

    return () => {
      unsubData();
    };
  }, [user?.uid, isUserBanned]);

  useEffect(() => {
    if (!user?.uid || typeof window === 'undefined') {
      setLocalCommunityEnabled(true);
      return;
    }
    try {
      const saved = window.localStorage.getItem(`macerapro_community_enabled_${user.uid}`);
      setLocalCommunityEnabled(saved !== '0');
    } catch {
      setLocalCommunityEnabled(true);
    }
  }, [user?.uid]);

  const communityPanelVisible = globalCommunityEnabled && localCommunityEnabled;

  useEffect(() => {
    if (!communityPanelVisible) {
      setTab((prev) => (prev === 'comunidade' ? null : prev));
    }
  }, [communityPanelVisible]);

  useEffect(() => {
    if (!user?.uid || isUserBanned) {
      setCommunityNotices([]);
      setCommunityEvaluators({});
      setGlobalCommunityEnabled(true);
      return;
    }
    const activeUid = user.uid;
    const unsubMeta = subscribeCommunityMeta({
      onNotices: (list) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setCommunityNotices(list);
      },
      onEvaluators: (map) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setCommunityEvaluators(map);
      },
      onFeatureConfig: (cfg) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setGlobalCommunityEnabled(cfg.enabled);
      },
    });
    return () => unsubMeta();
  }, [user?.uid, isUserBanned]);

  useEffect(() => {
    if (!user?.uid || isUserBanned || !communityPanelVisible) {
      setCommunityRelatos([]);
      setLoadingCommunity(false);
      return;
    }
    const activeUid = user.uid;
    setLoadingCommunity(true);
    const unsubRelatos = subscribeCommunityRelatos(
      (list) => {
        if (auth.currentUser?.uid !== activeUid) return;
        setCommunityRelatos(list);
        setLoadingCommunity(false);
      },
      () => {
        if (auth.currentUser?.uid !== activeUid) return;
        setLoadingCommunity(false);
      }
    );
    return () => unsubRelatos();
  }, [user?.uid, isUserBanned, communityPanelVisible]);

  const myRelatosByMacId = useMemo(() => {
    const map = new Map<string, CommunityRelato>();
    if (!user?.uid) return map;
    communityRelatos.forEach((r) => {
      if (r.ownerId === user.uid && r.macId) {
        map.set(r.macId, r);
      }
    });
    return map;
  }, [communityRelatos, user?.uid]);

  const sharedCommunityMacIds = useMemo(
    () => new Set(myRelatosByMacId.keys()),
    [myRelatosByMacId]
  );

  const toggleLocalCommunityEnabled = (nextEnabled: boolean) => {
    setLocalCommunityEnabled(nextEnabled);
    if (user?.uid && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          `macerapro_community_enabled_${user.uid}`,
          nextEnabled ? '1' : '0'
        );
      } catch {
        // ignore storage quota errors
      }
    }
    if (!nextEnabled) {
      setTab((prev) => (prev === 'comunidade' ? null : prev));
      notifyAppToast(
        'Layout anterior restaurado! Você pode reativar a Comunidade em Minha Conta quando quiser.',
        'info',
        4500
      );
    } else {
      notifyAppToast('Painel da Comunidade ativado!');
    }
  };

  const openPublishCommunity = (macRecord: MaceracaoRecord | null = null) => {
    setEditingRelato(null);
    setPublishInitialMac(macRecord);
    setPublishModalOpen(true);
  };

  const openEditCommunityRelato = (relato: CommunityRelato) => {
    setPublishInitialMac(null);
    setEditingRelato(relato);
    setPublishModalOpen(true);
  };

  const fichaRecord = useMemo(
    () => (fichaMacId ? maceracoes.find((m) => m.id === fichaMacId) || null : null),
    [fichaMacId, maceracoes]
  );

  const etiquetaRecord = useMemo(
    () => (etiquetaMacId ? maceracoes.find((m) => m.id === etiquetaMacId) || null : null),
    [etiquetaMacId, maceracoes]
  );

  const stockSummary = useMemo(
    () => calcularEstoqueInsumos(compras, maceracoes, costConfig),
    [compras, maceracoes, costConfig]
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

  const totalItensComprados = useMemo(
    () => compras.reduce((acc, compra) => acc + (compra.itens?.length || 0), 0),
    [compras]
  );

  const selectSection = (
    nextTab: AppTab | null,
    options?: { insumosSub?: 'compras' | 'estoque' | 'custos'; scrollOnMobile?: boolean }
  ) => {
    setTab(nextTab);
    if (options?.insumosSub) {
      setInsumosSubTab(options.insumosSub);
    }
    if (
      nextTab !== null &&
      options?.scrollOnMobile !== false &&
      typeof window !== 'undefined' &&
      window.innerWidth < 768
    ) {
      requestAnimationFrame(() => {
        activeSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
    }
  };

  const openCustosAtTarget = (target?: { key: string; label?: string }) => {
    setTab('insumos');
    setInsumosSubTab('custos');
    if (target?.key) {
      custosFocusSeqRef.current += 1;
      setCustosFocusTarget({
        key: target.key,
        label: target.label,
        seq: custosFocusSeqRef.current,
      });
    }
  };

  const openNewMaceracao = () => {
    setEditingMac(null);
    setDuplicateMac(null);
    setSimulatorSeed(null);
    setMacModalOpen(true);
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
    authSeqRef.current += 1;
    lastAuthUidRef.current = null;
    resetWorkspaceState();
    setUser(null);
    await signOut(auth);
  };

  const openAccountModal = () => {
    setConfirmDeleteStep(false);
    setDeleteAccountError(null);
    setAccountModalOpen(true);
  };

  const closeAccountModal = () => {
    if (deletingAccount) return;
    setAccountModalOpen(false);
    setConfirmDeleteStep(false);
    setDeleteAccountError(null);
  };

  const handleDeleteAccount = async () => {
    if (!user?.uid || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteAccountError(null);
    try {
      await deleteCurrentUserAccount(user.uid);
      authSeqRef.current += 1;
      lastAuthUidRef.current = null;
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (url.searchParams.has('ficha')) {
          url.searchParams.delete('ficha');
          window.history.replaceState({}, '', url.toString());
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      setSharedFichaToken('');
      resetWorkspaceState();
      setUser(null);
      notifyAppToast('Conta excluída com sucesso.', 'info', 3500);
    } catch (err: any) {
      setDeleteAccountError(
        err?.message || 'Não foi possível excluir sua conta. Tente novamente.'
      );
    } finally {
      setDeletingAccount(false);
    }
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
          <p className="font-serif text-2xl font-bold">MaceraPro</p>
          <p className="text-xs text-[#888888]">Verificando sessão...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  if (user.banned && user.role !== 'super_admin') {
    return (
      <BannedView
        userName={user.name}
        userEmail={user.email}
        reason={user.bannedReason}
        onLogout={handleLogout}
      />
    );
  }

  const canAccessAdmin = user.role === 'super_admin' || user.role === 'admin';

  const hasSeenWelcomeInStorage = (() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(`bancada_welcome_insumos_seen_${user.uid}`) === '1';
    } catch {
      return false;
    }
  })();

  const showFirstLoginModal =
    !user.welcomeInsumosSeen &&
    welcomeDismissedUid !== user.uid &&
    !hasSeenWelcomeInStorage;

  const dismissFirstLoginModal = (goToInsumos = false) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`bancada_welcome_insumos_seen_${user.uid}`, '1');
      } catch {
        // ignore storage quota/privacy errors
      }
    }
    setWelcomeDismissedUid(user.uid);
    setUser((prev) => (prev ? { ...prev, welcomeInsumosSeen: true } : prev));
    void markWelcomeInsumosSeen(user.uid).catch(() => {});
    if (goToInsumos) {
      selectSection('insumos', { insumosSub: 'compras' });
    }
  };

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: 'maceracao', label: 'Maceração' },
    { id: 'insumos', label: 'Insumos' },
    { id: 'simulador', label: 'Simulador' },
    ...(communityPanelVisible
      ? [{ id: 'comunidade' as AppTab, label: 'Comunidade' }]
      : []),
    ...(canAccessAdmin ? [{ id: 'admin' as AppTab, label: 'Admin' }] : []),
  ];

  return (
    <div key={user.uid} className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex flex-col">
      {/* Compact Panel Header */}
      <header className="sticky top-0 z-40 bg-[#0d0d0d]/95 backdrop-blur-sm border-b border-[#d4af37]/25 no-print">
        <div className="max-w-[1240px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => selectSection(null, { scrollOnMobile: false })}
              className="font-serif text-lg sm:text-2xl font-bold tracking-[-0.02em] text-[#f5d97a] whitespace-nowrap shrink-0 cursor-pointer block"
            >
              MaceraPro
            </button>
            {user.email && (
              <span className="md:hidden block truncate max-w-[165px] text-[10px] text-[#999999] -mt-0.5">
                {user.email}
              </span>
            )}
          </div>

          <nav className="hidden md:flex items-center gap-7 text-[13px] font-semibold tracking-tight">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id, { scrollOnMobile: false })}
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

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden sm:flex flex-col items-end max-w-[190px]">
              <span className="truncate w-full text-right text-xs font-medium text-[#f5d97a]">
                {user.name}
              </span>
              {user.email && (
                <span className="truncate w-full text-right text-[10px] text-[#888888]">
                  {user.email}
                </span>
              )}
            </div>
            {canAccessAdmin && (
              <button
                type="button"
                onClick={() => selectSection('admin')}
                className={`md:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === 'admin'
                    ? 'border-[#c9a227] bg-[#c9a227] text-[#0d0d0d]'
                    : 'border-[#c9a227]/60 bg-[#c9a227]/12 text-[#f5d97a] hover:bg-[#c9a227]/25'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={openNewMaceracao}
              className="hidden sm:inline-flex px-4 py-2 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              + Nova maceração
            </button>
            <button
              type="button"
              onClick={openAccountModal}
              aria-label="Minha conta"
              title="Minha conta"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#151515] text-[#dddddd] hover:border-[#c9a227] hover:text-[#f5d97a] transition-all duration-150 cursor-pointer whitespace-nowrap font-semibold text-xs"
            >
              <UserCog className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Conta</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border border-[#c94a4a]/70 text-[#ff6b6b] hover:bg-[#c94a4a] hover:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-150 cursor-pointer whitespace-nowrap font-semibold text-xs"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {syncError && (
          <div className="p-4 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
            Erro de sincronização com o banco de dados: {syncError}
          </div>
        )}

        {/* Panel Dashboard: 3-Column KPI Strip + Grid Tiles + Wide Feature Cards */}
        <section aria-label="Painel do MaceraPro" className="space-y-3 no-print">
          {/* Row 1: 3-Column KPI Summary Cards */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => selectSection('maceracao')}
              className={`rounded-xl border p-3.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'maceracao'
                  ? 'border-[#c9a227]/70 bg-[#c9a227]/10'
                  : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/60'
              }`}
            >
              <div className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a] leading-none tabular-nums">
                {macStats.ativos}
              </div>
              <div className="mt-1.5 inline-flex items-center justify-center gap-1 text-[11px] font-semibold tracking-wide text-[#999999]">
                <FlaskConical className="w-3 h-3 text-[#c9a227] shrink-0" />
                <span>Em maceração</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectSection('maceracao')}
              className={`rounded-xl border p-3.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:-translate-y-0.5 cursor-pointer ${
                macStats.prontos > 0
                  ? 'border-[#25D366]/60 bg-[#25D366]/10 hover:bg-[#25D366]/15'
                  : 'border-[#333333] bg-[#151515] hover:border-[#25D366]/50'
              }`}
            >
              <div
                className={`font-serif text-2xl sm:text-3xl font-bold leading-none tabular-nums ${
                  macStats.prontos > 0 ? 'text-[#25D366]' : 'text-[#888888]'
                }`}
              >
                {macStats.prontos}
              </div>
              <div className="mt-1.5 inline-flex items-center justify-center gap-1 text-[11px] font-semibold tracking-wide text-[#999999]">
                <CheckCircle2
                  className={`w-3 h-3 shrink-0 ${
                    macStats.prontos > 0 ? 'text-[#25D366]' : 'text-[#777777]'
                  }`}
                />
                <span>Prontos</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => selectSection('insumos', { insumosSub: 'compras' })}
              className="rounded-xl border border-[#ff9800]/55 bg-[#ff9800]/8 hover:bg-[#ff9800]/14 p-3.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="font-serif text-2xl sm:text-3xl font-bold text-[#ff9800] leading-none tabular-nums">
                {compras.length}
              </div>
              <div className="mt-1.5 inline-flex items-center justify-center gap-1 text-[11px] font-semibold tracking-wide text-[#999999]">
                <ShoppingBag className="w-3 h-3 text-[#ff9800] shrink-0" />
                <span>Compras</span>
              </div>
            </button>
          </div>

          {/* Row 2: Panel Tile Grid (2 cols mobile / 4 cols desktop) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => selectSection('maceracao')}
              className={`relative rounded-xl border p-4 min-h-[104px] flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'maceracao'
                  ? 'border-[#c9a227] bg-[#c9a227]/12 shadow-[0_6px_18px_rgba(201,162,39,0.2)] -translate-y-0.5'
                  : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/65 hover:bg-[#c9a227]/8'
              }`}
            >
              {macStats.prontos > 0 && (
                <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded-md bg-[#25D366] text-[#0d0d0d] text-[10px] font-bold tabular-nums">
                  {macStats.prontos} pronto{macStats.prontos > 1 ? 's' : ''}
                </span>
              )}
              <PanelCardFigure
                src={cardMaceracaoImg}
                alt="Figura do módulo de Maceração"
                size="sm"
                fallback={<FlaskConical className="w-6 h-6 text-[#f5d97a]" />}
              />
              <span
                className={`text-xs font-bold tracking-wide ${
                  tab === 'maceracao' ? 'text-white' : 'text-[#f5d97a]'
                }`}
              >
                Maceração
              </span>
            </button>

            <button
              type="button"
              onClick={openNewMaceracao}
              className="rounded-xl border border-[#333333] bg-[#151515] hover:border-[#c9a227]/70 hover:bg-[#c9a227]/10 p-4 min-h-[104px] flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl border border-[#c9a227]/40 bg-[#111111] flex items-center justify-center">
                <PlusCircle className="w-6 h-6 text-[#f5d97a]" />
              </div>
              <span className="text-xs font-bold tracking-wide text-[#f5d97a]">
                Nova Maceração
              </span>
            </button>

            <button
              type="button"
              onClick={openNewCompra}
              className="rounded-xl border border-[#333333] bg-[#151515] hover:border-[#c9a227]/70 hover:bg-[#c9a227]/10 p-4 min-h-[104px] flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer"
            >
              <div className="w-11 h-11 rounded-xl border border-[#ff9800]/40 bg-[#111111] flex items-center justify-center">
                <Receipt className="w-6 h-6 text-[#ff9800]" />
              </div>
              <span className="text-xs font-bold tracking-wide text-[#f5d97a]">
                Nova Compra
              </span>
            </button>

            <button
              type="button"
              onClick={() => selectSection('insumos', { insumosSub: 'custos' })}
              className={`rounded-xl border p-4 min-h-[104px] flex flex-col items-center justify-center gap-2.5 text-center transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'insumos' && insumosSubTab === 'custos'
                  ? 'border-[#c9a227] bg-[#c9a227]/12 shadow-[0_6px_18px_rgba(201,162,39,0.2)] -translate-y-0.5'
                  : 'border-[#333333] bg-[#151515] hover:border-[#c9a227]/65 hover:bg-[#c9a227]/8'
              }`}
            >
              <div className="w-11 h-11 rounded-xl border border-[#25D366]/40 bg-[#111111] flex items-center justify-center">
                <SlidersHorizontal className="w-6 h-6 text-[#25D366]" />
              </div>
              <span
                className={`text-xs font-bold tracking-wide ${
                  tab === 'insumos' && insumosSubTab === 'custos'
                    ? 'text-white'
                    : 'text-[#f5d97a]'
                }`}
              >
                Bases &amp; Frascos
              </span>
            </button>
          </div>

          {/* Row 3: Wide Feature Summary Cards (Insumos & Gastos + Simulador de Custos) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 sm:gap-3">
            <div
              role="button"
              tabIndex={0}
              onClick={() => selectSection('insumos', { insumosSub: 'compras' })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  selectSection('insumos', { insumosSub: 'compras' });
                }
              }}
              className={`rounded-xl border px-4 py-3.5 min-h-[82px] flex items-center justify-between gap-4 text-left transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'insumos' && insumosSubTab === 'compras'
                  ? 'border-[#c9a227] bg-gradient-to-br from-[#c9a227]/18 to-[#151515] shadow-[0_6px_20px_rgba(201,162,39,0.2)]'
                  : 'border-[#c9a227]/35 bg-gradient-to-br from-[#c9a227]/10 to-[#151515] hover:border-[#c9a227]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <PanelCardFigure
                  src={cardInsumosImg}
                  alt="Figura do módulo de Insumos e Gastos"
                  fallback={<Package className="w-6 h-6 text-[#f5d97a]" />}
                />
                <div className="min-w-0">
                  <span
                    className={`block text-xs sm:text-[13px] font-bold tracking-wide ${
                      tab === 'insumos' && insumosSubTab === 'compras'
                        ? 'text-white'
                        : 'text-[#f5d97a]'
                    }`}
                  >
                    Insumos &amp; Gastos
                  </span>
                  <span className="block text-[11px] text-[#999999] leading-snug mt-1">
                    Compras com múltiplos itens, frete, links e balanço total
                  </span>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2.5">
                <div className="text-right">
                  <div className="font-serif text-base sm:text-lg font-bold text-[#f5d97a] tabular-nums whitespace-nowrap">
                    {mostrarValorGasto
                      ? formatCurrency(totalInvestidoInsumos)
                      : 'R$ •••••'}
                  </div>
                  <div className="text-[11px] font-medium text-[#999999] tabular-nums whitespace-nowrap mt-0.5">
                    {compras.length} compra{compras.length === 1 ? '' : 's'} ({totalItensComprados}{' '}
                    ite{totalItensComprados === 1 ? 'm' : 'ns'})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMostrarValorGasto((v) => !v);
                  }}
                  aria-label={
                    mostrarValorGasto ? 'Ocultar valores gastos' : 'Mostrar valores gastos'
                  }
                  title={
                    mostrarValorGasto ? 'Ocultar valores gastos' : 'Mostrar valores gastos'
                  }
                  className="p-2 rounded-lg border border-[#c9a227]/40 bg-[#111111]/90 text-[#f5d97a] hover:border-[#c9a227] hover:bg-[#c9a227]/15 transition-colors cursor-pointer"
                >
                  {mostrarValorGasto ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectSection('simulador')}
              className={`rounded-xl border px-4 py-3.5 min-h-[82px] flex items-center justify-between gap-4 text-left transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'simulador'
                  ? 'border-[#c9a227] bg-gradient-to-br from-[#25D366]/14 via-[#c9a227]/14 to-[#151515] shadow-[0_6px_20px_rgba(201,162,39,0.2)]'
                  : 'border-[#c9a227]/40 bg-gradient-to-br from-[#25D366]/8 via-[#c9a227]/8 to-[#151515] hover:border-[#c9a27]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <PanelCardFigure
                  src={cardSimuladorImg}
                  alt="Figura do módulo Simulador de Custos"
                  fallback={<Calculator className="w-6 h-6 text-[#f5d97a]" />}
                />
                <div className="min-w-0">
                  <span
                    className={`block text-xs sm:text-[13px] font-bold tracking-wide ${
                      tab === 'simulador' ? 'text-white' : 'text-[#f5d97a]'
                    }`}
                  >
                    Simulador de Custos
                  </span>
                  <span className="block text-[11px] text-[#999999] leading-snug mt-1">
                    Teste uma essência (R$ e ml), escolha a base e % para ver 30ml, 50ml, 100ml ou personalizado
                  </span>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="font-serif text-sm sm:text-base font-bold text-[#25D366] tabular-nums whitespace-nowrap">
                  30 · 50 · 100ml+
                </div>
                <div className="text-[11px] font-medium text-[#999999] whitespace-nowrap mt-0.5">
                  Base + Essência + %
                </div>
              </div>
            </button>
          </div>

          {communityPanelVisible && (
            <button
              type="button"
              onClick={() => selectSection('comunidade')}
              className={`w-full rounded-xl border px-4 py-3.5 flex items-center justify-between gap-4 text-left transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'comunidade'
                  ? 'border-[#c9a227] bg-gradient-to-r from-[#c9a227]/18 to-[#151515] shadow-[0_6px_20px_rgba(201,162,39,0.2)]'
                  : 'border-[#c9a227]/35 bg-gradient-to-r from-[#c9a227]/8 to-[#151515] hover:border-[#c9a227]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl border border-[#c9a227]/45 bg-[#111111] flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5 text-[#f5d97a]" />
                </div>
                <div className="min-w-0">
                  <span
                    className={`block text-xs sm:text-[13px] font-bold tracking-wide ${
                      tab === 'comunidade' ? 'text-white' : 'text-[#f5d97a]'
                    }`}
                  >
                    Comunidade · Estudo &amp; Comparativo de Essências
                  </span>
                  <span className="block text-[11px] text-[#999999] leading-snug mt-0.5">
                    Relatos ao vivo (Macerando &amp; Pronto), consenso por casa e compartilhamento opcional de fórmula
                  </span>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-serif text-base sm:text-lg font-bold text-[#f5d97a] tabular-nums whitespace-nowrap">
                  {communityRelatos.length} relato{communityRelatos.length === 1 ? '' : 's'}
                </div>
                <div className="text-[11px] font-medium text-[#7ef3a8] whitespace-nowrap mt-0.5">
                  Ver estudo →
                </div>
              </div>
            </button>
          )}

          {stockSummary.alertCount > 0 && (
            <button
              type="button"
              onClick={() => selectSection('insumos', { insumosSub: 'estoque' })}
              className={`w-full rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer ${
                stockSummary.esgotadoCount > 0
                  ? 'border-[#c94a4a]/65 bg-[#c94a4a]/10 hover:bg-[#c94a4a]/15'
                  : 'border-[#ff9800]/65 bg-[#ff9800]/10 hover:bg-[#ff9800]/15'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    stockSummary.esgotadoCount > 0
                      ? 'border-[#c94a4a]/60 bg-[#c94a4a]/15 text-[#ff8585]'
                      : 'border-[#ff9800]/60 bg-[#ff9800]/15 text-[#ffb74d]'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-white">
                    Alerta de Reposição de Estoque
                  </span>
                  <span className="block text-[11px] text-[#dddddd] mt-0.5 tabular-nums">
                    {[
                      stockSummary.esgotadoCount > 0
                        ? `${stockSummary.esgotadoCount} esgotado${stockSummary.esgotadoCount > 1 ? 's' : ''}`
                        : '',
                      stockSummary.baixoCount > 0
                        ? `${stockSummary.baixoCount} baixo${stockSummary.baixoCount > 1 ? 's' : ''}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
              </div>
              <span className="shrink-0 px-3 py-1.5 rounded-lg border border-[#c9a227]/55 bg-[#151515] text-[11px] font-bold text-[#f5d97a] whitespace-nowrap">
                Ver Estoque
              </span>
            </button>
          )}

          {canAccessAdmin && (
            <button
              type="button"
              onClick={() => selectSection('admin')}
              className={`w-full rounded-xl border px-4 py-3 flex items-center justify-between gap-4 text-left transition-all duration-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:-translate-y-0.5 cursor-pointer ${
                tab === 'admin'
                  ? 'border-[#c9a227] bg-gradient-to-r from-[#c9a227]/18 to-[#151515] shadow-[0_6px_20px_rgba(201,162,39,0.2)]'
                  : 'border-[#c9a227]/35 bg-[#151515] hover:border-[#c9a227]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl border border-[#c9a227]/45 bg-[#111111] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5 text-[#f5d97a]" />
                </div>
                <div className="min-w-0">
                  <span
                    className={`block text-xs sm:text-[13px] font-bold tracking-wide ${
                      tab === 'admin' ? 'text-white' : 'text-[#f5d97a]'
                    }`}
                  >
                    Painel Admin · Controle de Usuários
                  </span>
                  <span className="block text-[11px] text-[#999999] leading-snug mt-0.5">
                    {user.role === 'super_admin'
                      ? 'Super Admin: promova Admins e gerencie banimentos de contas'
                      : 'Admin: gerencie usuários ativos e banimentos'}
                  </span>
                </div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-lg border border-[#c9a227]/50 bg-[#c9a227]/12 text-[11px] font-bold text-[#f5d97a] whitespace-nowrap">
                {user.role === 'super_admin' ? 'Super Admin' : 'Admin'}
              </span>
            </button>
          )}
        </section>

        {tab && (
          <div ref={activeSectionRef} className="scroll-mt-20">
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
                onOpenEtiqueta={(rec) => setEtiquetaMacId(rec.id)}
                onShareCommunity={
                  communityPanelVisible ? (rec) => openPublishCommunity(rec) : undefined
                }
                sharedCommunityMacIds={sharedCommunityMacIds}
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
                focusCustosTarget={custosFocusTarget}
                onNewCompra={openNewCompra}
                onEditCompra={openEditCompra}
                onRepeatCompra={openRepeatCompra}
              />
            )}

            {tab === 'simulador' && (
              <SimuladorCustosView
                uid={user.uid}
                compras={compras}
                costConfig={costConfig}
                onGoToCustos={openCustosAtTarget}
                onUseInNewMaceracao={openFromSimulator}
              />
            )}

            {tab === 'comunidade' && communityPanelVisible && (
              <ComunidadeView
                currentUser={user}
                relatos={communityRelatos}
                customNotices={communityNotices}
                evaluators={communityEvaluators}
                loading={loadingCommunity}
                onOpenPublish={() => openPublishCommunity(null)}
                onEditRelato={openEditCommunityRelato}
                onRevertToClassic={() => toggleLocalCommunityEnabled(false)}
              />
            )}

            {tab === 'admin' && canAccessAdmin && (
              <AdminPanelView
                currentUser={user}
                globalCommunityEnabled={globalCommunityEnabled}
                evaluators={communityEvaluators}
              />
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-[#d4af37]/20 py-5 px-4 text-center text-xs text-[#777777] no-print space-y-2">
        <p>MaceraPro — Maceração, Insumos &amp; Simulador de Custos</p>
        <div>
          <button
            type="button"
            onClick={openAccountModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2c2c2c] bg-[#141414] text-[11px] font-medium text-[#aaaaaa] hover:border-[#c9a227]/60 hover:text-[#f5d97a] transition-colors cursor-pointer"
          >
            <UserCog className="w-3.5 h-3.5" />
            <span>Minha conta / Excluir conta</span>
          </button>
        </div>
      </footer>

      {/* Modals */}
      <MaceracaoModal
        open={macModalOpen}
        uid={user.uid}
        autorNome={user.name}
        compras={compras}
        costConfig={costConfig}
        maceracoes={maceracoes}
        editingRecord={editingMac}
        duplicateSource={duplicateMac}
        simulatorSeed={simulatorSeed}
        onClose={() => setMacModalOpen(false)}
        onSaved={() => setTab('maceracao')}
        onOpenCustos={openCustosAtTarget}
      />

      <MaceracaoFichaModal
        record={fichaRecord}
        uid={user.uid}
        autorNome={user.name}
        compras={compras}
        costConfig={costConfig}
        onClose={() => setFichaMacId(null)}
        onEdit={openEditMaceracao}
        onDuplicate={openDuplicateMaceracao}
        onOpenEtiqueta={(rec) => setEtiquetaMacId(rec.id)}
        onShareCommunity={
          communityPanelVisible ? (rec) => openPublishCommunity(rec) : undefined
        }
        isPublishedInCommunity={
          Boolean(fichaRecord && sharedCommunityMacIds.has(fichaRecord.id))
        }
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

      <PublicarExperienciaModal
        open={publishModalOpen}
        uid={user.uid}
        autorNome={user.name}
        maceracoes={maceracoes}
        initialMac={publishInitialMac}
        editingRelato={editingRelato}
        existingRelatosByMacId={myRelatosByMacId}
        onClose={() => {
          setPublishModalOpen(false);
          setPublishInitialMac(null);
          setEditingRelato(null);
        }}
        onPublished={() => {
          if (communityPanelVisible) setTab('comunidade');
        }}
      />

      <EtiquetaLoteModal
        record={etiquetaRecord}
        onClose={() => setEtiquetaMacId(null)}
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

      {showFirstLoginModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-insumos-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c9a227]/60 bg-[#151515] p-6 shadow-[0_20px_50px_rgba(0,0,0,0.75)] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl border border-[#c9a227]/50 bg-[#c9a227]/15 flex items-center justify-center shrink-0">
                <Package className="w-5 h-5 text-[#f5d97a]" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
                  Primeiro Acesso · MaceraPro
                </p>
                <h2
                  id="welcome-insumos-title"
                  className="font-serif text-xl font-bold text-[#f5d97a]"
                >
                  Cadastre seus insumos primeiro
                </h2>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#dddddd] leading-relaxed">
              Para que o seu MaceraPro funcione com{' '}
              <strong className="text-[#f5d97a]">100% de eficácia</strong>, é
              necessário cadastrar todos os seus insumos logo no início
              (essências, álcool/bases, aditivos, frascos e embalagens).
            </p>

            <div className="p-3 rounded-xl border border-[#2a2a2a] bg-[#111111] text-[11px] text-[#aaaaaa] leading-relaxed">
              Com os insumos registrados, os custos das bases, o Simulador de
              Custos e as Fichas de Maceração serão preenchidos e calculados
              automaticamente com o último preço pago. Esta mensagem aparece
              somente neste primeiro acesso.
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => dismissFirstLoginModal(false)}
                className="px-4 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs font-semibold text-[#cccccc] hover:text-white hover:border-[#555555] cursor-pointer transition-all duration-150"
              >
                Entendi
              </button>
              <button
                type="button"
                onClick={() => dismissFirstLoginModal(true)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-b from-[#f5d97a] to-[#c9a227] text-[#0d0d0d] text-xs font-bold shadow-[0_4px_14px_rgba(201,162,39,0.22),inset_0_1px_0_rgba(255,255,255,0.4)] hover:brightness-105 cursor-pointer transition-all duration-150"
              >
                Cadastrar Insumos agora
              </button>
            </div>
          </div>
        </div>
      )}
      {accountModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAccountModal();
          }}
        >
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[#c9a227]/50 bg-[#151515] p-5 sm:p-6 shadow-[0_20px_50px_rgba(0,0,0,0.8)] space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl border border-[#c9a227]/45 bg-[#c9a227]/12 flex items-center justify-center shrink-0">
                  <UserCog className="w-5 h-5 text-[#f5d97a]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
                    Minha Conta
                  </p>
                  <h2
                    id="account-modal-title"
                    className="font-serif text-lg sm:text-xl font-bold text-[#f5d97a] truncate"
                  >
                    {user.name || 'Perfumista'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={closeAccountModal}
                disabled={deletingAccount}
                aria-label="Fechar janela da conta"
                className="p-2 rounded-lg border border-[#333333] text-[#aaaaaa] hover:text-white hover:border-[#555555] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl border border-[#2a2a2a] bg-[#111111] space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#888888]">E-mail</span>
                <span className="text-[#eeeeee] font-medium truncate">
                  {user.email || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#888888]">Perfil</span>
                <span className="px-2 py-0.5 rounded-md border border-[#c9a227]/40 bg-[#c9a227]/10 text-[#f5d97a] text-[11px] font-semibold">
                  {user.role === 'super_admin'
                    ? 'Super Admin'
                    : user.role === 'admin'
                      ? 'Admin'
                      : 'Comunidade'}
                </span>
              </div>
            </div>

            {/* Reversible Layout / Community Panel Toggle */}
            <div className="p-3.5 rounded-xl border border-[#c9a227]/40 bg-[#111111] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#f5d97a] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Painel da Comunidade (Estudo)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                    communityPanelVisible
                      ? 'border-[#25D366]/60 bg-[#25D366]/15 text-[#7ef3a8]'
                      : 'border-[#ff9800]/60 bg-[#ff9800]/15 text-[#ffd48a]'
                  }`}
                >
                  {!globalCommunityEnabled
                    ? 'Desativado pelo Admin'
                    : localCommunityEnabled
                      ? 'Ativo'
                      : 'Layout Clássico'}
                </span>
              </div>
              <p className="text-[11px] text-[#aaaaaa] leading-relaxed">
                {!globalCommunityEnabled
                  ? 'Um administrador desativou o Painel da Comunidade globalmente. Você pode reativá-lo no Painel Admin.'
                  : 'Se preferir usar o MaceraPro exatamente como era antes, oculte o painel da comunidade aqui. Nada será apagado.'}
              </p>
              {globalCommunityEnabled && (
                <button
                  type="button"
                  onClick={() => toggleLocalCommunityEnabled(!localCommunityEnabled)}
                  className={`w-full min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                    localCommunityEnabled
                      ? 'border-[#ff9800]/65 bg-[#ff9800]/10 text-[#ffd48a] hover:bg-[#ff9800] hover:text-[#0d0d0d]'
                      : 'border-[#25D366]/65 bg-[#25D366]/12 text-[#7ef3a8] hover:bg-[#25D366] hover:text-[#0d0d0d]'
                  }`}
                >
                  {localCommunityEnabled
                    ? 'Voltar ao layout anterior (ocultar Comunidade)'
                    : 'Reativar Painel da Comunidade'}
                </button>
              )}
            </div>

            {user.role === 'super_admin' ? (
              <div className="rounded-xl border border-[#c9a227]/40 bg-[#c9a227]/8 p-4 text-xs text-[#dddddd] leading-relaxed">
                A conta de <strong className="text-[#f5d97a]">Super Admin</strong> é protegida para manter a administração da comunidade ativa.
              </div>
            ) : (
              <div className="rounded-xl border border-[#c94a4a]/45 bg-[#c94a4a]/8 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#ff6b6b] shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-xs sm:text-sm font-bold text-[#ff8585]">
                      {confirmDeleteStep
                        ? 'Tem certeza que deseja excluir sua conta?'
                        : 'Excluir minha conta'}
                    </h3>
                    <p className="text-xs text-[#dddddd] leading-relaxed">
                      {confirmDeleteStep
                        ? 'Todos os seus registros (compras, insumos, configurações, macerações, diários e fichas compartilhadas) serão apagados permanentemente. Você poderá retornar ao MaceraPro quando quiser, porém terá que cadastrar tudo de novo.'
                        : 'Se não quiser mais fazer parte da comunidade, você pode excluir sua conta e apagar seus dados. Você poderá retornar quando quiser, porém terá que cadastrar tudo de novo.'}
                    </p>
                  </div>
                </div>

                {deleteAccountError && (
                  <div className="p-2.5 rounded-lg border border-[#c94a4a] bg-[#c94a4a]/15 text-[11px] text-[#ffb3b3] leading-relaxed">
                    {deleteAccountError}
                  </div>
                )}

                {!confirmDeleteStep ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteAccountError(null);
                      setConfirmDeleteStep(true);
                    }}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#c94a4a]/75 bg-[#151515] text-xs font-bold text-[#ff7b7b] hover:bg-[#c94a4a] hover:text-white transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir minha conta</span>
                  </button>
                ) : (
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={() => {
                        setConfirmDeleteStep(false);
                        setDeleteAccountError(null);
                      }}
                      className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-xl border border-[#3a3a3a] bg-[#141414] text-xs font-semibold text-[#dddddd] hover:text-white cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={handleDeleteAccount}
                      className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#c94a4a] text-white text-xs font-bold hover:brightness-110 transition-all cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>
                        {deletingAccount ? 'Excluindo conta...' : 'Sim, excluir tudo agora'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ConnectivityBanner() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [reconnected, setReconnected] = useState(false);
  const wasOfflineRef = useRef(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (timer) clearTimeout(timer);
      wasOfflineRef.current = true;
      setReconnected(false);
      setIsOnline(false);
    };

    const handleOnline = () => {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setReconnected(true);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setReconnected(false), 5000);
      }
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (isOnline && !reconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-[80] w-full border-b px-3 sm:px-6 py-2.5 text-xs font-semibold flex items-center justify-between gap-2 shadow-md no-print ${
        !isOnline
          ? 'border-[#ff9800]/60 bg-[#2a1a05] text-[#ffd48a]'
          : 'border-[#25D366]/60 bg-[#0b2616] text-[#9ff4be]'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 mx-auto max-w-[1240px] w-full">
        {!isOnline ? (
          <>
            <WifiOff className="w-4 h-4 text-[#ff9800] shrink-0" />
            <span className="leading-snug">
              Sem conexão com a internet. Algumas alterações podem aguardar a reconexão para sincronizar.
            </span>
          </>
        ) : (
          <>
            <Wifi className="w-4 h-4 text-[#25D366] shrink-0" />
            <span className="leading-snug flex-1">
              Conexão com a internet restabelecida! Tudo pronto para sincronizar.
            </span>
            <button
              type="button"
              onClick={() => setReconnected(false)}
              aria-label="Fechar aviso de reconexão"
              className="p-1 rounded-md hover:bg-white/10 text-[#9ff4be] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function AppToastHost() {
  const [toasts, setToasts] = useState<AppToastMessage[]>([]);

  useEffect(() => {
    const timers = new Map<number, ReturnType<typeof setTimeout>>();

    const unsub = subscribeAppToasts((toast) => {
      setToasts((prev) => [...prev.slice(-2), toast]);
      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
        timers.delete(toast.id);
      }, toast.durationMs);
      timers.set(toast.id, timer);
    });

    return () => {
      unsub();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-sm z-[75] flex flex-col gap-2 pointer-events-none no-print"
    >
      {toasts.map((toast) => {
        const toneStyles =
          toast.tone === 'error'
            ? 'border-[#c94a4a]/80 bg-[#230e0e] text-[#ffb3b3]'
            : toast.tone === 'warning'
              ? 'border-[#ff9800]/80 bg-[#241606] text-[#ffd48a]'
              : toast.tone === 'info'
                ? 'border-[#4a90e2]/80 bg-[#0d1c2e] text-[#bddbff]'
                : 'border-[#25D366]/80 bg-[#0b2315] text-[#b4f8cc]';

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto rounded-xl border px-3.5 py-3 shadow-[0_12px_30px_rgba(0,0,0,0.65)] backdrop-blur-sm flex items-start gap-2.5 text-xs font-semibold ${toneStyles}`}
          >
            {toast.tone === 'error' || toast.tone === 'warning' ? (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== toast.id))
              }
              aria-label="Fechar notificação"
              className="p-0.5 rounded hover:bg-white/10 opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ConnectivityBanner />
      <AppShell />
      <AppToastHost />
    </ErrorBoundary>
  );
}
