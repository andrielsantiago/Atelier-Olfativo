import { User, deleteUser, signOut } from 'firebase/auth';
import {
  FieldValue,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import {
  buildSanitizedCommunityRelatoInput,
  houseSlugify,
} from './communityEngine';
import {
  criarConfigCustosPadrao,
  extrairFontesCompartilhaveis,
  garantirConfigCustos,
  safeExternalUrl,
  sanitizeNumericRecordMap,
  toInputDateUTC,
} from './costEngine';
import {
  AdminUserSummary,
  CommunityEvaluatorBadge,
  CommunityFeatureConfig,
  CommunityHouseNotice,
  CommunityHouseNoticeLevel,
  CommunityRelato,
  CommunityRelatoDraftInput,
  CommunityVerdict,
  CostProductionConfig,
  DiarioMacEntry,
  InsumoCategoriaId,
  InsumoCompra,
  MaceracaoRecord,
  SharedFichaRecord,
  SharedInsumoSource,
  TamanhoML,
  UserRole,
} from '../types/atelier';

export const SUPER_ADMIN_EMAIL = 'ewerton.andriel@gmail.com';

export function isSuperAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export interface AppUserProfile {
  uid: string;
  name: string;
  email: string;
  stockModuleEnabled: boolean;
  welcomeInsumosSeen: boolean;
  role: UserRole;
  banned: boolean;
  bannedReason: string;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function toOptionalIsoString(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return null;
}

/**
 * Strips `undefined` recursively from plain objects/arrays because Firestore rejects `undefined`.
 * Preserves Firestore sentinels (`FieldValue` such as `serverTimestamp()`) and `Timestamp`/`Date` instances.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === 'object' &&
    !(value instanceof Timestamp) &&
    !(value instanceof FieldValue) &&
    !(value instanceof Date)
  ) {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function generateDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`;
}

function clampNum(val: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function clampInt(val: number, min: number, max: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function mapDiarioEntriesFromDoc(rawDiario: unknown): DiarioMacEntry[] {
  if (!Array.isArray(rawDiario)) return [];
  return rawDiario.slice(0, 100).map((entry: Record<string, unknown>) => {
    const out: DiarioMacEntry = {
      titulo: String(entry?.titulo || ''),
      texto: String(entry?.texto || ''),
      data: toIsoString(entry?.data),
    };
    const marco = Number(entry?.marcoDias);
    if (Number.isFinite(marco) && marco > 0) {
      out.marcoDias = clampInt(marco, 1, 3650);
    }
    const estagio = String(entry?.estagio || '').trim().slice(0, 60);
    if (estagio) out.estagio = estagio;
    const aspecto = String(entry?.aspecto || '').trim().slice(0, 60);
    if (aspecto) out.aspecto = aspecto;
    return out;
  });
}

function sanitizeDiarioEntriesForSave(diario: DiarioMacEntry[]): DiarioMacEntry[] {
  return (diario || []).slice(0, 100).map((d) => {
    const out: DiarioMacEntry = {
      titulo: String(d.titulo || '').trim().slice(0, 100),
      texto: String(d.texto || '').trim().slice(0, 600),
      data: String(d.data || new Date().toISOString()).slice(0, 40),
    };
    if (d.marcoDias !== undefined && Number.isFinite(Number(d.marcoDias)) && Number(d.marcoDias) > 0) {
      out.marcoDias = clampInt(Number(d.marcoDias), 1, 3650);
    }
    const estagio = String(d.estagio || '').trim().slice(0, 60);
    if (estagio) out.estagio = estagio;
    const aspecto = String(d.aspecto || '').trim().slice(0, 60);
    if (aspecto) out.aspecto = aspecto;
    return out;
  });
}

export async function ensureUserProfile(user: User): Promise<AppUserProfile> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const displayName = (
      user.displayName ||
      user.email?.split('@')[0] ||
      'Perfumista'
    ).slice(0, 120);
    const email = (user.email || '').slice(0, 200);
    const superAdmin = isSuperAdminEmail(email);

    let stockModuleEnabled = true;
    let welcomeInsumosSeen = true;
    let banned = false;
    let bannedReason = '';
    let resolvedName = displayName;

    if (!snap.exists()) {
      welcomeInsumosSeen = false;
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        stockModuleEnabled: true,
        welcomeInsumosSeen: false,
        role: superAdmin ? 'super_admin' : 'user',
        banned: false,
        bannedReason: '',
        bannedBy: '',
        bannedAt: null,
        deletedBySelf: false,
        deletedAt: null,
        lastSeenAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      const wasDeletedBySelf = Boolean(data.deletedBySelf);

      if (wasDeletedBySelf) {
        stockModuleEnabled = true;
        welcomeInsumosSeen = false;
        resolvedName = displayName;
        banned = false;
        bannedReason = '';

        await updateDoc(userRef, {
          displayName,
          stockModuleEnabled: true,
          welcomeInsumosSeen: false,
          deletedBySelf: false,
          deletedAt: null,
          role: superAdmin ? 'super_admin' : 'user',
          banned: false,
          bannedReason: '',
          bannedBy: '',
          bannedAt: null,
          lastSeenAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        stockModuleEnabled = Boolean(data.stockModuleEnabled);
        welcomeInsumosSeen =
          'welcomeInsumosSeen' in data ? Boolean(data.welcomeInsumosSeen) : true;
        resolvedName = String(data.displayName || displayName);
        banned = superAdmin ? false : Boolean(data.banned);
        bannedReason = superAdmin ? '' : String(data.bannedReason || '');

        if (superAdmin && (data.role !== 'super_admin' || data.banned === true)) {
          await updateDoc(userRef, {
            role: 'super_admin',
            banned: false,
            deletedBySelf: false,
            deletedAt: null,
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (!banned) {
          await updateDoc(userRef, {
            lastSeenAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    const privRef = doc(db, 'users', user.uid, 'private', 'info');
    const privSnap = await getDoc(privRef);
    if (!privSnap.exists()) {
      await setDoc(privRef, {
        uid: user.uid,
        email,
        updatedAt: serverTimestamp(),
      });
    } else if (email && privSnap.data().email !== email) {
      await updateDoc(privRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }

    let role: UserRole = superAdmin ? 'super_admin' : 'user';
    if (!superAdmin) {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) {
        role = 'admin';
      }
    }

    return {
      uid: user.uid,
      name: resolvedName,
      email,
      stockModuleEnabled,
      welcomeInsumosSeen,
      role,
      banned,
      bannedReason,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `${userPath} | ${privatePath}`
    );
  }
}

export async function markWelcomeInsumosSeen(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      welcomeInsumosSeen: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function deleteCurrentUserAccount(uid: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || fbUser.uid !== uid) {
    throw new Error('Sessão inválida. Entre novamente antes de excluir a conta.');
  }
  if (isSuperAdminEmail(fbUser.email)) {
    throw new Error('A conta do Super Admin é protegida e não pode ser excluída.');
  }

  try {
    const [comprasSnap, costSnap, macSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'users', uid, 'insumoCompras'), where('ownerId', '==', uid))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'costConfig'), where('ownerId', '==', uid))
      ),
      getDocs(
        query(collection(db, 'users', uid, 'maceracoes'), where('ownerId', '==', uid))
      ),
    ]);

    const refsToDelete = [
      ...comprasSnap.docs.map((d) => d.ref),
      ...costSnap.docs.map((d) => d.ref),
      ...macSnap.docs.map((d) => d.ref),
    ];

    const shareTokens = macSnap.docs
      .map((d) => String(d.data()?.shareToken || '').trim())
      .filter((token) => /^[a-zA-Z0-9_-]{1,128}$/.test(token));

    for (const token of Array.from(new Set(shareTokens))) {
      const shareRef = doc(db, 'sharedFichas', token);
      try {
        const shareSnap = await getDoc(shareRef);
        if (shareSnap.exists() && shareSnap.data()?.ownerId === uid) {
          refsToDelete.push(shareRef);
        }
      } catch {
        // Ignore stale or already removed share references
      }
    }

    for (let i = 0; i < refsToDelete.length; i += 400) {
      const chunk = refsToDelete.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((ref) => batch.delete(ref));
      await batch.commit();
    }

    try {
      const privRef = doc(db, 'users', uid, 'private', 'info');
      const privSnap = await getDoc(privRef);
      if (privSnap.exists()) {
        await deleteDoc(privRef);
      }
    } catch {
      // Ignore if private/info does not exist
    }

    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await deleteDoc(adminRef);
      }
    } catch {
      // Ignore if not an admin
    }

    try {
      const relatosSnap = await getDocs(
        query(collection(db, 'communityRelatos'), where('ownerId', '==', uid), limit(250))
      );
      if (!relatosSnap.empty) {
        const batch = writeBatch(db);
        relatosSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch {
      // Ignore if no community relatos exist
    }

    try {
      const evalRef = doc(db, 'communityEvaluators', uid);
      const evalSnap = await getDoc(evalRef);
      if (evalSnap.exists()) {
        await deleteDoc(evalRef);
      }
    } catch {
      // Ignore if not an evaluator
    }

    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        role: 'user',
        deletedBySelf: true,
        deletedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(`bancada_welcome_insumos_seen_${uid}`);
    } catch {
      // Ignore storage restrictions
    }
  }

  // Delete Firebase Auth user if session is fresh; otherwise sign out cleanly
  // without opening a Google login popup right after the user chose to leave.
  try {
    await deleteUser(fbUser);
  } catch {
    await signOut(auth).catch(() => {});
  }
}

export function subscribeCurrentUserProfile(
  uid: string,
  email: string,
  onChange: (patch: {
    name: string;
    stockModuleEnabled: boolean;
    welcomeInsumosSeen: boolean;
    role: UserRole;
    banned: boolean;
    bannedReason: string;
  }) => void,
  onError?: (err: Error) => void
): () => void {
  const superAdmin = isSuperAdminEmail(email);
  let latestUser: Record<string, unknown> | null = null;
  let hasAdminDoc = false;

  const emit = () => {
    if (!latestUser) return;
    const role: UserRole = superAdmin
      ? 'super_admin'
      : hasAdminDoc
        ? 'admin'
        : 'user';
    onChange({
      name: String(latestUser.displayName || email.split('@')[0] || 'Perfumista'),
      stockModuleEnabled: Boolean(latestUser.stockModuleEnabled),
      welcomeInsumosSeen:
        'welcomeInsumosSeen' in latestUser
          ? Boolean(latestUser.welcomeInsumosSeen)
          : true,
      role,
      banned: superAdmin ? false : Boolean(latestUser.banned),
      bannedReason: superAdmin ? '' : String(latestUser.bannedReason || ''),
    });
  };

  const unsubUser = onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        latestUser = snap.data();
        emit();
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );

  const unsubAdmin = superAdmin
    ? () => {}
    : onSnapshot(
        doc(db, 'admins', uid),
        (snap) => {
          hasAdminDoc = snap.exists();
          emit();
        },
        () => {
          hasAdminDoc = false;
          emit();
        }
      );

  return () => {
    unsubUser();
    unsubAdmin();
  };
}

export async function fetchAdminUsersList(): Promise<AdminUserSummary[]> {
  try {
    const [usersSnap, adminsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(250))),
      getDocs(query(collection(db, 'admins'), limit(250))),
    ]);

    const adminSet = new Set<string>(adminsSnap.docs.map((d) => d.id));

    const rows = await Promise.all(
      usersSnap.docs.map(async (uDoc) => {
        const d = uDoc.data();
        let email = '';
        try {
          const privSnap = await getDoc(
            doc(db, 'users', uDoc.id, 'private', 'info')
          );
          if (privSnap.exists()) {
            email = String(privSnap.data().email || '');
          }
        } catch {
          email = '';
        }

        const deletedBySelf = Boolean(d.deletedBySelf);
        const isSuper =
          !deletedBySelf &&
          (isSuperAdminEmail(email) || d.role === 'super_admin');
        const role: UserRole = deletedBySelf
          ? 'user'
          : isSuper
            ? 'super_admin'
            : adminSet.has(uDoc.id)
              ? 'admin'
              : 'user';

        return {
          uid: uDoc.id,
          displayName: String(d.displayName || 'Perfumista'),
          email,
          role,
          banned: deletedBySelf || isSuper ? false : Boolean(d.banned),
          bannedReason: deletedBySelf || isSuper ? '' : String(d.bannedReason || ''),
          bannedBy: String(d.bannedBy || ''),
          bannedAt: toOptionalIsoString(d.bannedAt),
          deletedBySelf,
          deletedAt: toOptionalIsoString(d.deletedAt),
          stockModuleEnabled: Boolean(d.stockModuleEnabled),
          lastSeenAt: toOptionalIsoString(d.lastSeenAt),
          createdAt: toIsoString(d.createdAt),
          updatedAt: toIsoString(d.updatedAt),
        } satisfies AdminUserSummary;
      })
    );

    const roleOrder: Record<UserRole, number> = {
      super_admin: 0,
      admin: 1,
      user: 2,
    };

    return rows.sort((a, b) => {
      const rCmp = roleOrder[a.role] - roleOrder[b.role];
      if (rCmp !== 0) return rCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function removeDeletedUserNotice(
  currentUser: AppUserProfile,
  targetUser: AdminUserSummary
): Promise<void> {
  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new Error('Permissão insuficiente para remover registros do painel.');
  }
  if (!targetUser.deletedBySelf) {
    throw new Error('Apenas avisos de contas excluídas podem ser removidos do painel.');
  }

  const path = `users/${targetUser.uid}`;
  try {
    try {
      const adminRef = doc(db, 'admins', targetUser.uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await deleteDoc(adminRef);
      }
    } catch {
      // Ignore if not present
    }
    await deleteDoc(doc(db, 'users', targetUser.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setUserAdminRole(
  currentUser: AppUserProfile,
  targetUser: AdminUserSummary,
  makeAdmin: boolean
): Promise<void> {
  if (currentUser.role !== 'super_admin') {
    throw new Error('Apenas o Super Admin pode promover ou remover administradores.');
  }
  if (
    targetUser.uid === currentUser.uid ||
    isSuperAdminEmail(targetUser.email) ||
    targetUser.role === 'super_admin'
  ) {
    throw new Error('O Super Admin possui autoridade máxima e não pode ter o cargo alterado.');
  }

  const path = `admins/${targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    const adminRef = doc(db, 'admins', targetUser.uid);
    const userRef = doc(db, 'users', targetUser.uid);

    if (makeAdmin) {
      batch.set(adminRef, {
        uid: targetUser.uid,
        grantedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(userRef, {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(adminRef);
      batch.update(userRef, {
        role: 'user',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setUserBannedStatus(
  currentUser: AppUserProfile,
  targetUser: AdminUserSummary,
  banned: boolean,
  reason = ''
): Promise<void> {
  if (
    isSuperAdminEmail(targetUser.email) ||
    targetUser.role === 'super_admin'
  ) {
    throw new Error('O Super Admin não pode ser banido.');
  }
  if (targetUser.uid === currentUser.uid) {
    throw new Error('Você não pode banir sua própria conta.');
  }
  if (currentUser.role !== 'super_admin') {
    if (currentUser.role !== 'admin') {
      throw new Error('Permissão insuficiente para gerenciar usuários.');
    }
    if (targetUser.role !== 'user') {
      throw new Error('Apenas o Super Admin pode banir ou desbanir outro administrador.');
    }
  }

  const path = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      banned,
      bannedReason: banned ? reason.trim().slice(0, 300) : '',
      bannedBy: banned ? currentUser.uid : '',
      bannedAt: banned ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAtelierData(
  uid: string,
  callbacks: {
    onCompras: (items: InsumoCompra[]) => void;
    onCostConfig: (config: CostProductionConfig) => void;
    onMaceracoes: (items: MaceracaoRecord[]) => void;
    onError?: (err: Error) => void;
  }
): () => void {
  const unsubs: Array<() => void> = [];

  const comprasPath = `users/${uid}/insumoCompras`;
  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'users', uid, 'insumoCompras'),
        where('ownerId', '==', uid)
      ),
      (snap) => {
        if (auth.currentUser?.uid !== uid) return;
        const list: InsumoCompra[] = snap.docs
          .filter((d) => d.data()?.ownerId === uid)
          .map((d) => {
            const r = d.data();
            const dataCompraIso = toIsoString(r.dataCompra);
            const formaPagamento: InsumoCompra['formaPagamento'] =
              r.formaPagamento === 'cartao' ? 'cartao' : 'pix';
            const cartaoModalidade: InsumoCompra['cartaoModalidade'] =
              r.cartaoModalidade === 'parcelado'
                ? 'parcelado'
                : r.cartaoModalidade === 'avista'
                  ? 'avista'
                  : '';
            return {
              id: d.id,
              fornecedor: String(r.fornecedor || ''),
              dataCompra: toInputDateUTC(dataCompraIso),
              link: String(r.link || ''),
              whatsapp: String(r.whatsapp || ''),
              itens: Array.isArray(r.itens)
                ? r.itens.map((it: Record<string, unknown>) => ({
                    nome: String(it?.nome || 'Insumo'),
                    categoria: (String(it?.categoria || 'outros') as InsumoCategoriaId),
                    quantidade: String(it?.quantidade || ''),
                    valor: Number(it?.valor || 0),
                  }))
                : [],
              frete: Number(r.frete || 0),
              desconto: Number(r.desconto || 0),
              subtotalItens: Number(r.subtotalItens || 0),
              valor: Number(r.valor || 0),
              formaPagamento,
              cartaoBanco: String(r.cartaoBanco || ''),
              cartaoModalidade,
              parcelas: Number(r.parcelas || 1),
              nome: String(r.nome || ''),
              categoria: (String(r.categoria || 'outros') as InsumoCategoriaId),
              quantidade: String(r.quantidade || ''),
              obs: String(r.obs || ''),
              createdAt: toIsoString(r.createdAt),
              updatedAt: toIsoString(r.updatedAt),
            };
          })
          .sort((a, b) => {
            const cmp = b.dataCompra.localeCompare(a.dataCompra);
            return cmp !== 0 ? cmp : b.createdAt.localeCompare(a.createdAt);
          });
        callbacks.onCompras(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, comprasPath);
        } catch (wrapped) {
          callbacks.onError?.(wrapped as Error);
        }
      }
    )
  );

  const cfgPath = `users/${uid}/costConfig`;
  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'users', uid, 'costConfig'),
        where('ownerId', '==', uid)
      ),
      (snap) => {
        if (auth.currentUser?.uid !== uid) return;
        const ownedDocs = snap.docs.filter((d) => d.data()?.ownerId === uid);
        const defaultDoc = ownedDocs.find((d) => d.id === 'default') || ownedDocs[0];
        if (!defaultDoc) {
          callbacks.onCostConfig(criarConfigCustosPadrao());
          return;
        }
        const raw = defaultDoc.data();
        callbacks.onCostConfig(
          garantirConfigCustos({
            ratearFreteDesconto: Boolean(raw.ratearFreteDesconto),
            ingredientesBase: raw.ingredientesBase || {},
            embalagens: raw.embalagens || {},
            embalagensExtras: raw.embalagensExtras || {},
            estoqueMinimos: raw.estoqueMinimos || {},
            estoqueAjustes: raw.estoqueAjustes || {},
            updatedAt: toIsoString(raw.updatedAt),
          })
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, cfgPath);
        } catch (wrapped) {
          callbacks.onError?.(wrapped as Error);
        }
      }
    )
  );

  const macPath = `users/${uid}/maceracoes`;
  unsubs.push(
    onSnapshot(
      query(
        collection(db, 'users', uid, 'maceracoes'),
        where('ownerId', '==', uid)
      ),
      (snap) => {
        if (auth.currentUser?.uid !== uid) return;
        const list: MaceracaoRecord[] = snap.docs
          .filter((d) => d.data()?.ownerId === uid)
          .map((d) => {
            const r = d.data();
            const rawTams: TamanhoML[] = Array.isArray(r.tamanhosCatalogo)
              ? r.tamanhosCatalogo
                  .map(Number)
                  .filter((t): t is TamanhoML => t === 30 || t === 50 || t === 100)
              : [];
            const genero: MaceracaoRecord['genero'] =
              r.genero === 'feminino' ||
              r.genero === 'masculino' ||
              r.genero === 'compartilhado'
                ? r.genero
                : 'compartilhado';
            const essenciaModoCusto: MaceracaoRecord['essenciaModoCusto'] =
              r.essenciaModoCusto === 'manual' ? 'manual' : 'auto';
            const modoCalculoLote: MaceracaoRecord['modoCalculoLote'] =
              r.modoCalculoLote === 'lote' ? 'lote' : 'essencia';
            const manipulado: MaceracaoRecord['manipulado'] =
              r.manipulado === 'peso' ? 'peso' : 'volume';
            const tipoOnde: MaceracaoRecord['tipoOnde'] =
              r.tipoOnde === 'site' || r.tipoOnde === 'vendedor'
                ? r.tipoOnde
                : '';
            const resultado: MaceracaoRecord['resultado'] =
              r.resultado === 'aprovado' || r.resultado === 'reprovado'
                ? r.resultado
                : '';
            return {
              id: d.id,
              numeroLote: String(r.numeroLote || ''),
              nome: String(r.nome || ''),
              insp: String(r.insp || ''),
              genero,
              essenciaInsumoKey: String(r.essenciaInsumoKey || ''),
              essenciaNome: String(r.essenciaNome || ''),
              essenciaCustoMl: Number(r.essenciaCustoMl || 0),
              essenciaModoCusto,
              casaEssencia: String(r.casaEssencia || ''),
              concentracao: String(r.concentracao || ''),
              volumeLote: String(r.volumeLote || ''),
              essenciaLoteMl: Number(r.essenciaLoteMl || 0),
              modoCalculoLote,
              manipulado,
              tipoOnde,
              linkSite: String(r.linkSite || ''),
              nomeVendedor: String(r.nomeVendedor || ''),
              whatsappVendedor: String(r.whatsappVendedor || ''),
              baseId: String(r.baseId || ''),
              baseNome: String(r.baseNome || ''),
              baseDetalhes: String(r.baseDetalhes || ''),
              ingredientesCustom: Array.isArray(r.ingredientesCustom)
                ? r.ingredientesCustom.map((i: Record<string, unknown>) => ({
                    nome: String(i?.nome || ''),
                    pct: Number(i?.pct || 0),
                  }))
                : null,
              tamanhosCatalogo: rawTams,
              frascosCustom: {
                '30': String(r.frascosCustom?.['30'] || ''),
                '50': String(r.frascosCustom?.['50'] || ''),
                '100': String(r.frascosCustom?.['100'] || ''),
              },
              frascosLote: {
                '30': Number(r.frascosLote?.['30'] || 0),
                '50': Number(r.frascosLote?.['50'] || 0),
                '100': Number(r.frascosLote?.['100'] || 0),
              },
              absorverSobraCusto: Boolean(r.absorverSobraCusto),
              dataInicio: toInputDateUTC(toIsoString(r.dataInicio)),
              diasTotais: Number(r.diasTotais || 30),
              notasOlfativas: Array.isArray(r.notasOlfativas)
                ? r.notasOlfativas.map((n: unknown) => String(n))
                : [],
              resultado,
              notaSimilaridade: Number(r.notaSimilaridade || 0),
              notaProjecao: Number(r.notaProjecao || 0),
              notaFixacao: Number(r.notaFixacao || 0),
              notaMedia: Number(r.notaMedia || 0),
              feedback: String(r.feedback || ''),
              diario: mapDiarioEntriesFromDoc(r.diario),
              arquivadoHistorico: Boolean(r.arquivadoHistorico),
              arquivadoEm: toOptionalIsoString(r.arquivadoEm),
              diasMaceradosFinal:
                r.diasMaceradosFinal !== null && r.diasMaceradosFinal !== undefined
                  ? Number(r.diasMaceradosFinal)
                  : null,
              compartilhada: Boolean(r.compartilhada),
              shareToken: String(r.shareToken || ''),
              createdAt: toIsoString(r.createdAt),
              updatedAt: toIsoString(r.updatedAt),
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        callbacks.onMaceracoes(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, macPath);
        } catch (wrapped) {
          callbacks.onError?.(wrapped as Error);
        }
      }
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

// --- Insumo Compras CRUD ---
export type InsumoCompraInput = Omit<
  InsumoCompra,
  'id' | 'createdAt' | 'updatedAt'
>;

export async function saveInsumoCompra(
  uid: string,
  input: InsumoCompraInput,
  existingId?: string
): Promise<string> {
  const id = existingId || generateDocId('cmp');
  const path = `users/${uid}/insumoCompras/${id}`;

  const itens = input.itens.slice(0, 30).map((it) => ({
    nome: String(it.nome || 'Insumo').trim().slice(0, 120),
    categoria: it.categoria || 'outros',
    quantidade: String(it.quantidade || '').trim().slice(0, 50),
    valor: clampNum(it.valor, 0, 10000000),
  }));

  const subtotalItens = clampNum(
    itens.reduce((s, i) => s + i.valor, 0),
    0,
    10000000
  );
  const frete = clampNum(input.frete, 0, 10000000);
  const desconto = clampNum(input.desconto, 0, 10000000);
  const total = clampNum(Math.max(0, subtotalItens + frete - desconto), 0, 20000000);
  const summaryName = (
    itens[0].nome + (itens.length > 1 ? ` (+${itens.length - 1})` : '')
  ).slice(0, 160);

  const dateObj = new Date(`${toInputDateUTC(input.dataCompra)}T12:00:00Z`);

  const basePayload = stripUndefinedDeep({
    fornecedor: input.fornecedor.trim().slice(0, 120),
    dataCompra: Timestamp.fromDate(
      isNaN(dateObj.getTime()) ? new Date() : dateObj
    ),
    link: input.link.trim().slice(0, 400),
    whatsapp: String(input.whatsapp || '').replace(/\D/g, '').slice(0, 20),
    itens,
    frete,
    desconto,
    subtotalItens,
    valor: total,
    formaPagamento: input.formaPagamento === 'cartao' ? 'cartao' : 'pix',
    cartaoBanco:
      input.formaPagamento === 'cartao'
        ? input.cartaoBanco.trim().slice(0, 60)
        : '',
    cartaoModalidade:
      input.formaPagamento === 'cartao'
        ? input.cartaoModalidade === 'parcelado'
          ? 'parcelado'
          : 'avista'
        : '',
    parcelas:
      input.formaPagamento === 'cartao' && input.cartaoModalidade === 'parcelado'
        ? clampInt(input.parcelas, 2, 24)
        : 1,
    nome: summaryName || 'Compra de Insumos',
    categoria: itens[0]?.categoria || 'outros',
    quantidade: (itens[0]?.quantidade || '').slice(0, 60),
    obs: input.obs.trim().slice(0, 600),
    updatedAt: serverTimestamp(),
  });

  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'insumoCompras', existingId), basePayload);
    } else {
      await setDoc(doc(db, 'users', uid, 'insumoCompras', id), {
        ownerId: uid,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteInsumoCompra(
  uid: string,
  compraId: string
): Promise<void> {
  const path = `users/${uid}/insumoCompras/${compraId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'insumoCompras', compraId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Cost Production Config ---
export async function saveCostConfig(
  uid: string,
  config: CostProductionConfig
): Promise<void> {
  const path = `users/${uid}/costConfig/default`;
  const clean = garantirConfigCustos(config);

  const payload = stripUndefinedDeep({
    ownerId: uid,
    ratearFreteDesconto: Boolean(clean.ratearFreteDesconto),
    ingredientesBase: clean.ingredientesBase,
    embalagens: clean.embalagens,
    embalagensExtras: clean.embalagensExtras,
    estoqueMinimos: sanitizeNumericRecordMap(clean.estoqueMinimos, 0, 1000000, 200),
    estoqueAjustes: sanitizeNumericRecordMap(clean.estoqueAjustes, -1000000, 1000000, 200),
    updatedAt: serverTimestamp(),
  });

  try {
    const ref = doc(db, 'users', uid, 'costConfig', 'default');
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ratearFreteDesconto: payload.ratearFreteDesconto,
        ingredientesBase: payload.ingredientesBase,
        embalagens: payload.embalagens,
        embalagensExtras: payload.embalagensExtras,
        estoqueMinimos: payload.estoqueMinimos,
        estoqueAjustes: payload.estoqueAjustes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Maceração CRUD ---
export type MaceracaoInput = Omit<
  MaceracaoRecord,
  | 'id'
  | 'diario'
  | 'arquivadoHistorico'
  | 'arquivadoEm'
  | 'diasMaceradosFinal'
  | 'compartilhada'
  | 'shareToken'
  | 'createdAt'
  | 'updatedAt'
>;

export interface ShareFichaContext {
  autorNome?: string;
  compras?: InsumoCompra[];
  costConfig?: CostProductionConfig | null;
}

export async function saveMaceracao(
  uid: string,
  input: MaceracaoInput,
  existingRecord?: MaceracaoRecord | null,
  shareContext?: ShareFichaContext
): Promise<string> {
  const id = existingRecord?.id || generateDocId('mac');
  const path = `users/${uid}/maceracoes/${id}`;

  const dateObj = new Date(`${toInputDateUTC(input.dataInicio)}T00:00:00Z`);
  const tamsClean = Array.from(
    new Set(
      (input.tamanhosCatalogo || [50])
        .map((t) => clampInt(t, 30, 100))
        .filter((t): t is TamanhoML => t === 30 || t === 50 || t === 100)
    )
  ).sort((a, b) => a - b);

  const mutableFields = stripUndefinedDeep({
    numeroLote: input.numeroLote.trim().slice(0, 30),
    nome: input.nome.trim().slice(0, 120),
    insp: input.insp.trim().slice(0, 120),
    genero: input.genero,
    essenciaInsumoKey: input.essenciaInsumoKey.trim().slice(0, 160),
    essenciaNome: input.essenciaNome.trim().slice(0, 160),
    essenciaCustoMl: clampNum(input.essenciaCustoMl, 0, 1000000),
    essenciaModoCusto:
      input.essenciaModoCusto === 'manual' ? 'manual' : 'auto',
    casaEssencia: input.casaEssencia.trim().slice(0, 120),
    concentracao: input.concentracao.trim().slice(0, 20),
    volumeLote: input.volumeLote.trim().slice(0, 40),
    essenciaLoteMl: clampNum(input.essenciaLoteMl, 0, 1000000),
    modoCalculoLote: input.modoCalculoLote === 'lote' ? 'lote' : 'essencia',
    manipulado: input.manipulado === 'peso' ? 'peso' : 'volume',
    tipoOnde: input.tipoOnde,
    linkSite: input.tipoOnde === 'site' ? input.linkSite.trim().slice(0, 320) : '',
    nomeVendedor:
      input.tipoOnde === 'vendedor' ? input.nomeVendedor.trim().slice(0, 120) : '',
    whatsappVendedor:
      input.tipoOnde === 'vendedor'
        ? input.whatsappVendedor.replace(/\D/g, '').slice(0, 20)
        : '',
    baseId: (input.baseId || 'clean-nickson').trim().slice(0, 60) || 'clean-nickson',
    baseNome: input.baseNome.trim().slice(0, 120),
    baseDetalhes: input.baseDetalhes.trim().slice(0, 1200),
    ingredientesCustom:
      input.baseId === 'propria' && Array.isArray(input.ingredientesCustom)
        ? input.ingredientesCustom.slice(0, 30).map((i) => ({
            nome: String(i.nome || '').trim().slice(0, 60),
            pct: clampNum(i.pct, 0, 100),
          }))
        : null,
    tamanhosCatalogo: tamsClean,
    frascosCustom: {
      '30': String(input.frascosCustom?.['30'] || '').slice(0, 160),
      '50': String(input.frascosCustom?.['50'] || '').slice(0, 160),
      '100': String(input.frascosCustom?.['100'] || '').slice(0, 160),
    },
    frascosLote: {
      '30': clampInt(input.frascosLote?.['30'] ?? 0, 0, 100000),
      '50': clampInt(input.frascosLote?.['50'] ?? 0, 0, 100000),
      '100': clampInt(input.frascosLote?.['100'] ?? 0, 0, 100000),
    },
    absorverSobraCusto: Boolean(input.absorverSobraCusto),
    dataInicio: Timestamp.fromDate(
      isNaN(dateObj.getTime()) ? new Date() : dateObj
    ),
    diasTotais: clampInt(input.diasTotais, 1, 3650),
    notasOlfativas: (input.notasOlfativas || [])
      .slice(0, 40)
      .map((n) => String(n).trim().slice(0, 80))
      .filter(Boolean),
    resultado: input.resultado || '',
    notaSimilaridade: clampInt(input.notaSimilaridade, 0, 10),
    notaProjecao: clampInt(input.notaProjecao, 0, 10),
    notaFixacao: clampInt(input.notaFixacao, 0, 10),
    notaMedia: clampNum(input.notaMedia, 0, 10),
    feedback: input.feedback.trim().slice(0, 2000),
    updatedAt: serverTimestamp(),
  });

  try {
    if (existingRecord) {
      await updateDoc(doc(db, 'users', uid, 'maceracoes', existingRecord.id), mutableFields);
      if (existingRecord.compartilhada && existingRecord.shareToken) {
        const shareRef = doc(db, 'sharedFichas', existingRecord.shareToken);
        const shareSnap = await getDoc(shareRef);
        if (shareSnap.exists()) {
          const shareUpdate: Record<string, unknown> = {
            numeroLote: mutableFields.numeroLote,
            insp: mutableFields.insp || mutableFields.nome || 'Criação Autoral',
            genero: mutableFields.genero,
            essenciaNome: mutableFields.essenciaNome || mutableFields.nome || mutableFields.insp,
            casaEssencia: mutableFields.casaEssencia,
            concentracao: mutableFields.concentracao || '25',
            volumeLote: '',
            essenciaLoteMl: 0,
            modoCalculoLote: mutableFields.modoCalculoLote,
            manipulado: mutableFields.manipulado,
            tipoOnde: mutableFields.tipoOnde,
            linkSite:
              mutableFields.tipoOnde === 'site'
                ? safeExternalUrl(mutableFields.linkSite).slice(0, 320)
                : '',
            nomeVendedor: mutableFields.nomeVendedor,
            whatsappVendedor: mutableFields.whatsappVendedor,
            baseId: mutableFields.baseId || 'clean-nickson',
            baseNome: mutableFields.baseNome,
            baseDetalhes: mutableFields.baseDetalhes,
            dataInicio: mutableFields.dataInicio,
            diasTotais: mutableFields.diasTotais,
            notasOlfativas: mutableFields.notasOlfativas,
            resultado: mutableFields.resultado,
            notaSimilaridade: mutableFields.notaSimilaridade,
            notaProjecao: mutableFields.notaProjecao,
            notaFixacao: mutableFields.notaFixacao,
            notaMedia: mutableFields.notaMedia,
            feedback: mutableFields.feedback,
            updatedAt: serverTimestamp(),
          };
          if (shareContext?.autorNome?.trim()) {
            shareUpdate.autorNome = shareContext.autorNome.trim().slice(0, 120);
          }
          if (shareContext?.compras) {
            shareUpdate.fornecedoresInsumos = extrairFontesCompartilhaveis(
              {
                essenciaInsumoKey: mutableFields.essenciaInsumoKey,
                essenciaNome: mutableFields.essenciaNome,
                insp: mutableFields.insp,
                baseId: mutableFields.baseId,
                baseDetalhes: mutableFields.baseDetalhes,
                ingredientesCustom: mutableFields.ingredientesCustom,
              },
              shareContext.compras,
              shareContext.costConfig
            );
          }
          await updateDoc(shareRef, stripUndefinedDeep(shareUpdate));
        }
      }
    } else {
      await setDoc(doc(db, 'users', uid, 'maceracoes', id), {
        ownerId: uid,
        ...mutableFields,
        diario: [],
        arquivadoHistorico: false,
        arquivadoEm: null,
        diasMaceradosFinal: null,
        compartilhada: false,
        shareToken: '',
        createdAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      existingRecord ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function updateMaceracaoDiario(
  uid: string,
  macId: string,
  diario: DiarioMacEntry[],
  shareToken?: string
): Promise<void> {
  const path = `users/${uid}/maceracoes/${macId}`;
  const cleanDiario = stripUndefinedDeep(sanitizeDiarioEntriesForSave(diario));
  try {
    await updateDoc(doc(db, 'users', uid, 'maceracoes', macId), {
      diario: cleanDiario,
      updatedAt: serverTimestamp(),
    });
    if (shareToken) {
      const shareRef = doc(db, 'sharedFichas', shareToken);
      const shareSnap = await getDoc(shareRef);
      if (shareSnap.exists()) {
        await updateDoc(shareRef, {
          diario: cleanDiario,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function concludeMaceracao(
  uid: string,
  macId: string,
  diasMaceradosFinal: number,
  shareToken?: string
): Promise<void> {
  const path = `users/${uid}/maceracoes/${macId}`;
  const finalDays = clampInt(diasMaceradosFinal, 0, 36500);
  try {
    await updateDoc(doc(db, 'users', uid, 'maceracoes', macId), {
      arquivadoHistorico: true,
      arquivadoEm: serverTimestamp(),
      diasMaceradosFinal: finalDays,
      updatedAt: serverTimestamp(),
    });
    if (shareToken) {
      const shareRef = doc(db, 'sharedFichas', shareToken);
      const shareSnap = await getDoc(shareRef);
      if (shareSnap.exists()) {
        await updateDoc(shareRef, {
          arquivadoHistorico: true,
          diasMaceradosFinal: finalDays,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenMaceracao(
  uid: string,
  macId: string,
  shareToken?: string
): Promise<void> {
  const path = `users/${uid}/maceracoes/${macId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'maceracoes', macId), {
      arquivadoHistorico: false,
      arquivadoEm: null,
      diasMaceradosFinal: null,
      updatedAt: serverTimestamp(),
    });
    if (shareToken) {
      const shareRef = doc(db, 'sharedFichas', shareToken);
      const shareSnap = await getDoc(shareRef);
      if (shareSnap.exists()) {
        await updateDoc(shareRef, {
          arquivadoHistorico: false,
          diasMaceradosFinal: null,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaceracao(
  uid: string,
  macId: string,
  shareToken?: string
): Promise<void> {
  const path = `users/${uid}/maceracoes/${macId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'maceracoes', macId));
    if (shareToken && /^[a-zA-Z0-9_-]{1,128}$/.test(shareToken)) {
      const shareRef = doc(db, 'sharedFichas', shareToken);
      const shareSnap = await getDoc(shareRef);
      if (shareSnap.exists()) {
        batch.delete(shareRef);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearMaceracaoHistorico(
  uid: string,
  historicoIds: string[],
  shareTokens: string[] = []
): Promise<void> {
  const path = `users/${uid}/maceracoes`;
  try {
    for (let i = 0; i < historicoIds.length; i += 400) {
      const chunk = historicoIds.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, 'users', uid, 'maceracoes', id));
      });
      await batch.commit();
    }
    for (const token of shareTokens) {
      if (token && /^[a-zA-Z0-9_-]{1,128}$/.test(token)) {
        const shareRef = doc(db, 'sharedFichas', token);
        const shareSnap = await getDoc(shareRef);
        if (shareSnap.exists()) {
          await deleteDoc(shareRef);
        }
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildSharedFichaUrl(shareToken: string): string {
  if (typeof window === 'undefined') return `?ficha=${encodeURIComponent(shareToken)}`;
  return `${window.location.origin}${window.location.pathname}?ficha=${encodeURIComponent(shareToken)}`;
}

function buildSharedPayloadFromRecord(
  uid: string,
  record: MaceracaoRecord,
  shareContext?: ShareFichaContext,
  isCreate = true
) {
  const dateObj = new Date(`${toInputDateUTC(record.dataInicio)}T00:00:00Z`);

  const cleanDiario = stripUndefinedDeep(sanitizeDiarioEntriesForSave(record.diario || []));

  const generoClean =
    record.genero === 'feminino' ||
    record.genero === 'masculino' ||
    record.genero === 'compartilhado'
      ? record.genero
      : 'compartilhado';

  const tipoOndeClean =
    record.tipoOnde === 'site' || record.tipoOnde === 'vendedor'
      ? record.tipoOnde
      : '';

  const fontes = shareContext?.compras
    ? extrairFontesCompartilhaveis(record, shareContext.compras, shareContext.costConfig)
    : [];

  const baseFields = {
    autorNome: String(shareContext?.autorNome || '').trim().slice(0, 120),
    numeroLote: (record.numeroLote || '').trim().slice(0, 30),
    insp:
      (record.insp || record.nome || 'Criação Autoral').trim().slice(0, 120) ||
      'Criação Autoral',
    genero: generoClean,
    essenciaNome: (record.essenciaNome || record.nome || record.insp || '')
      .trim()
      .slice(0, 160),
    casaEssencia: (record.casaEssencia || '').trim().slice(0, 120),
    concentracao: (record.concentracao || '').trim().slice(0, 20) || '25',
    volumeLote: '',
    essenciaLoteMl: 0,
    modoCalculoLote: record.modoCalculoLote === 'lote' ? 'lote' : 'essencia',
    manipulado: record.manipulado === 'peso' ? 'peso' : 'volume',
    tipoOnde: tipoOndeClean,
    linkSite:
      tipoOndeClean === 'site'
        ? safeExternalUrl(record.linkSite || '').slice(0, 320)
        : '',
    nomeVendedor:
      tipoOndeClean === 'vendedor'
        ? (record.nomeVendedor || '').trim().slice(0, 120)
        : '',
    whatsappVendedor:
      tipoOndeClean === 'vendedor'
        ? (record.whatsappVendedor || '').replace(/\D/g, '').slice(0, 20)
        : '',
    fornecedoresInsumos: fontes,
    baseId: (record.baseId || '').trim().slice(0, 60) || 'clean-nickson',
    baseNome: (record.baseNome || '').trim().slice(0, 120),
    baseDetalhes: (record.baseDetalhes || '').trim().slice(0, 1200),
    dataInicio: Timestamp.fromDate(
      isNaN(dateObj.getTime()) ? new Date() : dateObj
    ),
    diasTotais: clampInt(record.diasTotais || 30, 1, 3650),
    notasOlfativas: (record.notasOlfativas || [])
      .slice(0, 40)
      .map((n) => String(n).trim().slice(0, 80))
      .filter(Boolean),
    resultado:
      record.resultado === 'aprovado' || record.resultado === 'reprovado'
        ? record.resultado
        : '',
    notaSimilaridade: clampInt(record.notaSimilaridade, 0, 10),
    notaProjecao: clampInt(record.notaProjecao, 0, 10),
    notaFixacao: clampInt(record.notaFixacao, 0, 10),
    notaMedia: clampNum(record.notaMedia, 0, 10),
    feedback: (record.feedback || '').trim().slice(0, 2000),
    diario: cleanDiario,
    arquivadoHistorico: Boolean(record.arquivadoHistorico),
    diasMaceradosFinal:
      record.diasMaceradosFinal !== null && record.diasMaceradosFinal !== undefined
        ? clampInt(record.diasMaceradosFinal, 0, 36500)
        : null,
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return stripUndefinedDeep({
      ownerId: uid,
      macId: record.id,
      ...baseFields,
      createdAt: serverTimestamp(),
    });
  }
  return stripUndefinedDeep(baseFields);
}

export async function shareMaceracaoFicha(
  uid: string,
  record: MaceracaoRecord,
  shareContext?: ShareFichaContext
): Promise<string> {
  const shareToken = generateDocId('shr');
  const path = `sharedFichas/${shareToken}`;
  const payload = buildSharedPayloadFromRecord(uid, record, shareContext, true);

  try {
    const batch = writeBatch(db);
    if (record.shareToken && /^[a-zA-Z0-9_-]{1,128}$/.test(record.shareToken)) {
      const oldShareRef = doc(db, 'sharedFichas', record.shareToken);
      const oldSnap = await getDoc(oldShareRef);
      if (oldSnap.exists() && oldSnap.data()?.ownerId === uid) {
        batch.delete(oldShareRef);
      }
    }
    batch.update(doc(db, 'users', uid, 'maceracoes', record.id), {
      compartilhada: true,
      shareToken,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'sharedFichas', shareToken), payload);
    await batch.commit();
    return shareToken;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function refreshSharedMaceracaoFicha(
  uid: string,
  record: MaceracaoRecord,
  shareContext?: ShareFichaContext
): Promise<string> {
  if (!record.shareToken || !/^[a-zA-Z0-9_-]{1,128}$/.test(record.shareToken)) {
    return shareMaceracaoFicha(uid, record, shareContext);
  }
  const path = `sharedFichas/${record.shareToken}`;
  try {
    const shareRef = doc(db, 'sharedFichas', record.shareToken);
    const snap = await getDoc(shareRef);
    if (!snap.exists() || snap.data()?.ownerId !== uid) {
      return shareMaceracaoFicha(uid, record, shareContext);
    }
    const updatePayload = buildSharedPayloadFromRecord(uid, record, shareContext, false);
    await updateDoc(shareRef, updatePayload);
    return record.shareToken;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeMaceracaoShare(
  uid: string,
  macId: string,
  shareToken?: string
): Promise<void> {
  const path = `users/${uid}/maceracoes/${macId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'maceracoes', macId), {
      compartilhada: false,
      shareToken: '',
      updatedAt: serverTimestamp(),
    });
    if (shareToken && /^[a-zA-Z0-9_-]{1,128}$/.test(shareToken)) {
      const shareRef = doc(db, 'sharedFichas', shareToken);
      const shareSnap = await getDoc(shareRef);
      if (shareSnap.exists()) {
        batch.delete(shareRef);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getSharedFichaByToken(
  shareToken: string
): Promise<SharedFichaRecord | null> {
  const clean = shareToken.trim();
  if (!clean || !/^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
    return null;
  }
  const snap = await getDoc(doc(db, 'sharedFichas', clean));
  if (!snap.exists()) {
    return null;
  }
  const r = snap.data();
  const genero: SharedFichaRecord['genero'] =
    r.genero === 'feminino' ||
    r.genero === 'masculino' ||
    r.genero === 'compartilhado'
      ? r.genero
      : 'compartilhado';
  const resultado: SharedFichaRecord['resultado'] =
    r.resultado === 'aprovado' || r.resultado === 'reprovado' ? r.resultado : '';
  const tipoOnde: SharedFichaRecord['tipoOnde'] =
    r.tipoOnde === 'site' || r.tipoOnde === 'vendedor' ? r.tipoOnde : '';

  const fornecedoresInsumos: SharedInsumoSource[] = Array.isArray(r.fornecedoresInsumos)
    ? r.fornecedoresInsumos
        .slice(0, 20)
        .map((src: Record<string, unknown>) => ({
          item: String(src?.item || '').trim().slice(0, 120),
          categoria: String(src?.categoria || 'Insumo').trim().slice(0, 40),
          fornecedor: String(src?.fornecedor || '').trim().slice(0, 120),
          link: safeExternalUrl(String(src?.link || '')).slice(0, 320),
          whatsapp: String(src?.whatsapp || '').replace(/\D/g, '').slice(0, 20),
        }))
        .filter((s) => Boolean(s.item && (s.fornecedor || s.link || s.whatsapp)))
    : [];

  return {
    shareToken: snap.id,
    macId: String(r.macId || ''),
    autorNome: String(r.autorNome || '').trim(),
    numeroLote: String(r.numeroLote || ''),
    insp: String(r.insp || ''),
    genero,
    essenciaNome: String(r.essenciaNome || '').trim(),
    casaEssencia: String(r.casaEssencia || ''),
    concentracao: String(r.concentracao || ''),
    volumeLote: String(r.volumeLote || ''),
    essenciaLoteMl: Number(r.essenciaLoteMl || 0),
    modoCalculoLote: r.modoCalculoLote === 'lote' ? 'lote' : 'essencia',
    manipulado: r.manipulado === 'peso' ? 'peso' : 'volume',
    tipoOnde,
    linkSite: tipoOnde === 'site' ? safeExternalUrl(String(r.linkSite || '')) : '',
    nomeVendedor: tipoOnde === 'vendedor' ? String(r.nomeVendedor || '').trim() : '',
    whatsappVendedor:
      tipoOnde === 'vendedor'
        ? String(r.whatsappVendedor || '').replace(/\D/g, '')
        : '',
    fornecedoresInsumos,
    baseId: String(r.baseId || ''),
    baseNome: String(r.baseNome || ''),
    baseDetalhes: String(r.baseDetalhes || ''),
    dataInicio: toInputDateUTC(toIsoString(r.dataInicio)),
    diasTotais: Number(r.diasTotais || 30),
    notasOlfativas: Array.isArray(r.notasOlfativas)
      ? r.notasOlfativas.map((n: unknown) => String(n))
      : [],
    resultado,
    notaSimilaridade: Number(r.notaSimilaridade || 0),
    notaProjecao: Number(r.notaProjecao || 0),
    notaFixacao: Number(r.notaFixacao || 0),
    notaMedia: Number(r.notaMedia || 0),
    feedback: String(r.feedback || ''),
    diario: mapDiarioEntriesFromDoc(r.diario),
    arquivadoHistorico: Boolean(r.arquivadoHistorico),
    diasMaceradosFinal:
      r.diasMaceradosFinal !== null && r.diasMaceradosFinal !== undefined
        ? Number(r.diasMaceradosFinal)
        : null,
    createdAt: toIsoString(r.createdAt),
    updatedAt: toIsoString(r.updatedAt),
  };
}

function mapCommunityRelatoDoc(id: string, r: Record<string, unknown>): CommunityRelato {
  const genero: CommunityRelato['genero'] =
    r.genero === 'feminino' || r.genero === 'masculino' || r.genero === 'compartilhado'
      ? r.genero
      : 'compartilhado';

  const statusExperiencia: CommunityVerdict =
    r.statusExperiencia === 'aprovado' ||
    r.statusExperiencia === 'aprovado_ressalva' ||
    r.statusExperiencia === 'reprovado' ||
    r.statusExperiencia === 'macerando'
      ? r.statusExperiencia
      : 'macerando';

  const compartilharFormula = Boolean(r.compartilharFormula);

  return {
    id,
    ownerId: String(r.ownerId || ''),
    macId: String(r.macId || ''),
    autorExibicao: String(r.autorExibicao || 'Perfumista'),
    anonimo: Boolean(r.anonimo),
    casaEssencia: String(r.casaEssencia || ''),
    essenciaNome: String(r.essenciaNome || ''),
    insp: String(r.insp || ''),
    genero,
    statusExperiencia,
    ressalvaMotivo: String(r.ressalvaMotivo || ''),
    contextoLote: String(r.contextoLote || ''),
    diasMacerados: Number(r.diasMacerados || 0),
    diasTotais: Number(r.diasTotais || 30),
    fixacaoTexto: String(r.fixacaoTexto || ''),
    projecaoTexto: String(r.projecaoTexto || ''),
    notaSimilaridade: Number(r.notaSimilaridade || 0),
    notaProjecao: Number(r.notaProjecao || 0),
    notaFixacao: Number(r.notaFixacao || 0),
    notaMedia: Number(r.notaMedia || 0),
    comentario: String(r.comentario || ''),
    compartilharFormula,
    concentracao: compartilharFormula ? String(r.concentracao || '') : '',
    manipulado:
      compartilharFormula && (r.manipulado === 'peso' || r.manipulado === 'volume')
        ? r.manipulado
        : '',
    baseNome: compartilharFormula ? String(r.baseNome || '') : '',
    baseDetalhes: compartilharFormula ? String(r.baseDetalhes || '') : '',
    createdAt: toIsoString(r.createdAt),
    updatedAt: toIsoString(r.updatedAt),
  };
}

export function subscribeCommunityRelatos(
  onData: (relatos: CommunityRelato[]) => void,
  onError?: (err: Error) => void
): () => void {
  const qRelatos = query(
    collection(db, 'communityRelatos'),
    orderBy('updatedAt', 'desc'),
    limit(300)
  );
  return onSnapshot(
    qRelatos,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapCommunityRelatoDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'communityRelatos');
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeCommunityMeta(callbacks: {
  onNotices: (notices: CommunityHouseNotice[]) => void;
  onEvaluators: (evaluators: Record<string, CommunityEvaluatorBadge>) => void;
  onFeatureConfig: (cfg: CommunityFeatureConfig) => void;
  onError?: (err: Error) => void;
}): () => void {
  const unsubNotices = onSnapshot(
    query(collection(db, 'communityHouseNotices'), limit(100)),
    (snap) => {
      const list: CommunityHouseNotice[] = snap.docs.map((d) => {
        const r = d.data() as Record<string, unknown>;
        const nivelRaw = String(r.nivel || 'observacao');
        const nivel: CommunityHouseNoticeLevel =
          nivelRaw === 'logistica' ||
          nivelRaw === 'lote' ||
          nivelRaw === 'nao_recomendada'
            ? nivelRaw
            : 'observacao';
        return {
          houseSlug: d.id,
          casaNome: String(r.casaNome || d.id),
          titulo: String(r.titulo || ''),
          nivel,
          mensagem: String(r.mensagem || ''),
          ativo: Boolean(r.ativo),
          updatedAt: toOptionalIsoString(r.updatedAt) || undefined,
        };
      });
      callbacks.onNotices(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'communityHouseNotices');
      } catch (wrapped) {
        callbacks.onError?.(wrapped as Error);
      }
    }
  );

  const unsubEval = onSnapshot(
    query(collection(db, 'communityEvaluators'), limit(250)),
    (snap) => {
      const map: Record<string, CommunityEvaluatorBadge> = {};
      snap.docs.forEach((d) => {
        const r = d.data() as Record<string, unknown>;
        if (Boolean(r.ativo)) {
          map[d.id] = {
            uid: d.id,
            label: String(r.label || 'Referência'),
            ativo: true,
            grantedBy: String(r.grantedBy || ''),
            updatedAt: toOptionalIsoString(r.updatedAt) || undefined,
          };
        }
      });
      callbacks.onEvaluators(map);
    },
    () => {
      callbacks.onEvaluators({});
    }
  );

  const unsubCfg = onSnapshot(
    doc(db, 'appConfig', 'community'),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onFeatureConfig({ enabled: true });
        return;
      }
      const r = snap.data() as Record<string, unknown>;
      callbacks.onFeatureConfig({
        enabled: 'enabled' in r ? Boolean(r.enabled) : true,
        updatedBy: String(r.updatedBy || ''),
        updatedAt: toOptionalIsoString(r.updatedAt) || undefined,
      });
    },
    () => {
      callbacks.onFeatureConfig({ enabled: true });
    }
  );

  return () => {
    unsubNotices();
    unsubEval();
    unsubCfg();
  };
}

export async function publishOrUpdateCommunityRelato(
  uid: string,
  draft: CommunityRelatoDraftInput,
  existingRelatoId?: string | null
): Promise<string> {
  const id = existingRelatoId || generateDocId('rel');
  const path = `communityRelatos/${id}`;
  const sanitized = buildSanitizedCommunityRelatoInput(draft, uid);
  if (sanitized.comentario.trim().length < 3) {
    throw new Error('Escreva um breve relato da sua experiência (mínimo 3 caracteres).');
  }

  try {
    if (existingRelatoId) {
      await updateDoc(
        doc(db, 'communityRelatos', id),
        stripUndefinedDeep({
          ...sanitized,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        doc(db, 'communityRelatos', id),
        stripUndefinedDeep({
          ownerId: uid,
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
    return id;
  } catch (error) {
    handleFirestoreError(
      error,
      existingRelatoId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteCommunityRelato(relatoId: string): Promise<void> {
  const path = `communityRelatos/${relatoId}`;
  try {
    await deleteDoc(doc(db, 'communityRelatos', relatoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCommunityHouseNotice(
  currentUser: AppUserProfile,
  notice: Omit<CommunityHouseNotice, 'houseSlug' | 'updatedAt'> & { houseSlug?: string }
): Promise<void> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    throw new Error('Apenas administradores podem gerenciar avisos de casas.');
  }
  const slug = (notice.houseSlug || houseSlugify(notice.casaNome)).slice(0, 128);
  const path = `communityHouseNotices/${slug}`;
  try {
    await setDoc(doc(db, 'communityHouseNotices', slug), {
      houseSlug: slug,
      casaNome: String(notice.casaNome || '').trim().slice(0, 120),
      titulo: String(notice.titulo || '').trim().slice(0, 120),
      nivel: notice.nivel,
      mensagem: String(notice.mensagem || '').trim().slice(0, 800),
      ativo: Boolean(notice.ativo),
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCommunityHouseNotice(
  currentUser: AppUserProfile,
  houseSlug: string
): Promise<void> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    throw new Error('Apenas administradores podem remover avisos de casas.');
  }
  const path = `communityHouseNotices/${houseSlug}`;
  try {
    await deleteDoc(doc(db, 'communityHouseNotices', houseSlug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setCommunityEvaluatorBadge(
  currentUser: AppUserProfile,
  targetUid: string,
  active: boolean,
  label = 'Avaliador de Referência'
): Promise<void> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    throw new Error('Apenas administradores podem gerenciar o selo de referência.');
  }
  const path = `communityEvaluators/${targetUid}`;
  try {
    if (active) {
      await setDoc(doc(db, 'communityEvaluators', targetUid), {
        uid: targetUid,
        label: String(label || 'Referência').trim().slice(0, 60),
        ativo: true,
        grantedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(doc(db, 'communityEvaluators', targetUid));
      if (snap.exists()) {
        await deleteDoc(doc(db, 'communityEvaluators', targetUid));
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setGlobalCommunityEnabled(
  currentUser: AppUserProfile,
  enabled: boolean
): Promise<void> {
  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    throw new Error('Apenas administradores podem alterar o modo global da comunidade.');
  }
  const path = 'appConfig/community';
  try {
    await setDoc(doc(db, 'appConfig', 'community'), {
      enabled: Boolean(enabled),
      updatedBy: currentUser.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

