import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Crown,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Star,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  AppUserProfile,
  SUPER_ADMIN_EMAIL,
  fetchAdminUsersList,
  removeDeletedUserNotice,
  setCommunityEvaluatorBadge,
  setGlobalCommunityEnabled,
  setUserAdminRole,
  setUserBannedStatus,
} from '../lib/atelierFirestore';
import { formatPtBrDateUTC, formatTitleCase } from '../lib/costEngine';
import { onTitleCaseChange } from '../lib/titleCaseInput';
import { notifyAppToast } from '../lib/toastBus';
import { AdminUserSummary, CommunityEvaluatorBadge } from '../types/atelier';

interface AdminPanelViewProps {
  currentUser: AppUserProfile;
  globalCommunityEnabled?: boolean;
  evaluators?: Record<string, CommunityEvaluatorBadge>;
}

type AdminUserFilter = 'todos' | 'ativos' | 'admins' | 'banidos';

function formatAdminError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        return `${fallback} (${parsed.error}).`;
      }
    } catch {
      // fallback
    }
  }
  return raw || fallback;
}

function formatDateTimePtBr(iso: string | null): string {
  if (!iso) return '—';
  const datePart = formatPtBrDateUTC(iso);
  if (!datePart) return '—';
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return datePart;
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart} às ${hh}:${mm}`;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  currentUser,
  globalCommunityEnabled = true,
  evaluators = {},
}) => {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<AdminUserFilter>('todos');
  const [search, setSearch] = useState('');

  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [togglingCommunity, setTogglingCommunity] = useState(false);
  const [banPromptUid, setBanPromptUid] = useState<string | null>(null);
  const [banReason, setBanReason] = useState('');

  const isSuperAdmin = currentUser.role === 'super_admin';

  const loadUsers = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const list = await fetchAdminUsersList();
      setUsers(list);
    } catch (err) {
      setError(formatAdminError(err, 'Não foi possível carregar a lista de usuários.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers(false);
  }, [loadUsers]);

  const stats = useMemo(() => {
    const activeAccounts = users.filter((u) => !u.deletedBySelf);
    const total = activeAccounts.length;
    const banidos = activeAccounts.filter(
      (u) => u.banned && u.role !== 'super_admin'
    ).length;
    const ativos = total - banidos;
    const admins = activeAccounts.filter(
      (u) => u.role === 'admin' || u.role === 'super_admin'
    ).length;
    return { total, ativos, admins, banidos };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (
        filter === 'ativos' &&
        (u.deletedBySelf || (u.banned && u.role !== 'super_admin'))
      ) {
        return false;
      }
      if (
        filter === 'banidos' &&
        (u.deletedBySelf || !u.banned || u.role === 'super_admin')
      ) {
        return false;
      }
      if (
        filter === 'admins' &&
        (u.deletedBySelf || (u.role !== 'admin' && u.role !== 'super_admin'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, filter, search]);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleToggleAdmin = async (target: AdminUserSummary, makeAdmin: boolean) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      await setUserAdminRole(currentUser, target, makeAdmin);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid ? { ...u, role: makeAdmin ? 'admin' : 'user' } : u
        )
      );
      const msg = makeAdmin
        ? `${target.displayName} promovido a Admin.`
        : `${target.displayName} removido da função de Admin.`;
      showToast(msg);
      notifyAppToast(`Alteração salva: ${msg}`);
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao atualizar permissão do usuário.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleBanSubmit = async (target: AdminUserSummary) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      const cleanReason = formatTitleCase(banReason);
      await setUserBannedStatus(currentUser, target, true, cleanReason);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                banned: true,
                bannedReason: cleanReason,
                bannedBy: currentUser.uid,
                bannedAt: new Date().toISOString(),
              }
            : u
        )
      );
      setBanPromptUid(null);
      setBanReason('');
      const msg = `${target.displayName} foi banido.`;
      showToast(msg);
      notifyAppToast(`Alteração salva: ${msg}`);
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao banir usuário.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleUnban = async (target: AdminUserSummary) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      await setUserBannedStatus(currentUser, target, false, '');
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? {
                ...u,
                banned: false,
                bannedReason: '',
                bannedBy: '',
                bannedAt: null,
              }
            : u
        )
      );
      const msg = `${target.displayName} foi desbanido.`;
      showToast(msg);
      notifyAppToast(`Alteração salva: ${msg}`);
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao desbanir usuário.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveDeletedUser = async (target: AdminUserSummary) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      await removeDeletedUserNotice(currentUser, target);
      setUsers((prev) => prev.filter((u) => u.uid !== target.uid));
      const msg = `Registro de conta excluída (${target.displayName}) removido do painel.`;
      showToast(msg);
      notifyAppToast(msg);
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao remover registro do painel.'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleGlobalCommunity = async () => {
    setError(null);
    setTogglingCommunity(true);
    try {
      const next = !globalCommunityEnabled;
      await setGlobalCommunityEnabled(currentUser, next);
      const msg = next
        ? 'Painel da Comunidade reativado para todos os usuários.'
        : 'Painel da Comunidade ocultado globalmente (layout clássico restaurado).';
      showToast(msg);
      notifyAppToast(msg, 'info');
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao atualizar configuração do Painel da Comunidade.'));
    } finally {
      setTogglingCommunity(false);
    }
  };

  const handleToggleReferenceEvaluator = async (
    target: AdminUserSummary,
    makeRef: boolean
  ) => {
    setError(null);
    setBusyUid(target.uid);
    try {
      await setCommunityEvaluatorBadge(currentUser, target.uid, makeRef);
      const msg = makeRef
        ? `${target.displayName} marcado como ★ Avaliador de Referência.`
        : `Selo ★ Referência removido de ${target.displayName}.`;
      showToast(msg);
      notifyAppToast(msg);
    } catch (err) {
      setError(formatAdminError(err, 'Erro ao atualizar selo de referência.'));
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#d4af37]/25 pb-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs uppercase tracking-[0.16em] text-[#c9a227] font-semibold">
              Controle de Acessos & Permissões
            </p>
            {isSuperAdmin ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-[#c9a227]/60 bg-[#c9a227]/15 text-[11px] font-bold text-[#f5d97a]">
                <Crown className="w-3 h-3" />
                Super Admin ({SUPER_ADMIN_EMAIL})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-[#4a90e2]/60 bg-[#4a90e2]/15 text-[11px] font-bold text-[#7bb4f5]">
                <ShieldCheck className="w-3 h-3" />
                Admin
              </span>
            )}
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#f5d97a]">
            Painel Admin
          </h1>
          <p className="text-xs text-[#999999]">
            {isSuperAdmin
              ? 'Como Super Admin, você tem autoridade máxima: pode promover/remover Admins e banir ou desbanir qualquer conta, mantendo sua conta protegida.'
              : 'Como Admin, você pode banir ou desbanir usuários comuns. Apenas o Super Admin pode gerenciar outros Admins.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadUsers(true)}
          disabled={refreshing || loading}
          className="px-4 py-2.5 rounded-xl border border-[#c9a227] bg-[#c9a227]/15 text-xs font-bold text-[#f5d97a] hover:bg-[#c9a227] hover:text-[#0d0d0d] disabled:opacity-50 inline-flex items-center gap-2 transition-all duration-150 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl border border-[#333333] bg-[#151515]">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Total de contas
          </p>
          <p className="font-serif text-3xl font-bold text-[#f5d97a] tabular-nums mt-1">
            {stats.total}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#25D366]/40 bg-[#25D366]/8">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Usuários ativos
          </p>
          <p className="font-serif text-3xl font-bold text-[#25D366] tabular-nums mt-1">
            {stats.ativos}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#4a90e2]/45 bg-[#4a90e2]/10">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Admins
          </p>
          <p className="font-serif text-3xl font-bold text-[#7bb4f5] tabular-nums mt-1">
            {stats.admins}
          </p>
        </div>
        <div className="p-4 rounded-xl border border-[#c94a4a]/45 bg-[#c94a4a]/10">
          <p className="text-[11px] uppercase tracking-wider text-[#999999] font-semibold">
            Banidos
          </p>
          <p className="font-serif text-3xl font-bold text-[#ff6b6b] tabular-nums mt-1">
            {stats.banidos}
          </p>
        </div>
      </div>

      {/* Global Reversible Community Toggle */}
      <div className="p-4 rounded-xl border border-[#c9a227]/40 bg-[#151515] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#f5d97a]" />
            <p className="text-xs sm:text-sm font-bold text-[#f5d97a]">
              Painel da Comunidade (Estudo de Essências) — Controle Global
            </p>
            <span
              className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                globalCommunityEnabled
                  ? 'border-[#25D366]/60 bg-[#25D366]/15 text-[#7ef3a8]'
                  : 'border-[#ff9800]/60 bg-[#ff9800]/15 text-[#ffd48a]'
              }`}
            >
              {globalCommunityEnabled ? 'Ativo' : 'Oculto (Clássico)'}
            </span>
          </div>
          <p className="text-[11px] text-[#aaaaaa] leading-relaxed">
            Se não curtir ou quiser restaurar o visual antigo para toda a comunidade, desative aqui sem perder nenhum dado.
          </p>
        </div>
        <button
          type="button"
          disabled={togglingCommunity}
          onClick={handleToggleGlobalCommunity}
          className={`min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold shrink-0 cursor-pointer transition-colors disabled:opacity-50 ${
            globalCommunityEnabled
              ? 'border-[#ff9800]/70 bg-[#ff9800]/12 text-[#ffd48a] hover:bg-[#ff9800] hover:text-[#0d0d0d]'
              : 'border-[#25D366]/70 bg-[#25D366]/15 text-[#7ef3a8] hover:bg-[#25D366] hover:text-[#0d0d0d]'
          }`}
        >
          {togglingCommunity
            ? 'Salvando...'
            : globalCommunityEnabled
              ? 'Desativar para Todos (Layout Clássico)'
              : 'Reativar Painel da Comunidade'}
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
          {error}
        </div>
      )}

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl border border-[#25D366]/60 bg-[#25D366]/10 text-xs text-[#25D366] font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'todos', label: `Todos (${stats.total})` },
              { id: 'ativos', label: `Ativos (${stats.ativos})` },
              { id: 'admins', label: `Admins (${stats.admins})` },
              { id: 'banidos', label: `Banidos (${stats.banidos})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all duration-150 ${
                filter === f.id
                  ? 'bg-[#c9a227] text-[#0d0d0d] border-[#c9a227] shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                  : 'bg-[#151515] text-[#aaaaaa] border-[#3a3a3a] hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoCapitalize="words"
            value={search}
            onChange={(e) => onTitleCaseChange(e, setSearch)}
            placeholder="Buscar por nome, e-mail ou UID..."
            className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#3a3a3a] bg-[#111111] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c9a227]"
          />
        </div>
      </div>

      {/* Users List */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#888888]">
          Carregando usuários cadastrados...
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="p-10 rounded-xl border border-[#333333] bg-[#151515] text-center space-y-2">
          <Users className="w-8 h-8 text-[#c9a227] mx-auto" />
          <p className="font-serif text-xl font-bold text-[#f5d97a]">
            Nenhum usuário encontrado
          </p>
          <p className="text-xs text-[#999999]">
            Tente ajustar a busca ou os filtros acima.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredUsers.map((u) => {
            const isTargetSelf = u.uid === currentUser.uid;
            const isTargetSuper = u.role === 'super_admin';
            const isTargetAdmin = u.role === 'admin';
            const isBusy = busyUid === u.uid;
            const showingBanPrompt = banPromptUid === u.uid;

            if (u.deletedBySelf) {
              return (
                <article
                  key={u.uid}
                  className="p-4 sm:p-5 rounded-xl border border-[#ff9800]/45 bg-[#151515] flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl border border-[#ff9800]/45 bg-[#ff9800]/12 flex items-center justify-center shrink-0 mt-0.5">
                      <UserX className="w-4 h-4 text-[#ff9800]" />
                    </div>
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs sm:text-sm font-bold text-[#ffd48a] leading-snug">
                        {u.displayName} excluiu a própria conta
                      </p>
                      <p className="text-[11px] text-[#bbbbbb] leading-relaxed">
                        Este usuário saiu da comunidade e apagou seus dados
                        {u.deletedAt ? ` em ${formatDateTimePtBr(u.deletedAt)}` : ''}.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRemoveDeletedUser(u)}
                    aria-label={`Remover aviso de ${u.displayName}`}
                    title="Excluir do painel"
                    className="shrink-0 min-w-[44px] min-h-[44px] px-3 py-2 rounded-xl border border-[#c94a4a]/70 bg-[#c94a4a]/12 text-[#ff7b7b] hover:bg-[#c94a4a] hover:text-white transition-all duration-150 inline-flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">
                      {isBusy ? 'Removendo...' : 'Excluir'}
                    </span>
                  </button>
                </article>
              );
            }

            const canToggleAdmin = isSuperAdmin && !isTargetSuper && !isTargetSelf;
            const canBanOrUnban =
              !isTargetSuper &&
              !isTargetSelf &&
              (isSuperAdmin || (currentUser.role === 'admin' && u.role === 'user'));

            return (
              <article
                key={u.uid}
                className={`p-4 sm:p-5 rounded-xl border bg-[#151515] space-y-3 ${
                  u.banned && !isTargetSuper
                    ? 'border-[#c94a4a]/60'
                    : isTargetSuper
                      ? 'border-[#c9a227]/60'
                      : 'border-[#333333]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-lg sm:text-xl font-bold text-[#f5d97a] truncate">
                        {u.displayName}
                      </h2>
                      {isTargetSelf && (
                        <span className="px-2 py-0.5 rounded-md border border-[#3a3a3a] bg-[#111111] text-[10px] font-bold text-[#cccccc]">
                          Você
                        </span>
                      )}

                      {isTargetSuper ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#c9a227]/60 bg-[#c9a227]/15 text-[10px] font-bold text-[#f5d97a]">
                          <Crown className="w-3 h-3" />
                          Super Admin
                        </span>
                      ) : isTargetAdmin ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#4a90e2]/60 bg-[#4a90e2]/15 text-[10px] font-bold text-[#7bb4f5]">
                          <Shield className="w-3 h-3" />
                          Admin
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-md border border-[#333333] bg-[#111111] text-[10px] font-semibold text-[#999999]">
                          Usuário
                        </span>
                      )}

                      {u.banned && !isTargetSuper ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#c94a4a]/60 bg-[#c94a4a]/15 text-[10px] font-bold text-[#ff6b6b]">
                          <Ban className="w-3 h-3" />
                          Banido
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#25D366]/50 bg-[#25D366]/10 text-[10px] font-bold text-[#25D366]">
                          <UserCheck className="w-3 h-3" />
                          Ativo
                        </span>
                      )}

                      {evaluators[u.uid] && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#c9a227]/65 bg-[#c9a227]/15 text-[10px] font-bold text-[#f5d97a]">
                          <Star className="w-3 h-3 fill-[#f5d97a]" />
                          Referência
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#cccccc] break-all">
                      {u.email || <span className="text-[#777777] italic">E-mail não registrado</span>}
                    </p>
                    <p className="text-[11px] font-mono text-[#888888] tabular-nums">
                      Cadastro: {formatPtBrDateUTC(u.createdAt) || '—'} · Último acesso:{' '}
                      {formatDateTimePtBr(u.lastSeenAt || u.updatedAt)}
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isTargetSuper && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#c9a227]/40 bg-[#111111] text-[11px] font-semibold text-[#f5d97a]">
                        <Lock className="w-3.5 h-3.5" />
                        Protegido · Super Admin (não pode ser banido)
                      </span>
                    )}

                    {!isTargetSuper && currentUser.role === 'admin' && isTargetAdmin && !isTargetSelf && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#333333] bg-[#111111] text-[11px] font-semibold text-[#999999]">
                        <Lock className="w-3.5 h-3.5" />
                        Admin (gerenciado pelo Super Admin)
                      </span>
                    )}

                    {canToggleAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleAdmin(u, !isTargetAdmin)}
                        className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 ${
                          isTargetAdmin
                            ? 'border-[#ff9800]/70 bg-[#ff9800]/10 text-[#ff9800] hover:bg-[#ff9800] hover:text-[#0d0d0d]'
                            : 'border-[#4a90e2]/70 bg-[#4a90e2]/15 text-[#7bb4f5] hover:bg-[#4a90e2] hover:text-white'
                        }`}
                      >
                        {isTargetAdmin ? (
                          <>
                            <ShieldOff className="w-3.5 h-3.5" />
                            Remover Admin
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Promover a Admin
                          </>
                        )}
                      </button>
                    )}

                    {!u.banned && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleToggleReferenceEvaluator(u, !Boolean(evaluators[u.uid]))
                        }
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 cursor-pointer disabled:opacity-50 ${
                          evaluators[u.uid]
                            ? 'border-[#c9a227] bg-[#c9a227]/20 text-[#f5d97a] hover:bg-[#c9a227]/30'
                            : 'border-[#3a3a3a] bg-[#111111] text-[#cccccc] hover:border-[#c9a227]/70 hover:text-[#f5d97a]'
                        }`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            evaluators[u.uid] ? 'fill-[#f5d97a]' : ''
                          }`}
                        />
                        {evaluators[u.uid] ? 'Remover ★ Ref.' : 'Marcar ★ Ref.'}
                      </button>
                    )}

                    {canBanOrUnban && !u.banned && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          if (showingBanPrompt) {
                            setBanPromptUid(null);
                            setBanReason('');
                          } else {
                            setBanPromptUid(u.uid);
                            setBanReason('');
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl border border-[#c94a4a]/80 bg-[#c94a4a]/15 text-xs font-semibold text-[#ff6b6b] hover:bg-[#c94a4a] hover:text-white transition-all duration-150 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Banir
                      </button>
                    )}

                    {canBanOrUnban && u.banned && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUnban(u)}
                        className="px-3.5 py-2 rounded-xl border border-[#25D366]/80 bg-[#25D366]/15 text-xs font-semibold text-[#25D366] hover:bg-[#25D366] hover:text-[#0d0d0d] transition-all duration-150 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Desbanir
                      </button>
                    )}
                  </div>
                </div>

                {u.banned && !isTargetSuper && u.bannedReason && (
                  <div className="rounded-lg border border-[#c94a4a]/40 bg-[#111111] px-3 py-2 text-xs text-[#dddddd]">
                    <span className="text-[#ff6b6b] font-semibold">Motivo do banimento: </span>
                    {u.bannedReason}
                  </div>
                )}

                {showingBanPrompt && (
                  <div className="rounded-xl border border-[#c94a4a]/60 bg-[#111111] p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-[#ff6b6b]">
                      Confirmar banimento de {u.displayName} ({u.email || u.uid})
                    </p>
                    <input
                      type="text"
                      autoCapitalize="words"
                      value={banReason}
                      onChange={(e) => onTitleCaseChange(e, setBanReason)}
                      maxLength={300}
                      placeholder="Motivo do banimento (opcional)"
                      className="w-full px-3 py-2 rounded-lg border border-[#3a3a3a] bg-[#151515] text-xs text-white placeholder:text-[#666666] focus:outline-none focus:border-[#c94a4a]"
                    />
                    <div className="flex flex-wrap items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setBanPromptUid(null);
                          setBanReason('');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#3a3a3a] text-xs font-semibold text-[#bbbbbb] hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleBanSubmit(u)}
                        className="px-4 py-1.5 rounded-lg bg-[#c94a4a] text-white text-xs font-bold hover:brightness-110 disabled:opacity-50 cursor-pointer"
                      >
                        {isBusy ? 'Banindo...' : 'Confirmar Banimento'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
