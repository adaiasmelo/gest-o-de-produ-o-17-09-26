import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  Firestore
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// =========================================================================
// INICIALIZAÇÃO DO FIREBASE (BANCO DE CONTINGÊNCIA E ESPELHO EM NUVEM)
// =========================================================================

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db: Firestore = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

let firestorePermissionDenied = false;

function notifyFirebaseAuthStatusChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('firebase_auth_status_changed', {
        detail: getFirebaseAuthState(),
      })
    );
  }
}

export function getFirebaseAuthState(): {
  signedIn: boolean;
  email: string | null;
  displayName: string | null;
  permissionDenied: boolean;
} {
  const u = auth.currentUser;
  return {
    signedIn: !!u,
    email: u?.email || null,
    displayName: u?.displayName || null,
    permissionDenied: firestorePermissionDenied,
  };
}

export function hasFirestorePermissionError(): boolean {
  return firestorePermissionDenied;
}

export function subscribeToFirebaseAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user) {
      firestorePermissionDenied = false;
    }
    notifyFirebaseAuthStatusChanged();
    callback(user);
  });
}

export async function signInWithGoogleForFirebase(): Promise<{ user: User | null; error?: string }> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    firestorePermissionDenied = false;
    notifyFirebaseAuthStatusChanged();
    return { user: result.user };
  } catch (error: any) {
    const code = String(error?.code || '');
    const message =
      code === 'auth/popup-closed-by-user'
        ? 'Janela de login fechada antes da confirmação.'
        : code === 'auth/popup-blocked'
        ? 'O navegador bloqueou o popup do Google. Permita popups para conectar ao Firebase.'
        : error?.message || 'Não foi possível conectar com a conta Google.';
    return { user: null, error: message };
  }
}

export async function signOutFirebaseAuth(): Promise<void> {
  try {
    await signOut(auth);
  } finally {
    notifyFirebaseAuthStatusChanged();
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  const errMsgLower = errInfo.error.toLowerCase();
  if (
    errMsgLower.includes('permission') ||
    errMsgLower.includes('insufficient permissions') ||
    errMsgLower.includes('permission-denied')
  ) {
    if (!firestorePermissionDenied) {
      firestorePermissionDenied = true;
      notifyFirebaseAuthStatusChanged();
    }
  }
  console.warn('[Firestore Error]', JSON.stringify(errInfo));
  return errInfo;
}

let firebaseConnectionReady: boolean | null = null;

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    firebaseConnectionReady = true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      firebaseConnectionReady = false;
      console.error('Please check your Firebase configuration.');
    } else {
      // Documento de teste ausente ou permissão restrita, porém o servidor respondeu
      firebaseConnectionReady = true;
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}

export function isFirebaseReady(): boolean {
  return firebaseConnectionReady !== false && !!firebaseConfig.projectId;
}

export function getFirebaseProjectSummary() {
  return {
    projectId: firebaseConfig.projectId,
    databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
  };
}

// =========================================================================
// MAPEAMENTO TABELAS SUPABASE <-> COLEÇÕES FIRESTORE
// =========================================================================

const SUPABASE_TO_FIRESTORE_COLLECTION: Record<string, string> = {
  production_entries: 'productionEntries',
  personnel_logs: 'personnelLogs',
  employees: 'employees',
  collaborators: 'collaborators',
  system_users: 'system_users',
  settings: 'settings',
  shifts: 'shifts',
  training_records: 'training_records',
  operator_training_sheets: 'operator_training_sheets',
  stock_entries: 'stock_entries',
  ribbon_cutting_entries: 'ribbon_cutting_entries',
  maintenance_issues: 'maintenance_issues',
  maintenance_requests: 'maintenance_requests',
  vacations: 'vacations',
  lunch_schedules: 'lunch_schedules',
  overtime_requests: 'overtime_requests',
  overtime_entries: 'overtime_entries',
  reasons_library: 'reasons_library',
  custom_sectors: 'custom_sectors',
  bonus_incidents: 'bonus_incidents',
  machine_goal_configs: 'machine_goal_configs',
  operator_penalties: 'operator_penalties',
  company_notices: 'company_notices',
  weekly_meetings: 'weekly_meetings',
  active_sessions: 'active_sessions',
  access_logs: 'access_logs',
  user_activity_logs: 'user_activity_logs',
  deletedProductionEntries: 'deletedProductionEntries',
  audit_trail: 'audit_trail',
};

export function resolveFirestoreCollection(supabaseTable: string): string {
  return SUPABASE_TO_FIRESTORE_COLLECTION[supabaseTable] || supabaseTable;
}

function sanitizeDocId(rawId: string): string {
  // IDs do Firestore não podem conter '/'
  return String(rawId || '')
    .trim()
    .replace(/\//g, '__');
}

/**
 * Remove valores `undefined`, funções e números `NaN`/`Infinity` recursivamente,
 * pois o Firestore rejeita documentos com `undefined`.
 */
export function sanitizeForFirestore<T = any>(value: T): T {
  if (value === null || value === undefined) return null as unknown as T;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (typeof value === 'string' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined && typeof item !== 'function')
      .map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      if (v === undefined || typeof v === 'function') continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Converte um documento lido do Firestore para um formato 100% compatível com os
 * mapeadores existentes do sistema (`mapRawRow`, `mapSupabaseRowToProductionEntry`,
 * `mapSupabaseRowToSystemUser`, etc.), suportando tanto documentos espelhados novos
 * quanto documentos legados já presentes no Firestore.
 */
function normalizeFirestoreDocToSupabaseRow(
  supabaseTable: string,
  docId: string,
  docData: Record<string, any>
): Record<string, any> {
  const id = String(docData?.id || docId);
  const updatedAt = docData?.updated_at || docData?.updatedAt || null;

  if (supabaseTable === 'system_users') {
    const existingPerms =
      docData?.permissions && typeof docData.permissions === 'object'
        ? { ...docData.permissions }
        : {};
    const existingMeta =
      existingPerms.__userMeta && typeof existingPerms.__userMeta === 'object'
        ? { ...existingPerms.__userMeta }
        : {};

    const resolvedIsFirstAccess =
      existingMeta.isFirstAccess !== undefined
        ? !!existingMeta.isFirstAccess
        : docData?.isFirstAccess !== undefined
          ? !!docData.isFirstAccess
          : false;

    const metaPass =
      existingMeta.password !== undefined && existingMeta.password !== null
        ? String(existingMeta.password)
        : '';
    const topPass =
      docData?.password !== undefined && docData?.password !== null
        ? String(docData.password)
        : '';
    const resolvedPassword = resolvedIsFirstAccess
      ? ''
      : metaPass.length > 0
        ? metaPass
        : topPass;

    existingPerms.__userMeta = {
      ...existingMeta,
      registration: String(
        existingMeta.registration ||
          docData?.registration ||
          (docData?.email ? String(docData.email).replace(/@user\.local$/, '') : '')
      ).trim(),
      password: resolvedPassword,
      isFirstAccess: resolvedIsFirstAccess,
      biometricId: existingMeta.biometricId ?? docData?.biometricId ?? null,
      passwordChangedAt: existingMeta.passwordChangedAt ?? docData?.passwordChangedAt ?? null,
      forceLogoutAt: existingMeta.forceLogoutAt ?? docData?.forceLogoutAt ?? null,
      sessionVersion:
        typeof existingMeta.sessionVersion === 'number'
          ? existingMeta.sessionVersion
          : typeof docData?.sessionVersion === 'number'
            ? docData.sessionVersion
            : 0,
    };

    return {
      ...docData,
      id,
      name: docData?.name || '',
      role: docData?.role || 'Operador',
      email: docData?.email || `${existingPerms.__userMeta.registration || id}@user.local`,
      permissions: existingPerms,
      updated_at: updatedAt,
    };
  }

  if (supabaseTable === 'reasons_library') {
    return {
      ...docData,
      id,
      reason: docData?.reason || docData?.raw_data?.reason || '',
      category: docData?.category || docData?.raw_data?.category || '',
      sector: docData?.sector || docData?.raw_data?.sector || 'Extrusão',
      created_at: docData?.created_at || docData?.createdAt || updatedAt || '',
    };
  }

  // Se o documento já contém raw_data (espelhado pelo novo formato), mescla campos top-level + raw_data
  if (docData?.raw_data && typeof docData.raw_data === 'object') {
    const mergedRaw = {
      ...docData,
      ...docData.raw_data,
      id,
    };
    delete (mergedRaw as any).raw_data;
    return {
      ...docData,
      id,
      updated_at: updatedAt,
      raw_data: mergedRaw,
    };
  }

  // Documento legado salvo diretamente em formato plano no Firestore
  return {
    ...docData,
    id,
    updated_at: updatedAt,
    raw_data: { ...docData, id },
  };
}

function buildFirestorePayloadFromSupabaseRow(
  supabaseTable: string,
  row: Record<string, any>
): Record<string, any> {
  const nowIso = new Date().toISOString();
  const id = String(row.id || '');

  if (supabaseTable === 'settings') {
    return sanitizeForFirestore({
      id,
      key: row.key || id,
      data: row.data !== undefined ? row.data : row,
      updated_at: row.updated_at || nowIso,
    });
  }

  if (supabaseTable === 'system_users') {
    const meta = row.permissions?.__userMeta || {};
    const sessionVersion =
      typeof meta.sessionVersion === 'number'
        ? meta.sessionVersion
        : typeof row.sessionVersion === 'number'
          ? row.sessionVersion
          : 0;
    return sanitizeForFirestore({
      ...row,
      id,
      registration: meta.registration || row.registration || '',
      password: meta.password ?? row.password ?? '',
      isFirstAccess: meta.isFirstAccess !== undefined ? !!meta.isFirstAccess : !!row.isFirstAccess,
      passwordChangedAt: meta.passwordChangedAt ?? row.passwordChangedAt ?? null,
      forceLogoutAt: meta.forceLogoutAt ?? row.forceLogoutAt ?? null,
      sessionVersion,
      updated_at: row.updated_at || nowIso,
    });
  }

  if (row.raw_data && typeof row.raw_data === 'object') {
    return sanitizeForFirestore({
      ...row.raw_data,
      id,
      updated_at: row.updated_at || row.raw_data.updatedAt || nowIso,
      updatedAt: row.raw_data.updatedAt || row.updated_at || nowIso,
    });
  }

  return sanitizeForFirestore({
    ...row,
    id,
    updated_at: row.updated_at || row.updatedAt || nowIso,
  });
}

// =========================================================================
// LEITURAS DO FIRESTORE (FAILOVER AUTOMÁTICO)
// =========================================================================

const FIRESTORE_FALLBACK_ALIASES: Record<string, string[]> = {
  production_entries: ['productionEntries', 'production_entries'],
  personnel_logs: ['personnelLogs', 'personnel_logs'],
  maintenance_requests: ['maintenance_requests', 'maintenance_issues'],
  maintenance_issues: ['maintenance_issues', 'maintenance_requests'],
};

function extractUpdatedAtSortKey(row: any): string {
  const candidate = row?.updated_at || row?.updatedAt || row?.raw_data?.updatedAt || row?.raw_data?.updated_at || row?.created_at || row?.createdAt || '';
  if (!candidate) return '';
  if (typeof candidate === 'string') return candidate;
  if (typeof candidate?.toDate === 'function') {
    try { return candidate.toDate().toISOString(); } catch { return ''; }
  }
  if (typeof candidate?.seconds === 'number') {
    try { return new Date(candidate.seconds * 1000).toISOString(); } catch { return ''; }
  }
  return String(candidate);
}

export async function fetchAllFromFirestore(supabaseTable: string): Promise<any[]> {
  const primary = resolveFirestoreCollection(supabaseTable);
  const candidates = FIRESTORE_FALLBACK_ALIASES[supabaseTable] || [primary];
  const mergedById = new Map<string, any>();

  for (const collectionName of candidates) {
    try {
      const snapshot = await getDocs(collection(db, collectionName));
      firestorePermissionDenied = false;
      if (!snapshot.empty) {
        snapshot.docs.forEach((docSnap) => {
          const normalized = normalizeFirestoreDocToSupabaseRow(
            supabaseTable,
            docSnap.id,
            (docSnap.data() || {}) as Record<string, any>
          );
          const existing = mergedById.get(normalized.id);
          if (!existing) {
            mergedById.set(normalized.id, normalized);
          } else {
            // Mantém a versão com updated_at mais recente quando o mesmo ID existir nas duas coleções
            const prevTs = extractUpdatedAtSortKey(existing);
            const nextTs = extractUpdatedAtSortKey(normalized);
            if (nextTs && (!prevTs || nextTs > prevTs)) {
              mergedById.set(normalized.id, normalized);
            }
          }
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, collectionName);
      // Se for erro de permissão, não tenta coleções duplicadas em cascata
      if (firestorePermissionDenied) break;
    }
  }

  return Array.from(mergedById.values());
}

/**
 * Escuta em tempo real mudanças em `system_users` no Firestore (somente quando
 * houver sessão Google/Firebase autenticada) para propagar alterações de senha,
 * permissões e desconexão remota ("Deslogar de todos os aparelhos") em segundos.
 */
export function subscribeSystemUsersFromFirestore(
  onUsers: (rows: Record<string, any>[]) => void
): () => void {
  if (!auth.currentUser) {
    return () => {};
  }
  const colRef = collection(db, resolveFirestoreCollection('system_users'));
  return onSnapshot(
    colRef,
    (snapshot) => {
      firestorePermissionDenied = false;
      const rows = snapshot.docs.map((docSnap) =>
        normalizeFirestoreDocToSupabaseRow(
          'system_users',
          docSnap.id,
          (docSnap.data() || {}) as Record<string, any>
        )
      );
      onUsers(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'system_users');
    }
  );
}

export async function fetchSettingsFromFirestore<T = any>(key: string): Promise<T | null> {
  const safeKey = sanitizeDocId(key);
  if (!safeKey) return null;
  const path = `settings/${safeKey}`;
  try {
    const snap = await getDoc(doc(db, 'settings', safeKey));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, any>;
    if (!raw) return null;
    if (raw.data !== undefined) {
      return raw.data as T;
    }
    return raw as T;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
}

export async function fetchReasonsByCategoryFromFirestore(
  category: string
): Promise<Array<{ id: string; reason: string; category: string }>> {
  const all = await fetchAllFromFirestore('reasons_library');
  return all
    .filter((r) => String(r.category || '') === category)
    .map((r) => ({
      id: String(r.id),
      reason: String(r.reason || '').trim(),
      category: String(r.category || category),
    }))
    .filter((r) => r.reason.length > 0);
}

// =========================================================================
// GRAVAÇÕES E EXCLUSÕES NO FIRESTORE (ESPELHO DUAL-WRITE)
// =========================================================================

export async function saveDocToFirestore(
  supabaseTable: string,
  row: Record<string, any>
): Promise<boolean> {
  if (!row || !row.id) return false;
  const collectionName = resolveFirestoreCollection(supabaseTable);
  const safeId = sanitizeDocId(String(row.id));
  if (!safeId) return false;

  const payload = buildFirestorePayloadFromSupabaseRow(supabaseTable, row);
  const docPath = `${collectionName}/${safeId}`;

  try {
    await setDoc(doc(db, collectionName, safeId), payload, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}

export async function saveSettingsToFirestore(key: string, data: any): Promise<boolean> {
  const safeKey = sanitizeDocId(key);
  if (!safeKey) return false;
  const nowIso = new Date().toISOString();
  const payload = sanitizeForFirestore({
    id: key,
    key,
    data,
    updated_at: nowIso,
  });
  const docPath = `settings/${safeKey}`;
  try {
    await setDoc(doc(db, 'settings', safeKey), payload, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}

export async function deleteDocFromFirestore(supabaseTable: string, id: string): Promise<boolean> {
  const safeId = sanitizeDocId(id);
  if (!safeId) return false;
  const primary = resolveFirestoreCollection(supabaseTable);
  const candidates = FIRESTORE_FALLBACK_ALIASES[supabaseTable] || [primary];
  let anySuccess = false;
  for (const collectionName of candidates) {
    const docPath = `${collectionName}/${safeId}`;
    try {
      await deleteDoc(doc(db, collectionName, safeId));
      anySuccess = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, docPath);
      if (firestorePermissionDenied) break;
    }
  }
  return anySuccess;
}

export async function deleteDocsBatchFromFirestore(
  supabaseTable: string,
  ids: string[]
): Promise<boolean> {
  if (!ids || ids.length === 0) return true;
  const collectionName = resolveFirestoreCollection(supabaseTable);
  let allOk = true;
  const chunkSize = 400;

  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize).map(sanitizeDocId).filter(Boolean);
    if (chunk.length === 0) continue;
    try {
      const batch = writeBatch(db);
      chunk.forEach((docId) => {
        batch.delete(doc(db, collectionName, docId));
      });
      await batch.commit();
    } catch (error) {
      allOk = false;
      handleFirestoreError(error, OperationType.DELETE, collectionName);
    }
  }
  return allOk;
}

export async function upsertBatchToFirestore(
  supabaseTable: string,
  items: any[]
): Promise<{ written: number; failed: number }> {
  if (!Array.isArray(items) || items.length === 0) {
    return { written: 0, failed: 0 };
  }

  const collectionName = resolveFirestoreCollection(supabaseTable);
  let written = 0;
  let failed = 0;
  const chunkSize = 350;

  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    try {
      const batch = writeBatch(db);
      let batchCount = 0;

      for (const item of chunk) {
        if (!item || !item.id) continue;
        const safeId = sanitizeDocId(String(item.id));
        if (!safeId) continue;
        const payload = buildFirestorePayloadFromSupabaseRow(supabaseTable, item);
        batch.set(doc(db, collectionName, safeId), payload, { merge: true });
        batchCount++;
      }

      if (batchCount > 0) {
        await batch.commit();
        written += batchCount;
      }
    } catch (batchErr) {
      handleFirestoreError(batchErr, OperationType.WRITE, collectionName);
      // Fallback documento a documento para que um registro problemático não impeça os demais
      for (const item of chunk) {
        if (!item || !item.id) continue;
        const ok = await saveDocToFirestore(supabaseTable, item);
        if (ok) written++;
        else failed++;
      }
    }
  }

  return { written, failed };
}

// =========================================================================
// SINCRONIZAÇÃO COMPLETA DO BANCO DE DADOS DO SISTEMA PARA O FIREBASE
// =========================================================================

export interface FullFirebaseSyncPayload {
  productionEntries?: any[];
  ribbonEntries?: any[];
  employees?: any[];
  collaborators?: any[];
  systemUsers?: any[];
  personnelLogs?: any[];
  stockEntries?: any[];
  vacations?: any[];
  operatorPenalties?: any[];
  companyNotices?: any[];
  trainingRecords?: any[];
  operatorTrainingSheets?: any[];
  shifts?: any[];
  customSectors?: any[];
  overtimeEntries?: any[];
  overtimeRequests?: any[];
  maintenanceRequests?: any[];
  lunchSchedules?: any[];
  bonusIncidents?: any[];
  machineGoalConfigs?: any[];
  reasonsLibrary?: any[];
  deletedProductionIds?: string[];
  globalSettings?: Record<string, any>;
  trainingTemplate?: Record<string, any> | null;
}

export interface FullFirebaseSyncResult {
  success: boolean;
  totalDocs: number;
  collectionsSynced: number;
  details: Record<string, number>;
  errors: string[];
}

export async function syncAllSystemDataToFirestore(
  payload: FullFirebaseSyncPayload,
  onProgress?: (label: string) => void
): Promise<FullFirebaseSyncResult> {
  const details: Record<string, number> = {};
  const errors: string[] = [];
  let totalDocs = 0;
  let collectionsSynced = 0;

  const syncTable = async (supabaseTable: string, label: string, rows?: any[]) => {
    if (!Array.isArray(rows) || rows.length === 0) return;
    onProgress?.(label);
    try {
      const res = await upsertBatchToFirestore(supabaseTable, rows);
      details[supabaseTable] = res.written;
      totalDocs += res.written;
      if (res.written > 0) collectionsSynced++;
      if (res.failed > 0) {
        errors.push(`${label}: ${res.failed} registro(s) falharam`);
      }
    } catch (err: any) {
      errors.push(`${label}: ${err?.message || 'erro desconhecido'}`);
    }
  };

  await syncTable('employees', 'Funcionários / Equipe', payload.employees);
  await syncTable('collaborators', 'Colaboradores', payload.collaborators);
  await syncTable('system_users', 'Usuários do Sistema', payload.systemUsers);
  await syncTable('shifts', 'Turnos', payload.shifts);
  await syncTable('custom_sectors', 'Setores Personalizados', payload.customSectors);
  await syncTable('production_entries', 'Lançamentos de Produção', payload.productionEntries);
  await syncTable('ribbon_cutting_entries', 'Corte de Fita', payload.ribbonEntries);
  await syncTable('stock_entries', 'Estoque Diário', payload.stockEntries);
  await syncTable('vacations', 'Férias', payload.vacations);
  await syncTable('personnel_logs', 'Histórico de Pessoal', payload.personnelLogs);
  await syncTable('training_records', 'Treinamentos', payload.trainingRecords);
  await syncTable('operator_training_sheets', 'Fichas de Treinamento', payload.operatorTrainingSheets);
  await syncTable('operator_penalties', 'Ocorrências de Operadores', payload.operatorPenalties);
  await syncTable('company_notices', 'Avisos e Comunicados', payload.companyNotices);
  await syncTable('overtime_entries', 'Horas Extras', payload.overtimeEntries);
  await syncTable('overtime_requests', 'Solicitações de Horas Extras', payload.overtimeRequests);
  await syncTable('maintenance_requests', 'Manutenção', payload.maintenanceRequests);
  await syncTable('lunch_schedules', 'Escala de Almoço', payload.lunchSchedules);
  await syncTable('reasons_library', 'Biblioteca de Motivos', payload.reasonsLibrary);

  if (Array.isArray(payload.bonusIncidents) && payload.bonusIncidents.length > 0) {
    onProgress?.('Incidentes de Bônus');
    const ok = await saveSettingsToFirestore('kv_bonus_incidents', {
      items: payload.bonusIncidents,
      updatedAt: new Date().toISOString(),
    });
    const batchRes = await upsertBatchToFirestore('bonus_incidents', payload.bonusIncidents);
    if (ok || batchRes.written > 0) {
      details.bonus_incidents = Math.max(batchRes.written, payload.bonusIncidents.length);
      totalDocs += payload.bonusIncidents.length;
      collectionsSynced++;
    }
  }

  if (Array.isArray(payload.machineGoalConfigs) && payload.machineGoalConfigs.length > 0) {
    onProgress?.('Metas por Máquina');
    const ok = await saveSettingsToFirestore('kv_machine_goal_configs', {
      items: payload.machineGoalConfigs,
      updatedAt: new Date().toISOString(),
    });
    const batchRes = await upsertBatchToFirestore('machine_goal_configs', payload.machineGoalConfigs);
    if (ok || batchRes.written > 0) {
      details.machine_goal_configs = Math.max(batchRes.written, payload.machineGoalConfigs.length);
      totalDocs += payload.machineGoalConfigs.length;
      collectionsSynced++;
    }
  }

  if (Array.isArray(payload.deletedProductionIds) && payload.deletedProductionIds.length > 0) {
    onProgress?.('Registros Excluídos');
    const items = payload.deletedProductionIds.map((id) => ({
      id,
      deletedAt: new Date().toISOString(),
      deletedBy: 'Sincronização Firebase',
    }));
    const ok = await saveSettingsToFirestore('kv_deletedProductionEntries', {
      items,
      updatedAt: new Date().toISOString(),
    });
    if (ok) {
      details.deletedProductionEntries = items.length;
      collectionsSynced++;
    }
  }

  if (payload.globalSettings && Object.keys(payload.globalSettings).length > 0) {
    onProgress?.('Configurações Globais e Operadores');
    const ok = await saveSettingsToFirestore('global', {
      ...payload.globalSettings,
      lastFirebaseSync: new Date().toISOString(),
    });
    if (ok) {
      details.settings_global = 1;
      totalDocs += 1;
      collectionsSynced++;
    } else {
      errors.push('Configurações Globais: falha ao gravar no Firebase');
    }
  }

  if (payload.trainingTemplate) {
    onProgress?.('Modelo de Treinamento');
    const ok = await saveSettingsToFirestore('training_template', payload.trainingTemplate);
    if (ok) {
      details.settings_training_template = 1;
      totalDocs += 1;
      collectionsSynced++;
    }
  }

  return {
    success: errors.length === 0 && totalDocs > 0,
    totalDocs,
    collectionsSynced,
    details,
    errors,
  };
}
