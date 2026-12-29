import { createClient, SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';

// =========================================================================
// MODO OFFLINE / PROTEÇÃO DE CONEXÃO DO SUPABASE (SEM FIREBASE / GOOGLE)
// Todas as leituras e gravações vão exclusivamente para o Supabase.
// Em falhas momentâneas de rede, gravações pendentes ficam na fila offline
// local (outbox) e são reenviadas automaticamente ao Supabase.
// =========================================================================
const SB_BACKOFF_STORAGE_KEY = 'sb_rate_limit_backoff_v2';
const RATE_LIMIT_BACKOFF_STEPS_MS = [
  120 * 1000,   // 2 min
  240 * 1000,   // 4 min
  480 * 1000,   // 8 min
  900 * 1000,   // 15 min
  1800 * 1000,  // 30 min (teto)
];
const TRANSIENT_BACKOFF_STEPS_MS = [
  30 * 1000,    // 30s
  60 * 1000,    // 1 min
  120 * 1000,   // 2 min
  300 * 1000,   // 5 min (teto)
];

let supabaseOfflineUntil = 0;
let supabaseUnavailableReason = '';
let supabaseBackoffStreak = 0;
let supabaseBackoffIsRateLimit = false;
let supabaseBackoffHydrated = false;

function hydrateBackoffFromStorage(): void {
  if (supabaseBackoffHydrated) return;
  supabaseBackoffHydrated = true;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = localStorage.getItem(SB_BACKOFF_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const until = Number(parsed.until || 0);
    if (until > Date.now()) {
      supabaseOfflineUntil = until;
      supabaseBackoffStreak = Math.max(1, Number(parsed.streak || 1));
      supabaseUnavailableReason = String(parsed.reason || '');
      supabaseBackoffIsRateLimit = Boolean(parsed.isRateLimit);
    } else if (Number(parsed.streak || 0) > 0 && Date.now() - until < 30 * 60 * 1000) {
      // Mantém streak recente por 30 min caso nova tentativa também falhe imediatamente
      supabaseBackoffStreak = Number(parsed.streak || 0);
      supabaseBackoffIsRateLimit = Boolean(parsed.isRateLimit);
    } else {
      localStorage.removeItem(SB_BACKOFF_STORAGE_KEY);
    }
  } catch {}
}

function persistBackoffToStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (supabaseOfflineUntil <= 0 && supabaseBackoffStreak <= 0) {
      localStorage.removeItem(SB_BACKOFF_STORAGE_KEY);
      return;
    }
    localStorage.setItem(
      SB_BACKOFF_STORAGE_KEY,
      JSON.stringify({
        until: supabaseOfflineUntil,
        streak: supabaseBackoffStreak,
        reason: supabaseUnavailableReason,
        isRateLimit: supabaseBackoffIsRateLimit,
      })
    );
  } catch {}
}

export function isSupabaseRateLimitError(errOrMessage: any): boolean {
  if (!errOrMessage) return false;
  const status = Number(errOrMessage?.status || errOrMessage?.statusCode || 0);
  if (status === 429 || status === 402) return true;
  const msg = String(
    typeof errOrMessage === 'string'
      ? errOrMessage
      : errOrMessage?.message || errOrMessage?.error_description || errOrMessage?.details || errOrMessage || ''
  ).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('rate') ||
    msg.includes('too many requests') ||
    msg.includes('throttl') ||
    msg.includes('exceed') ||
    msg.includes('quota')
  );
}

export function isSupabaseBlockedError(err: any): boolean {
  if (!err) return false;
  if (isSupabaseRateLimitError(err)) return true;
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 402 || status === 403 || status === 429 || status >= 500) return true;
  const msg = String(err?.message || err?.error_description || err?.details || err || '').toLowerCase();
  return (
    msg.includes('402') ||
    msg.includes('payment') ||
    msg.includes('restricted') ||
    msg.includes('suspend') ||
    msg.includes('billing') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('service unavailable') ||
    msg.includes('timeout')
  );
}

export function isSupabaseOfflineActive(): boolean {
  hydrateBackoffFromStorage();
  return Date.now() < supabaseOfflineUntil;
}

export function getSupabaseBackoffState(): {
  active: boolean;
  remainingMs: number;
  until: number;
  streak: number;
  reason: string;
  isRateLimit: boolean;
} {
  hydrateBackoffFromStorage();
  const remainingMs = Math.max(0, supabaseOfflineUntil - Date.now());
  return {
    active: remainingMs > 0,
    remainingMs,
    until: supabaseOfflineUntil,
    streak: supabaseBackoffStreak,
    reason: supabaseUnavailableReason,
    isRateLimit: supabaseBackoffIsRateLimit,
  };
}

export function markSupabaseUnavailable(reason = 'Supabase temporariamente inacessível (usando cache local)'): void {
  hydrateBackoffFromStorage();
  const now = Date.now();
  const wasActive = now < supabaseOfflineUntil;
  const isRateLimit = isSupabaseRateLimitError(reason);

  // Só incrementa o degrau de backoff uma vez por janela (ou ao escalar de erro transitório para rate limit)
  if (!wasActive) {
    supabaseBackoffStreak = Math.min(supabaseBackoffStreak + 1, 10);
  } else if (isRateLimit && !supabaseBackoffIsRateLimit) {
    supabaseBackoffStreak = Math.max(1, supabaseBackoffStreak);
  }

  supabaseBackoffIsRateLimit = supabaseBackoffIsRateLimit || isRateLimit;
  const steps = supabaseBackoffIsRateLimit ? RATE_LIMIT_BACKOFF_STEPS_MS : TRANSIENT_BACKOFF_STEPS_MS;
  const stepIdx = Math.min(Math.max(0, supabaseBackoffStreak - 1), steps.length - 1);
  const backoffMs = steps[stepIdx];

  supabaseOfflineUntil = Math.max(supabaseOfflineUntil, now + backoffMs);
  supabaseUnavailableReason = String(reason || 'Supabase temporariamente indisponível');
  persistBackoffToStorage();

  if (!wasActive && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('supabase_status_changed', {
        detail: {
          offline: true,
          reason: supabaseUnavailableReason,
          retryInMs: Math.max(0, supabaseOfflineUntil - now),
          streak: supabaseBackoffStreak,
          isRateLimit: supabaseBackoffIsRateLimit,
        },
      })
    );
  }
}

export function markSupabaseAvailable(): void {
  hydrateBackoffFromStorage();
  const wasActive = Date.now() < supabaseOfflineUntil;
  const hadStreak = supabaseBackoffStreak > 0;
  supabaseOfflineUntil = 0;
  supabaseUnavailableReason = '';
  supabaseBackoffStreak = 0;
  supabaseBackoffIsRateLimit = false;
  if (wasActive || hadStreak) {
    persistBackoffToStorage();
  }
  if (wasActive && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('supabase_status_changed', {
        detail: { offline: false, reason: '', retryInMs: 0, streak: 0, isRateLimit: false },
      })
    );
  }
}

export function resetSupabaseCircuitBreaker(force = false): void {
  hydrateBackoffFromStorage();
  // Nunca limpa automaticamente uma janela ativa de rate limit (ex.: em reload da TV);
  // exige force=true (clique manual do operador).
  if (!force && Date.now() < supabaseOfflineUntil && supabaseBackoffIsRateLimit) {
    return;
  }
  supabaseOfflineUntil = 0;
  supabaseUnavailableReason = '';
  if (force) {
    supabaseBackoffStreak = 0;
    supabaseBackoffIsRateLimit = false;
  }
  persistBackoffToStorage();
}

// Obtenção flexível das chaves: Suporta variáveis Vite (.env) ou configuração dinâmica salva pelo usuário no navegador
export function getStoredSupabaseConfig() {
  const defaultUrl = 'https://xhhfaryqenjpqkffhbnr.supabase.co';
  const defaultKey = 'sb_publishable_uq5OUxiaTB-zXBfzthVyhw_n2S5nNmy';

  const envUrl = (import.meta.env.VITE_SUPABASE_URL || defaultUrl).trim();
  const envAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || defaultKey).trim();

  const localUrl = (typeof window !== 'undefined' ? localStorage.getItem('manupackaging_supabase_url') || '' : '').trim();
  const localAnonKey = (typeof window !== 'undefined' ? localStorage.getItem('manupackaging_supabase_anon_key') || localStorage.getItem('manupackaging_supabase_publishable_key') || '' : '').trim();

  const url = localUrl || envUrl;
  const anonKey = localAnonKey || envAnonKey;

  const source: 'env' | 'localStorage' | 'none' = (localUrl && localAnonKey) ? 'localStorage' : (url && anonKey ? 'env' : 'none');

  return {
    url,
    anonKey,
    hasConfig: !!(url && anonKey && url.startsWith('http')),
    source
  };
}

let supabaseInstance: SupabaseClient | null = null;
let currentConfigKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const config = getStoredSupabaseConfig();
  if (!config.hasConfig) {
    return null;
  }

  const key = `${config.url}_${config.anonKey.slice(0, 8)}`;
  if (!supabaseInstance || currentConfigKey !== key) {
    try {
      supabaseInstance = createClient(config.url, config.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
        realtime: {
          params: {
            eventsPerSecond: 10
          }
        }
      });
      currentConfigKey = key;
    } catch (err) {
      console.warn('Erro ao instanciar Supabase Client:', err);
      supabaseInstance = null;
    }
  }

  return supabaseInstance;
}

export function isSupabaseConfigured(): boolean {
  return getStoredSupabaseConfig().hasConfig;
}

export function saveCustomSupabaseConfig(url: string, anonKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const cleanUrl = url.trim();
    const cleanKey = anonKey.trim();
    if (!cleanUrl || !cleanKey) return false;

    localStorage.setItem('manupackaging_supabase_url', cleanUrl);
    localStorage.setItem('manupackaging_supabase_anon_key', cleanKey);
    supabaseInstance = null; // Força recriação na próxima chamada
    return true;
  } catch (e) {
    console.error('Erro ao salvar configuração do Supabase:', e);
    return false;
  }
}

export function removeCustomSupabaseConfig(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('manupackaging_supabase_url');
  localStorage.removeItem('manupackaging_supabase_anon_key');
  supabaseInstance = null;
}

export async function testSupabaseConnection(): Promise<{ success: boolean; latencyMs?: number; message?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, message: 'URL ou Chave Anônima do Supabase não configuradas.' };
  }

  const start = Date.now();
  try {
    const { error } = await client.from('production_entries').select('id').limit(1);
    const latency = Date.now() - start;

    if (error) {
      if (error.code === '42P01') {
        return {
          success: false,
          latencyMs: latency,
          message: 'Conectado ao Supabase, mas a tabela "production_entries" ainda não foi criada. Por favor, execute o script supabase-schema.sql no SQL Editor do Supabase.'
        };
      }
      return { success: false, latencyMs: latency, message: `Erro do Supabase: ${error.message} (Código: ${error.code})` };
    }

    return { success: true, latencyMs: latency, message: 'Conexão com o Supabase estabelecida com sucesso!' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Falha ao conectar com o Supabase.' };
  }
}

// =========================================================================
// MAPEADORES DE PRODUÇÃO
// =========================================================================

export function mapProductionEntryToSupabaseRow(entry: any) {
  return {
    id: String(entry.id),
    date: String(entry.date || ''),
    machine: String(entry.machine || 'Cast 1'),
    shift: String(entry.shift || ''),
    operator: String(entry.operator || ''),
    assistant: String(entry.assistant || ''),
    product: String(entry.product || ''),
    thickness: Number(entry.thickness) || 0,
    width: Number(entry.width) || 0,
    net_weight: Number(entry.netWeight) || 0,
    gross_weight: Number(entry.grossWeight) || 0,
    rolls_count: Number(entry.rollsCount) || 0,
    scrap_process: Number(entry.scrapProcess) || 0,
    scrap_mechanical: Number(entry.scrapMechanical) || 0,
    scrap_purge: Number(entry.scrapPurge) || 0,
    scrap_trim: Number(entry.scrapTrim) || 0,
    total_scrap: Number(entry.totalScrap) || 0,
    scrap_reasons: Array.isArray(entry.scrapReasons) ? entry.scrapReasons : [],
    stops: Array.isArray(entry.stops) ? entry.stops : [],
    notes: String(entry.notes || ''),
    speed: Number(entry.speed) || 0,
    rpm: Number(entry.rpm) || 0,
    melt_pressure: Number(entry.meltPressure) || 0,
    melt_temperature: Number(entry.meltTemperature) || 0,
    is_no_work_day: !!entry.isNoWorkDay,
    is_maintenance_entry: !!entry.isMaintenanceEntry,
    user_id: String(entry.userId || 'system'),
    updated_at: entry.updatedAt || new Date().toISOString(),
    raw_data: entry
  };
}

export function mapSupabaseRowToProductionEntry(row: any) {
  if (!row) return null;
  const base = row.raw_data && typeof row.raw_data === 'object' ? { ...row.raw_data } : {};
  return {
    ...base,
    id: row.id,
    date: row.date || base.date,
    machine: row.machine || base.machine,
    shift: row.shift || base.shift,
    operator: row.operator || base.operator,
    assistant: row.assistant || base.assistant,
    product: row.product || base.product,
    thickness: Number(row.thickness) || base.thickness || 0,
    width: Number(row.width) || base.width || 0,
    netWeight: Number(row.net_weight !== undefined ? row.net_weight : base.netWeight) || 0,
    grossWeight: Number(row.gross_weight !== undefined ? row.gross_weight : base.grossWeight) || 0,
    rollsCount: Number(row.rolls_count !== undefined ? row.rolls_count : base.rollsCount) || 0,
    scrapProcess: Number(row.scrap_process !== undefined ? row.scrap_process : base.scrapProcess) || 0,
    scrapMechanical: Number(row.scrap_mechanical !== undefined ? row.scrap_mechanical : base.scrapMechanical) || 0,
    scrapPurge: Number(row.scrap_purge !== undefined ? row.scrap_purge : base.scrapPurge) || 0,
    scrapTrim: Number(row.scrap_trim !== undefined ? row.scrap_trim : base.scrapTrim) || 0,
    totalScrap: Number(row.total_scrap !== undefined ? row.total_scrap : base.totalScrap) || 0,
    scrapReasons: row.scrap_reasons || base.scrapReasons || [],
    stops: row.stops || base.stops || [],
    notes: row.notes || base.notes || '',
    speed: Number(row.speed) || base.speed || 0,
    rpm: Number(row.rpm) || base.rpm || 0,
    meltPressure: Number(row.melt_pressure) || base.meltPressure || 0,
    meltTemperature: Number(row.melt_temperature) || base.meltTemperature || 0,
    isNoWorkDay: row.is_no_work_day !== undefined ? !!row.is_no_work_day : !!base.isNoWorkDay,
    isMaintenanceEntry: row.is_maintenance_entry !== undefined ? !!row.is_maintenance_entry : !!base.isMaintenanceEntry,
    userId: row.user_id || base.userId || 'system',
    updatedAt: row.updated_at || base.updatedAt || new Date().toISOString()
  };
}

// =========================================================================
// FILA OFFLINE AUTOMÁTICA (OUTBOX) PARA RESILIÊNCIA CONTRA QUEDAS / ERRO 402
// =========================================================================
const SB_OFFLINE_OUTBOX_KEY = 'sb_offline_outbox_v1';
const OUTBOX_SKIP_TABLES = new Set(['audit_trail']);

export interface OfflineOutboxItem {
  key: string;
  table: string;
  action: 'upsert' | 'delete';
  row?: any;
  id?: string;
  enqueuedAt: string;
}

function readOfflineOutbox(): OfflineOutboxItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem(SB_OFFLINE_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOfflineOutbox(items: OfflineOutboxItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (items.length === 0) {
      localStorage.removeItem(SB_OFFLINE_OUTBOX_KEY);
    } else {
      localStorage.setItem(SB_OFFLINE_OUTBOX_KEY, JSON.stringify(items));
    }
    window.dispatchEvent(new CustomEvent('supabase_outbox_changed', { detail: { count: items.length } }));
  } catch (err) {
    console.warn('[Supabase Outbox] Falha ao gravar fila offline:', err);
  }
}

export function getOfflineOutboxCount(): number {
  return readOfflineOutbox().length;
}

export function getOfflineOutboxSummary(): { total: number; byTable: Record<string, number> } {
  const items = readOfflineOutbox();
  const byTable: Record<string, number> = {};
  for (const item of items) {
    byTable[item.table] = (byTable[item.table] || 0) + 1;
  }
  return { total: items.length, byTable };
}

export function hasPendingOutboxForTable(table: string, rowId?: string): boolean {
  const items = readOfflineOutbox();
  if (items.length === 0) return false;
  if (rowId) {
    const targetKey = `${table}:${rowId}`;
    return items.some((i) => i.key === targetKey);
  }
  return items.some((i) => i.table === table);
}

export function enqueueOfflineOutboxOp(op: {
  table: string;
  action: 'upsert' | 'delete';
  row?: any;
  id?: string;
}): void {
  if (!op.table || OUTBOX_SKIP_TABLES.has(op.table)) return;
  const rowId = op.action === 'delete' ? String(op.id || '') : String(op.row?.id || '');
  if (!rowId) return;
  const key = `${op.table}:${rowId}`;
  const current = readOfflineOutbox().filter((item) => item.key !== key);
  current.push({
    key,
    table: op.table,
    action: op.action,
    row: op.action === 'upsert' ? op.row : undefined,
    id: rowId,
    enqueuedAt: new Date().toISOString(),
  });
  writeOfflineOutbox(current);
}

export function removeOfflineOutboxOp(table: string, rowId: string): void {
  if (!table || !rowId) return;
  const current = readOfflineOutbox();
  if (current.length === 0) return;
  const targetKey = `${table}:${rowId}`;
  const next = current.filter((item) => item.key !== targetKey);
  if (next.length !== current.length) {
    writeOfflineOutbox(next);
  }
}

let activeOutboxFlushPromise: Promise<{ synced: number; remaining: number; blocked: boolean }> | null = null;

export async function flushOfflineOutboxToSupabase(): Promise<{
  synced: number;
  remaining: number;
  blocked: boolean;
}> {
  if (activeOutboxFlushPromise) return activeOutboxFlushPromise;

  activeOutboxFlushPromise = (async () => {
    const queue = readOfflineOutbox();
    if (queue.length === 0) {
      return { synced: 0, remaining: 0, blocked: false };
    }

    if (isSupabaseOfflineActive()) {
      return { synced: 0, remaining: queue.length, blocked: true };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { synced: 0, remaining: queue.length, blocked: true };
    }

    let synced = 0;
    let remaining = [...queue];

    for (const item of queue) {
      try {
        if (item.action === 'upsert' && item.row) {
          const { error } = await client.from(item.table).upsert(item.row, { onConflict: 'id' });
          if (error) {
            if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
            console.warn(`[Supabase Outbox] Envio pausado em ${item.table} (${error.message})`);
            return { synced, remaining: remaining.length, blocked: true };
          }
        } else if (item.action === 'delete' && item.id) {
          const { error } = await client.from(item.table).delete().eq('id', item.id);
          if (error) {
            if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
            console.warn(`[Supabase Outbox] Exclusão pausada em ${item.table} (${error.message})`);
            return { synced, remaining: remaining.length, blocked: true };
          }
        }
        synced++;
        remaining = remaining.filter((r) => r.key !== item.key);
        writeOfflineOutbox(remaining);
      } catch (err: any) {
        if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
        console.warn(`[Supabase Outbox] Falha de rede ao reenviar ${item.table}:`, err?.message);
        return { synced, remaining: remaining.length, blocked: true };
      }
    }

    markSupabaseAvailable();
    return { synced, remaining: remaining.length, blocked: false };
  })();

  try {
    return await activeOutboxFlushPromise;
  } finally {
    activeOutboxFlushPromise = null;
  }
}

export async function saveProductionEntryToSupabase(entry: any): Promise<boolean> {
  const row = mapProductionEntryToSupabaseRow(entry);
  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row });
    return false;
  }

  try {
    const { error } = await client.from('production_entries').upsert(row, { onConflict: 'id' });
    if (error) {
      if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
      console.warn('Erro ao salvar no Supabase (production_entries), enfileirado offline:', error);
      enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row });
      return false;
    }
    markSupabaseAvailable();
    removeOfflineOutboxOp('production_entries', String(row.id));
    return true;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('Exceção ao gravar no Supabase, enfileirado offline:', err);
    enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row });
    return false;
  }
}

export async function saveProductionEntriesBatchToSupabase(entries: any[]): Promise<boolean> {
  if (!entries || entries.length === 0) return true;
  const rows = entries.map(mapProductionEntryToSupabaseRow);
  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row }));
    return false;
  }

  let allOk = true;
  try {
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error } = await client.from('production_entries').upsert(chunk, { onConflict: 'id' });
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        console.warn('[Supabase] Erro ao salvar produção em lote:', error);
        chunk.forEach((row) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row }));
      } else {
        chunk.forEach((row) => removeOfflineOutboxOp('production_entries', String(row.id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Exceção ao salvar produção em lote:', err?.message);
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'upsert', row }));
    return false;
  }
}

export async function deleteProductionEntryFromSupabase(id: string): Promise<boolean> {
  return deleteProductionEntriesFromSupabase([id]);
}

export async function deleteProductionEntriesFromSupabase(ids: string[]): Promise<boolean> {
  if (!ids || ids.length === 0) return false;
  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'delete', id: String(id) }));
    return false;
  }

  let allOk = true;
  try {
    const chunkSize = 100;
    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const { error } = await client.from('production_entries').delete().in('id', chunk);
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        console.warn('Erro ao deletar lote no Supabase, enfileirado offline:', error);
        chunk.forEach((id) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'delete', id: String(id) }));
      } else {
        chunk.forEach((id) => removeOfflineOutboxOp('production_entries', String(id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('Exceção ao deletar lote no Supabase, enfileirado offline:', err);
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'production_entries', action: 'delete', id: String(id) }));
    return false;
  }
}

export async function fetchAllProductionWithStatusFromSupabase(options?: {
  sinceUpdatedAt?: string | null;
  recentDays?: number | null;
}): Promise<{ ok: boolean; entries: any[] }> {
  if (isSupabaseOfflineActive()) return { ok: false, entries: [] };
  const client = getSupabaseClient();
  if (!client) return { ok: false, entries: [] };

  try {
    const pageSize = 1000;
    let from = 0;
    let allRows: any[] = [];
    let hasMore = true;
    let hadError = false;

    let cutoffDateStr: string | null = null;
    if (options?.recentDays && options.recentDays > 0) {
      const d = new Date();
      d.setDate(d.getDate() - options.recentDays);
      cutoffDateStr = d.toISOString().slice(0, 10);
    }

    while (hasMore) {
      let query = client
        .from('production_entries')
        .select('id, date, updated_at, raw_data')
        .order('date', { ascending: false })
        .range(from, from + pageSize - 1);

      if (options?.sinceUpdatedAt) {
        query = query.gte('updated_at', options.sinceUpdatedAt);
      }
      if (cutoffDateStr) {
        query = query.gte('date', cutoffDateStr);
      }

      const { data, error } = await query;

      if (error) {
        hadError = true;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        console.warn('Erro ao buscar lançamentos no Supabase:', error);
        break;
      }

      if (data && data.length > 0) {
        allRows = allRows.concat(data);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      } else {
        hasMore = false;
      }
    }

    if (!hadError) markSupabaseAvailable();
    return {
      ok: !hadError,
      entries: allRows.map(mapSupabaseRowToProductionEntry).filter(Boolean)
    };
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('Exceção ao buscar do Supabase com paginação:', err);
    return { ok: false, entries: [] };
  }
}

export async function fetchAllProductionFromSupabase(options?: {
  sinceUpdatedAt?: string | null;
  recentDays?: number | null;
}): Promise<any[]> {
  const res = await fetchAllProductionWithStatusFromSupabase(options);
  return res.entries;
}

export async function fetchAllRibbonWithStatusFromSupabase(options?: {
  sinceUpdatedAt?: string | null;
}): Promise<{ ok: boolean; entries: any[] }> {
  if (isSupabaseOfflineActive()) return { ok: false, entries: [] };
  const client = getSupabaseClient();
  if (!client) return { ok: false, entries: [] };

  try {
    const pageSize = 1000;
    let from = 0;
    let allRows: any[] = [];
    let hasMore = true;
    let hadError = false;

    while (hasMore) {
      let query = client
        .from('ribbon_cutting_entries')
        .select('id, date, updated_at, raw_data')
        .order('date', { ascending: false })
        .range(from, from + pageSize - 1);

      if (options?.sinceUpdatedAt) {
        query = query.gte('updated_at', options.sinceUpdatedAt);
      }

      const { data, error } = await query;

      if (error) {
        hadError = true;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        console.warn('Erro ao buscar corte de fita no Supabase:', error);
        break;
      }

      if (data && data.length > 0) {
        allRows = allRows.concat(data);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      } else {
        hasMore = false;
      }
    }

    if (!hadError) markSupabaseAvailable();
    return {
      ok: !hadError,
      entries: allRows.map((row: any) => ({ ...mapRawRow(row), id: row.id })).filter(Boolean)
    };
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('Exceção ao buscar corte de fita do Supabase:', err);
    return { ok: false, entries: [] };
  }
}

export async function fetchAllRibbonFromSupabase(options?: {
  sinceUpdatedAt?: string | null;
}): Promise<any[]> {
  const res = await fetchAllRibbonWithStatusFromSupabase(options);
  return res.entries;
}

// =========================================================================
// COMPRESSÃO AUTOMÁTICA DE IMAGENS BASE64 ANTES DE GRAVAR NO SUPABASE
// Impede que imagens grandes (MBs) inflam o banco e o consumo de saída (Egress)
// =========================================================================
export async function compressBase64ImageForStorage(
  base64Str: string,
  maxWidth = 800,
  maxHeight = 600,
  quality = 0.58
): Promise<string> {
  if (!base64Str || typeof base64Str !== 'string' || !base64Str.startsWith('data:image/')) {
    return base64Str;
  }
  // Já está bem enxuta (< ~65 KB em Base64)
  if (base64Str.length < 85000) {
    return base64Str;
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return base64Str;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let w = img.width || maxWidth;
        let h = img.height || maxHeight;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        if (h > maxHeight) {
          w = Math.round((w * maxHeight) / h);
          h = maxHeight;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(base64Str);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < base64Str.length ? compressed : base64Str);
      } catch {
        resolve(base64Str);
      }
    };
    img.onerror = () => resolve(base64Str);
    img.src = base64Str;
  });
}

// =========================================================================
// CACHE INTELIGENTE EM LOCALSTORAGE COM VALIDAÇÃO DE METADADOS (~50 BYTES)
// Evita re-downloads completos de tabelas e configurações a cada F5/login/TV
// =========================================================================
const SB_TABLE_CACHE_PREFIX = 'sb_tbl_cache_v1_';
const SB_SETTINGS_CACHE_PREFIX = 'sb_set_cache_v1_';
const SB_REASONS_CACHE_PREFIX = 'sb_reasons_cache_v1_';
const reasonsMemoryCache = new Map<string, { ts: number; items: Array<{ id: string; reason: string; category: string }> }>();
// Cache em memória (RAM) para dispositivos com localStorage pequeno (ex.: Smart TV LG webOS)
// Impede que QuotaExceededError force downloads completos repetidos do banco
const memoryTableCache = new Map<string, CachedTableEnvelope>();
const memorySettingsCache = new Map<string, { updatedAt: string | null; data: any }>();
const inFlightTableFetches = new Map<string, Promise<any[]>>();
const inFlightSettingsFetches = new Map<string, Promise<any>>();

interface CachedTableEnvelope {
  cachedAt: number;
  count: number;
  maxUpdatedAt: string | null;
  rows: any[];
}

function readTableCache(table: string): CachedTableEnvelope | null {
  const mem = memoryTableCache.get(table);
  if (mem && Array.isArray(mem.rows)) {
    return mem;
  }
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = localStorage.getItem(`${SB_TABLE_CACHE_PREFIX}${table}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.rows)) {
      memoryTableCache.set(table, parsed as CachedTableEnvelope);
      return parsed as CachedTableEnvelope;
    }
  } catch {}
  return null;
}

function writeTableCache(table: string, envelope: CachedTableEnvelope): void {
  memoryTableCache.set(table, envelope);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(`${SB_TABLE_CACHE_PREFIX}${table}`, JSON.stringify(envelope));
  } catch {
    // Mesmo que o localStorage da Smart TV estoure, o cache em RAM permanece intacto!
    try {
      localStorage.removeItem(`${SB_TABLE_CACHE_PREFIX}${table}`);
    } catch {}
  }
}

export function invalidateSupabaseTableCache(table: string): void {
  memoryTableCache.delete(table);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.removeItem(`${SB_TABLE_CACHE_PREFIX}${table}`);
  } catch {}
}

export function updateSupabaseTableCacheRow(table: string, row: any): void {
  if (!row || !row.id) return;
  const cached = readTableCache(table);
  if (!cached) return;
  const exists = cached.rows.some((r) => r && r.id === row.id);
  const nextRows = exists
    ? cached.rows.map((r) => (r && r.id === row.id ? row : r))
    : [row, ...cached.rows];
  const rowUpd = typeof row.updated_at === 'string' ? row.updated_at : null;
  const maxUpdatedAt =
    rowUpd && (!cached.maxUpdatedAt || rowUpd > cached.maxUpdatedAt) ? rowUpd : cached.maxUpdatedAt;
  writeTableCache(table, {
    cachedAt: Date.now(),
    count: nextRows.length,
    maxUpdatedAt,
    rows: nextRows,
  });
}

export function removeSupabaseTableCacheRow(table: string, id: string): void {
  if (!id) return;
  const cached = readTableCache(table);
  if (!cached) return;
  const nextRows = cached.rows.filter((r) => r && r.id !== id);
  writeTableCache(table, {
    cachedAt: Date.now(),
    count: nextRows.length,
    maxUpdatedAt: cached.maxUpdatedAt,
    rows: nextRows,
  });
}

export function readSupabaseTableCacheRows(table: string): any[] {
  return readTableCache(table)?.rows || [];
}

export async function fetchTableSmartCachedFromSupabase(
  table: string,
  options?: {
    orderBy?: string;
    ascending?: boolean;
    selectColumns?: string;
    hasUpdatedAt?: boolean;
    ttlMs?: number;
    forceRefresh?: boolean;
  }
): Promise<any[]> {
  const client = getSupabaseClient();
  const orderBy = options?.orderBy || 'id';
  const ascending = options?.ascending ?? true;
  const hasUpdatedAt = options?.hasUpdatedAt ?? true;
  const selectColumns = options?.selectColumns || (hasUpdatedAt ? 'id, updated_at, raw_data' : 'id, raw_data');
  const ttlMs = options?.ttlMs ?? 300000; // 5 min padrão para tabelas sem updated_at
  const cached = readTableCache(table);

  // Proteção offline: se há gravações pendentes na fila local para esta tabela e temos cache, preserva o cache local
  if (cached && cached.rows.length > 0 && !options?.forceRefresh && hasPendingOutboxForTable(table)) {
    return cached.rows;
  }

  // Proteção contra rate limit: durante janela de backoff, serve imediatamente o cache (ou vazio) sem disparar rede
  if (isSupabaseOfflineActive()) {
    return cached?.rows || [];
  }

  if (!client) {
    return cached?.rows || [];
  }

  const dedupKey = `${table}|${orderBy}|${ascending ? '1' : '0'}|${selectColumns}|${options?.forceRefresh ? 'F' : 'C'}`;
  const existingInFlight = inFlightTableFetches.get(dedupKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const fetchPromise = (async (): Promise<any[]> => {
    try {
      if (cached && cached.rows.length > 0 && !options?.forceRefresh) {
        if (hasUpdatedAt) {
          // Consulta ultraleve (~60 bytes): verifica apenas quantidade de registros e último updated_at
          const { data: metaRows, count: remoteCount, error: metaErr } = await client
            .from(table)
            .select('updated_at', { count: 'exact' })
            .order('updated_at', { ascending: false })
            .limit(1);

          if (metaErr) {
            if (isSupabaseBlockedError(metaErr)) markSupabaseUnavailable(metaErr.message);
            return cached.rows;
          }

          if (typeof remoteCount === 'number') {
            markSupabaseAvailable();
            const remoteMaxUpd = metaRows && metaRows[0]?.updated_at ? String(metaRows[0].updated_at) : null;

            // 100% inalterado -> 0 bytes de linhas baixadas!
            if (remoteCount === cached.count && remoteMaxUpd === cached.maxUpdatedAt) {
              return cached.rows;
            }

            // Apenas inserções/atualizações (sem exclusões) -> baixa SOMENTE o delta alterado!
            if (cached.maxUpdatedAt && remoteCount >= cached.count && remoteMaxUpd && remoteMaxUpd >= cached.maxUpdatedAt) {
              const { data: deltaRows, error: deltaErr } = await client
                .from(table)
                .select(selectColumns)
                .gte('updated_at', cached.maxUpdatedAt);

              if (!deltaErr && Array.isArray(deltaRows)) {
                const map = new Map<string, any>();
                cached.rows.forEach((r) => {
                  if (r && r.id) map.set(r.id, r);
                });
                deltaRows.forEach((r: any) => {
                  if (r && r.id) map.set(r.id, r);
                });
                const merged = Array.from(map.values());
                if (merged.length === remoteCount) {
                  writeTableCache(table, {
                    cachedAt: Date.now(),
                    count: remoteCount,
                    maxUpdatedAt: remoteMaxUpd,
                    rows: merged,
                  });
                  return merged;
                }
              }
            }
          }
        } else {
          // Tabelas sem coluna updated_at: verifica contagem (head-only ~40 bytes) + TTL
          const ageMs = Date.now() - cached.cachedAt;
          if (ageMs < ttlMs) {
            const { count: remoteCount, error: countErr } = await client
              .from(table)
              .select('id', { count: 'exact', head: true });
            if (countErr) {
              if (isSupabaseBlockedError(countErr)) markSupabaseUnavailable(countErr.message);
              return cached.rows;
            }
            if (typeof remoteCount === 'number' && remoteCount === cached.count) {
              markSupabaseAvailable();
              return cached.rows;
            }
          }
        }
      }

      // Download enxuto com detecção explícita de erro (nunca apaga cache quando Supabase falha!)
      const { rows, failed } = await fetchAllFromSupabaseInternal(table, orderBy, ascending, selectColumns);
      if (failed) {
        return cached?.rows || [];
      }

      let maxUpdatedAt: string | null = null;
      if (hasUpdatedAt) {
        for (const r of rows) {
          if (r?.updated_at && (!maxUpdatedAt || String(r.updated_at) > maxUpdatedAt)) {
            maxUpdatedAt = String(r.updated_at);
          }
        }
      }
      writeTableCache(table, {
        cachedAt: Date.now(),
        count: rows.length,
        maxUpdatedAt,
        rows,
      });
      return rows;
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
      console.warn(`[Supabase] Usando cache local em ${table}:`, err?.message);
      return cached?.rows || [];
    } finally {
      inFlightTableFetches.delete(dedupKey);
    }
  })();

  inFlightTableFetches.set(dedupKey, fetchPromise);
  return fetchPromise;
}

export async function checkSupabaseConnection(): Promise<{ connected: boolean; count: number; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { connected: false, count: 0, error: 'Cliente não configurado' };

  try {
    const { count, error } = await client
      .from('production_entries')
      .select('*', { count: 'exact', head: true });

    if (error) {
      return { connected: false, count: 0, error: error.message };
    }
    return { connected: true, count: count || 0 };
  } catch (err: any) {
    return { connected: false, count: 0, error: err?.message || 'Erro desconhecido' };
  }
}

// =========================================================================
// OPERAÇÕES GLOBAIS GENÉRICAS E KEY-VALUE NO SUPABASE (100% SEM FIREBASE)
// =========================================================================

// Cache de tabelas auxiliares armazenadas via JSONB na tabela `settings`
const KV_ONLY_COLLECTIONS = new Set([
  'bonus_incidents',
  'machine_goal_configs',
  'active_sessions',
  'user_activity_logs',
  'access_logs',
  'weekly_meetings',
  'deletedProductionEntries'
]);

const missingOptionalTables = new Set<string>();

function isTableNotFoundError(err: any): boolean {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return code === 'PGRST205' || code === '42P01' || msg.includes('Could not find the table') || msg.includes('does not exist');
}

export function generateSupabaseId(prefix = 'doc'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
}

export async function upsertToSupabase(table: string, row: any): Promise<boolean> {
  if (!row) return false;
  // Sempre atualiza cache local imediatamente para sobreviver a recarregamentos durante períodos offline
  if (table !== 'settings' && row.id) {
    updateSupabaseTableCacheRow(table, row);
  } else if (table === 'settings' && row.id && row.data !== undefined) {
    updateSettingsLocalCache(String(row.id), row.data, row.updated_at);
  }

  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    enqueueOfflineOutboxOp({ table, action: 'upsert', row });
    return false;
  }
  try {
    const { error } = await client.from(table).upsert(row, { onConflict: 'id' });
    if (error) {
      if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
      console.warn(`[Supabase] Erro ao gravar em ${table} (salvo na fila offline):`, error.message);
      enqueueOfflineOutboxOp({ table, action: 'upsert', row });
      return false;
    }
    markSupabaseAvailable();
    if (row.id) removeOfflineOutboxOp(table, String(row.id));
    return true;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn(`[Supabase] Exceção ao gravar em ${table} (salvo na fila offline):`, err?.message);
    enqueueOfflineOutboxOp({ table, action: 'upsert', row });
    return false;
  }
}

export async function deleteFromSupabase(table: string, id: string): Promise<boolean> {
  if (!id) return false;
  if (table !== 'settings') {
    removeSupabaseTableCacheRow(table, id);
  }

  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    enqueueOfflineOutboxOp({ table, action: 'delete', id: String(id) });
    return false;
  }
  try {
    const { error } = await client.from(table).delete().eq('id', id);
    if (error) {
      if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
      console.warn(`[Supabase] Erro ao excluir de ${table} (salvo na fila offline):`, error.message);
      enqueueOfflineOutboxOp({ table, action: 'delete', id: String(id) });
      return false;
    }
    markSupabaseAvailable();
    removeOfflineOutboxOp(table, String(id));
    return true;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn(`[Supabase] Exceção ao excluir de ${table} (salvo na fila offline):`, err?.message);
    enqueueOfflineOutboxOp({ table, action: 'delete', id: String(id) });
    return false;
  }
}

async function fetchAllFromSupabaseInternal(
  table: string,
  orderBy: string = 'id',
  ascending: boolean = true,
  selectColumns: string = '*'
): Promise<{ rows: any[]; failed: boolean }> {
  if (isSupabaseOfflineActive()) {
    return { rows: [], failed: true };
  }
  const client = getSupabaseClient();
  if (!client) {
    return { rows: [], failed: true };
  }
  try {
    const pageSize = 1000;
    let from = 0;
    let allRows: any[] = [];
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await client
        .from(table)
        .select(selectColumns)
        .order(orderBy, { ascending })
        .range(from, from + pageSize - 1);

      if (error) {
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        console.warn(`[Supabase] Erro ao buscar de ${table}:`, error.message);
        return { rows: allRows, failed: true };
      }

      if (data && data.length > 0) {
        allRows = allRows.concat(data);
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          from += pageSize;
        }
      } else {
        hasMore = false;
      }
    }

    markSupabaseAvailable();
    return { rows: allRows, failed: false };
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn(`[Supabase] Exceção ao buscar de ${table}:`, err?.message);
    return { rows: [], failed: true };
  }
}

export async function fetchAllFromSupabase(
  table: string,
  orderBy: string = 'id',
  ascending: boolean = true,
  selectColumns: string = '*'
): Promise<any[]> {
  const { rows } = await fetchAllFromSupabaseInternal(table, orderBy, ascending, selectColumns);
  return rows;
}

// =========================================================================
// SETTINGS KEY-VALUE STORE (TABELA `settings` DO SUPABASE)
// =========================================================================

export async function fetchSettingsKeyFromSupabase<T = any>(key: string): Promise<T | null> {
  if (isSupabaseOfflineActive()) {
    return null;
  }
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  try {
    const { data, error } = await client
      .from('settings')
      .select('data, updated_at')
      .eq('id', key)
      .maybeSingle();

    if (error) {
      if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
      console.warn(`[Supabase] Erro ao ler settings/${key}:`, error.message);
      return null;
    }
    markSupabaseAvailable();
    if (data?.data !== undefined) {
      memorySettingsCache.set(key, { updatedAt: data.updated_at || null, data: data.data });
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          localStorage.setItem(
            `${SB_SETTINGS_CACHE_PREFIX}${key}`,
            JSON.stringify({ updatedAt: data.updated_at || null, data: data.data })
          );
        } catch {}
      }
      return data.data as T;
    }
    return null;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn(`[Supabase] Exceção ao ler settings/${key}:`, err?.message);
    return null;
  }
}

export async function fetchSettingsKeyCachedFromSupabase<T = any>(key: string, forceRefresh = false): Promise<T | null> {
  let cached: { updatedAt: string | null; data: T } | null =
    (memorySettingsCache.get(key) as { updatedAt: string | null; data: T } | undefined) || null;
  if (!cached && typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(`${SB_SETTINGS_CACHE_PREFIX}${key}`);
      if (raw) {
        cached = JSON.parse(raw);
        if (cached) memorySettingsCache.set(key, cached);
      }
    } catch {}
  }

  // Se há alteração offline pendente nesta chave de settings, mantém versão local até o envio à nuvem
  if (cached && hasPendingOutboxForTable('settings', key)) {
    return cached.data;
  }

  // Proteção contra rate limit: serve imediatamente o cache (ou null) durante backoff sem bater no servidor
  if (isSupabaseOfflineActive()) {
    return cached?.data ?? null;
  }

  const client = getSupabaseClient();
  if (!client) {
    return cached?.data ?? null;
  }

  const dedupKey = `${key}|${forceRefresh ? 'F' : 'C'}`;
  const existing = inFlightSettingsFetches.get(dedupKey);
  if (existing) {
    return existing as Promise<T | null>;
  }

  const fetchPromise = (async (): Promise<T | null> => {
    try {
      if (!forceRefresh && cached && cached.updatedAt) {
        // Consulta de ~40 bytes: só baixa o JSON (com logos/capa/metas) se updated_at mudou!
        const { data: meta, error: metaErr } = await client
          .from('settings')
          .select('updated_at')
          .eq('id', key)
          .maybeSingle();

        if (metaErr) {
          if (isSupabaseBlockedError(metaErr)) markSupabaseUnavailable(metaErr.message);
          return cached.data;
        }

        if (meta && meta.updated_at === cached.updatedAt) {
          markSupabaseAvailable();
          return cached.data;
        }
      }

      const fresh = await fetchSettingsKeyFromSupabase<T>(key);
      return fresh ?? cached?.data ?? null;
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
      return cached?.data ?? null;
    } finally {
      inFlightSettingsFetches.delete(dedupKey);
    }
  })();

  inFlightSettingsFetches.set(dedupKey, fetchPromise);
  return fetchPromise;
}

export function updateSettingsLocalCache(key: string, data: any, updatedAt?: string): void {
  const entry = { updatedAt: updatedAt || new Date().toISOString(), data };
  memorySettingsCache.set(key, entry);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    localStorage.setItem(
      `${SB_SETTINGS_CACHE_PREFIX}${key}`,
      JSON.stringify(entry)
    );
  } catch {}
}

export async function saveSettingsToSupabase(key: string, data: any): Promise<boolean> {
  let sanitizedData = data;
  // Proteção contra imagens Base64 gigantes salvas em settings (global / training_template)
  if (sanitizedData && typeof sanitizedData === 'object') {
    sanitizedData = { ...sanitizedData };
    if (typeof sanitizedData.systemLogo === 'string' && sanitizedData.systemLogo.startsWith('data:image/')) {
      sanitizedData.systemLogo = await compressBase64ImageForStorage(sanitizedData.systemLogo, 360, 360, 0.65);
    }
    if (typeof sanitizedData.systemCoverImage === 'string' && sanitizedData.systemCoverImage.startsWith('data:image/')) {
      sanitizedData.systemCoverImage = await compressBase64ImageForStorage(sanitizedData.systemCoverImage, 720, 480, 0.55);
    }
    if (typeof sanitizedData.chartPdfLogo === 'string' && sanitizedData.chartPdfLogo.startsWith('data:image/')) {
      sanitizedData.chartPdfLogo = await compressBase64ImageForStorage(sanitizedData.chartPdfLogo, 420, 180, 0.65);
    }
    if (typeof sanitizedData.logoBase64 === 'string' && sanitizedData.logoBase64.startsWith('data:image/')) {
      sanitizedData.logoBase64 = await compressBase64ImageForStorage(sanitizedData.logoBase64, 400, 200, 0.65);
    }
  }
  const nowIso = new Date().toISOString();
  const ok = await upsertToSupabase('settings', {
    id: key,
    key,
    data: sanitizedData,
    updated_at: nowIso
  });
  if (ok) {
    updateSettingsLocalCache(key, sanitizedData, nowIso);
  }
  return ok;
}

export async function mergeSettingsInSupabase(key: string, partialData: Record<string, any>): Promise<boolean> {
  const existing = (await fetchSettingsKeyCachedFromSupabase<Record<string, any>>(key)) || {};
  const merged = { ...existing, ...partialData };
  return saveSettingsToSupabase(key, merged);
}

// KV-collection helpers stored inside settings (`kv_<collectionName>`)
export async function fetchKvCollectionFromSupabase<T = any>(collectionName: string): Promise<T[]> {
  const kvKey = `kv_${collectionName}`;
  const docData = await fetchSettingsKeyCachedFromSupabase<{ items?: T[] }>(kvKey);
  if (docData && Array.isArray(docData.items)) {
    return docData.items;
  }
  return [];
}

export async function saveKvCollectionToSupabase<T = any>(collectionName: string, items: T[]): Promise<boolean> {
  const kvKey = `kv_${collectionName}`;
  return saveSettingsToSupabase(kvKey, {
    items,
    updatedAt: new Date().toISOString()
  });
}

export async function fetchDeletedProductionIdsFromSupabase(): Promise<string[]> {
  const items = await fetchKvCollectionFromSupabase<any>('deletedProductionEntries');
  return items
    .map((item) => (typeof item === 'string' ? item : item?.id))
    .filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
}

export async function recordDeletedProductionIdsInSupabase(ids: string[], deletedBy = 'Sistema'): Promise<boolean> {
  if (!ids || ids.length === 0) return true;
  const current = await fetchKvCollectionFromSupabase<any>('deletedProductionEntries');
  const map = new Map<string, any>();
  current.forEach((item) => {
    const id = typeof item === 'string' ? item : item?.id;
    if (id) map.set(id, typeof item === 'string' ? { id } : item);
  });
  const now = new Date().toISOString();
  ids.forEach((id) => {
    if (id) {
      map.set(id, { id, deletedAt: now, deletedBy });
    }
  });
  return saveKvCollectionToSupabase('deletedProductionEntries', Array.from(map.values()));
}

export async function removeDeletedProductionIdFromSupabase(id: string): Promise<boolean> {
  if (!id) return true;
  const current = await fetchKvCollectionFromSupabase<any>('deletedProductionEntries');
  const next = current.filter((item) => {
    const itemId = typeof item === 'string' ? item : item?.id;
    return itemId !== id;
  });
  if (next.length === current.length) return true;
  return saveKvCollectionToSupabase('deletedProductionEntries', next);
}

// =========================================================================
// MAPEADORES ESPECÍFICOS DE CADA ENTIDADE DO SISTEMA
// =========================================================================

export function mapRawRow<T = any>(row: any): T {
  if (!row) return row;
  if (row.raw_data && typeof row.raw_data === 'object' && Object.keys(row.raw_data).length > 0) {
    return { ...row.raw_data, id: row.id } as T;
  }
  return row as T;
}

// Collaborators
export async function saveCollaboratorToSupabase(c: any): Promise<boolean> {
  return upsertToSupabase('collaborators', {
    id: String(c.id),
    name: String(c.name || ''),
    registration: String(c.registration || ''),
    role: String(c.role || 'Auxiliar de Produção'),
    sector: String(c.sector || 'Extrusão'),
    shift: String(c.shift || ''),
    machine: String(c.machine || ''),
    status: String(c.status || 'Ativo'),
    is_silenced: !!c.isSilenced,
    silence_reason: String(c.silenceReason || ''),
    raw_data: c,
    updated_at: c.updatedAt || new Date().toISOString()
  });
}

export async function deleteCollaboratorFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('collaborators', id);
}

export async function updateCollaboratorInSupabase(id: string, partial: Record<string, any>): Promise<boolean> {
  if (!id) return false;
  const cachedRow = readTableCache('collaborators')?.rows.find((r) => String(r?.id) === String(id));
  let existingRaw: Record<string, any> = cachedRow ? mapRawRow<Record<string, any>>(cachedRow) : { id };

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client.from('collaborators').select('id, raw_data').eq('id', id).maybeSingle();
      if (!error && data) {
        existingRaw = mapRawRow<Record<string, any>>(data) || existingRaw;
      } else if (error && isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    }
  }
  return saveCollaboratorToSupabase({ ...existingRaw, ...partial, id, updatedAt: new Date().toISOString() });
}

export async function deleteCollaboratorsBatchFromSupabase(ids: string[]): Promise<boolean> {
  if (!ids || ids.length === 0) return false;
  ids.forEach((id) => removeSupabaseTableCacheRow('collaborators', String(id)));
  const client = getSupabaseClient();
  if (!client) {
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'collaborators', action: 'delete', id: String(id) }));
    return false;
  }
  let allOk = true;
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { error } = await client.from('collaborators').delete().in('id', chunk);
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        chunk.forEach((id) => enqueueOfflineOutboxOp({ table: 'collaborators', action: 'delete', id: String(id) }));
      } else {
        chunk.forEach((id) => removeOfflineOutboxOp('collaborators', String(id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro ao excluir colaboradores em lote:', err?.message);
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'collaborators', action: 'delete', id: String(id) }));
    return false;
  }
}

// Employees
export async function saveEmployeeToSupabase(emp: any): Promise<boolean> {
  return upsertToSupabase('employees', {
    id: String(emp.id),
    name: String(emp.name || ''),
    role: String(emp.role || ''),
    sector: String(emp.sector || 'Extrusão'),
    machine: String(emp.machine || ''),
    shift: String(emp.shift || ''),
    status: String(emp.status || 'Ativo'),
    collaborator_id: String(emp.collaboratorId || ''),
    raw_data: emp,
    updated_at: emp.updatedAt || new Date().toISOString()
  });
}

export async function updateEmployeeInSupabase(id: string, partial: Record<string, any>): Promise<boolean> {
  if (!id) return false;
  const cachedRow = readTableCache('employees')?.rows.find((r) => String(r?.id) === String(id));
  let existingRaw: Record<string, any> = cachedRow ? mapRawRow<Record<string, any>>(cachedRow) : { id };

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client.from('employees').select('id, raw_data').eq('id', id).maybeSingle();
      if (!error && data) {
        existingRaw = mapRawRow<Record<string, any>>(data) || existingRaw;
      } else if (error && isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    }
  }
  return saveEmployeeToSupabase({ ...existingRaw, ...partial, id, updatedAt: new Date().toISOString() });
}

export async function deleteEmployeeFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('employees', id);
}

// Shifts
export async function saveShiftToSupabase(s: any): Promise<boolean> {
  return upsertToSupabase('shifts', {
    id: String(s.id),
    date: String(s.date || s.name || ''),
    shift: String(s.shift || s.name || ''),
    sector: String(s.sector || 'Extrusão'),
    operator: String(s.operator || ''),
    machine: String(s.machine || ''),
    net_weight: Number(s.netWeight) || 0,
    scrap: Number(s.scrap) || 0,
    raw_data: s,
    updated_at: s.updatedAt || new Date().toISOString()
  });
}

// Vacations
export async function saveVacationToSupabase(vac: any): Promise<boolean> {
  return upsertToSupabase('vacations', {
    id: String(vac.id),
    employee_id: String(vac.employeeId || vac.registration || ''),
    employee_name: String(vac.employeeName || vac.name || ''),
    start_date: String(vac.startDate || ''),
    end_date: String(vac.endDate || ''),
    status: String(vac.status || 'Programado'),
    raw_data: vac,
    updated_at: vac.updatedAt || new Date().toISOString()
  });
}

export async function updateVacationInSupabase(id: string, partial: Record<string, any>): Promise<boolean> {
  if (!id) return false;
  const cachedRow = readTableCache('vacations')?.rows.find((r) => String(r?.id) === String(id));
  let existingRaw: Record<string, any> = cachedRow ? mapRawRow<Record<string, any>>(cachedRow) : { id };

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client.from('vacations').select('id, raw_data').eq('id', id).maybeSingle();
      if (!error && data) {
        existingRaw = mapRawRow<Record<string, any>>(data) || existingRaw;
      } else if (error && isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    }
  }
  return saveVacationToSupabase({ ...existingRaw, ...partial, id, updatedAt: new Date().toISOString() });
}

export async function deleteVacationFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('vacations', id);
}

export async function deleteVacationsBatchFromSupabase(ids: string[]): Promise<boolean> {
  if (!ids || ids.length === 0) return true;
  ids.forEach((id) => removeSupabaseTableCacheRow('vacations', String(id)));
  const client = getSupabaseClient();
  if (!client) {
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'delete', id: String(id) }));
    return false;
  }
  let allOk = true;
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { error } = await client.from('vacations').delete().in('id', chunk);
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        chunk.forEach((id) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'delete', id: String(id) }));
      } else {
        chunk.forEach((id) => removeOfflineOutboxOp('vacations', String(id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro ao excluir férias em lote:', err?.message);
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'delete', id: String(id) }));
    return false;
  }
}

export async function saveVacationsBatchToSupabase(vacs: any[]): Promise<boolean> {
  if (!vacs || vacs.length === 0) return true;
  const rows = vacs.map((vac) => ({
    id: String(vac.id),
    employee_id: String(vac.employeeId || vac.registration || ''),
    employee_name: String(vac.employeeName || vac.name || ''),
    start_date: String(vac.startDate || ''),
    end_date: String(vac.endDate || ''),
    status: String(vac.status || 'Programado'),
    raw_data: vac,
    updated_at: vac.updatedAt || new Date().toISOString()
  }));
  rows.forEach((row) => updateSupabaseTableCacheRow('vacations', row));
  const client = getSupabaseClient();
  if (!client) {
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'upsert', row }));
    return false;
  }
  let allOk = true;
  try {
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error } = await client.from('vacations').upsert(chunk, { onConflict: 'id' });
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        chunk.forEach((row) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'upsert', row }));
      } else {
        chunk.forEach((row) => removeOfflineOutboxOp('vacations', String(row.id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro ao salvar férias em lote:', err?.message);
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'vacations', action: 'upsert', row }));
    return false;
  }
}

// Personnel Logs
export async function savePersonnelLogToSupabase(log: any): Promise<boolean> {
  return upsertToSupabase('personnel_logs', {
    id: String(log.id),
    date: String(log.date || new Date().toISOString()),
    shift: String(log.shift || ''),
    sector: String(log.sector || ''),
    notes: String(log.details || log.notes || ''),
    entries: Array.isArray(log.entries) ? log.entries : [],
    raw_data: log,
    updated_at: String(log.date || new Date().toISOString())
  });
}

// Ribbon Cutting Entries
export async function saveRibbonEntryToSupabase(r: any): Promise<boolean> {
  return upsertToSupabase('ribbon_cutting_entries', {
    id: String(r.id),
    date: String(r.date || ''),
    shift: String(r.shift || ''),
    machine: String(r.machine || ''),
    operator: String(r.operator || ''),
    net_weight: Number(r.netWeight) || 0,
    scrap: Number(r.scrap) || 0,
    stops: Array.isArray(r.stops) ? r.stops : [],
    raw_data: r,
    updated_at: r.updatedAt || new Date().toISOString()
  });
}

export async function saveRibbonEntriesBatchToSupabase(entries: any[]): Promise<boolean> {
  if (!entries || entries.length === 0) return true;
  const rows = entries.map((r) => ({
    id: String(r.id),
    date: String(r.date || ''),
    shift: String(r.shift || ''),
    machine: String(r.machine || ''),
    operator: String(r.operator || ''),
    net_weight: Number(r.netWeight) || 0,
    scrap: Number(r.scrap) || 0,
    stops: Array.isArray(r.stops) ? r.stops : [],
    raw_data: r,
    updated_at: r.updatedAt || new Date().toISOString()
  }));
  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'upsert', row }));
    return false;
  }
  let allOk = true;
  try {
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { error } = await client.from('ribbon_cutting_entries').upsert(chunk, { onConflict: 'id' });
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        chunk.forEach((row) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'upsert', row }));
      } else {
        chunk.forEach((row) => removeOfflineOutboxOp('ribbon_cutting_entries', String(row.id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro ao salvar corte de fita em lote:', err?.message);
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'upsert', row }));
    return false;
  }
}

export async function deleteRibbonEntryFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('ribbon_cutting_entries', id);
}

export async function deleteRibbonEntriesBatchFromSupabase(ids: string[]): Promise<boolean> {
  if (!ids || ids.length === 0) return true;
  const client = getSupabaseClient();
  if (!client || isSupabaseOfflineActive()) {
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'delete', id: String(id) }));
    return false;
  }
  let allOk = true;
  try {
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { error } = await client.from('ribbon_cutting_entries').delete().in('id', chunk);
      if (error) {
        allOk = false;
        if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
        chunk.forEach((id) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'delete', id: String(id) }));
      } else {
        chunk.forEach((id) => removeOfflineOutboxOp('ribbon_cutting_entries', String(id)));
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro ao excluir corte de fita em lote:', err?.message);
    ids.forEach((id) => enqueueOfflineOutboxOp({ table: 'ribbon_cutting_entries', action: 'delete', id: String(id) }));
    return false;
  }
}

// System Users (stored cleanly in `system_users` table packing metadata inside `permissions.__userMeta`)
export function mapSupabaseRowToSystemUser(row: any): any {
  if (!row) return null;
  const rawPerms = row.permissions && typeof row.permissions === 'object' ? { ...row.permissions } : {};
  const meta = rawPerms.__userMeta && typeof rawPerms.__userMeta === 'object' ? rawPerms.__userMeta : {};
  delete rawPerms.__userMeta;

  const rawSessionVersion =
    typeof meta.sessionVersion === 'number'
      ? meta.sessionVersion
      : typeof row.sessionVersion === 'number'
        ? row.sessionVersion
        : 0;

  const isFirstAccess = meta.isFirstAccess !== undefined ? !!meta.isFirstAccess : !!row.isFirstAccess;
  const metaPass = meta.password !== undefined && meta.password !== null ? String(meta.password) : '';
  const rowPass = row.password !== undefined && row.password !== null ? String(row.password) : '';
  const password = isFirstAccess ? '' : metaPass.length > 0 ? metaPass : rowPass;

  return {
    id: row.id,
    name: row.name || meta.name || '',
    registration: String(
      meta.registration || row.registration || (row.email ? String(row.email).replace(/@user\.local$/, '') : '')
    ).trim(),
    role: row.role || 'Operador',
    password,
    isFirstAccess,
    biometricId: meta.biometricId ?? row.biometricId,
    passwordChangedAt: meta.passwordChangedAt ?? row.passwordChangedAt ?? undefined,
    forceLogoutAt: meta.forceLogoutAt ?? row.forceLogoutAt ?? undefined,
    sessionVersion: rawSessionVersion,
    permissions: rawPerms
  };
}

export async function fetchSystemUsersFromSupabase(forceRefresh = false): Promise<any[]> {
  const rows = await fetchTableSmartCachedFromSupabase('system_users', {
    orderBy: 'name',
    ascending: true,
    selectColumns: 'id, email, name, role, permissions, updated_at',
    hasUpdatedAt: true,
    forceRefresh,
  });
  return rows.map(mapSupabaseRowToSystemUser).filter(Boolean);
}

export async function saveSystemUserToSupabase(user: any): Promise<boolean> {
  if (!user || !user.id) return false;
  const cleanPerms = { ...(user.permissions || {}) };
  delete (cleanPerms as any).__userMeta;

  const reg = String(user.registration || '').trim();
  const safeEmail = `${reg || user.id}_${user.id}@user.local`;
  const sessionVersion = typeof user.sessionVersion === 'number' && Number.isFinite(user.sessionVersion)
    ? user.sessionVersion
    : 0;

  return upsertToSupabase('system_users', {
    id: String(user.id),
    email: safeEmail,
    name: String(user.name || ''),
    role: String(user.role || 'Operador'),
    permissions: {
      ...cleanPerms,
      __userMeta: {
        registration: reg,
        password: user.password || '',
        isFirstAccess: !!user.isFirstAccess,
        biometricId: user.biometricId || null,
        passwordChangedAt: user.passwordChangedAt || null,
        forceLogoutAt: user.forceLogoutAt || null,
        sessionVersion
      }
    },
    is_active: true,
    updated_at: new Date().toISOString()
  });
}

export async function deleteSystemUserFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('system_users', id);
}

// Maintenance Requests (`maintenance_requests` table / legacy `maintenance_issues` Firestore)
function normalizeMaintenanceTimestamp(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val?.toDate === 'function') {
    try { return val.toDate().toISOString(); } catch { return new Date().toISOString(); }
  }
  if (typeof val?.seconds === 'number') {
    try { return new Date(val.seconds * 1000).toISOString(); } catch { return new Date().toISOString(); }
  }
  if (typeof val?._seconds === 'number') {
    try { return new Date(val._seconds * 1000).toISOString(); } catch { return new Date().toISOString(); }
  }
  return String(val);
}

export async function fetchMaintenanceIssuesFromSupabase(forceRefresh = false): Promise<any[]> {
  const rows = await fetchTableSmartCachedFromSupabase('maintenance_requests', {
    orderBy: 'created_at',
    ascending: false,
    selectColumns: 'id, machine, description, priority, status, requester, created_at, updated_at, raw_data',
    hasUpdatedAt: true,
    forceRefresh,
  });
  return rows.map((row: any) => {
    const base =
      row.raw_data && typeof row.raw_data === 'object' && Object.keys(row.raw_data).length > 0
        ? { ...row.raw_data }
        : { ...row };
    const rawStatus = String(base.status || row.status || 'Pendente').trim();
    const normalizedStatus =
      rawStatus === 'Concluído' ? 'Resolvido'
      : rawStatus === 'Em Execução' ? 'Em Andamento'
      : rawStatus || 'Pendente';
    const rawPriority = String(base.priority || row.priority || 'Média').trim();
    const normalizedPriority =
      rawPriority === 'Urgente' ? 'Crítica'
      : (rawPriority || 'Média');
    return {
      ...base,
      id: String(row.id || base.id),
      title: String(base.title || ''),
      machine: String(base.machine || row.machine || 'Geral / Nenhuma'),
      cause: String(base.cause || base.description || row.description || ''),
      priority: normalizedPriority,
      status: normalizedStatus,
      reporter: String(base.reporter || base.requester || row.requester || 'Operador'),
      sector: String(base.sector || 'Geral'),
      createdAt: normalizeMaintenanceTimestamp(base.createdAt || base.created_at || row.created_at || row.updated_at),
      updatedAt: normalizeMaintenanceTimestamp(base.updatedAt || base.updated_at || row.updated_at || base.createdAt),
    };
  });
}

export async function saveMaintenanceIssueToSupabase(issue: any): Promise<boolean> {
  const id = String(issue.id || generateSupabaseId('maint'));
  const fullIssue = { ...issue, id };
  return upsertToSupabase('maintenance_requests', {
    id,
    machine: String(fullIssue.machine || ''),
    description: String(fullIssue.cause || fullIssue.description || ''),
    priority: String(fullIssue.priority || 'Média'),
    status: String(fullIssue.status || 'Pendente'),
    requester: String(fullIssue.reporter || fullIssue.requester || ''),
    raw_data: fullIssue,
    updated_at: new Date().toISOString()
  });
}

export async function updateMaintenanceIssueInSupabase(id: string, partial: Record<string, any>): Promise<boolean> {
  if (!id) return false;
  const cachedRow = readTableCache('maintenance_requests')?.rows.find((r) => String(r?.id) === String(id));
  let existingRaw: Record<string, any> = cachedRow ? mapRawRow<Record<string, any>>(cachedRow) : {};

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client.from('maintenance_requests').select('id, raw_data').eq('id', id).maybeSingle();
      if (!error && data?.raw_data && typeof data.raw_data === 'object') {
        existingRaw = data.raw_data;
      } else if (error && isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    } catch (err: any) {
      if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    }
  }
  return saveMaintenanceIssueToSupabase({ ...existingRaw, ...partial, id });
}

export async function deleteMaintenanceIssueFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('maintenance_requests', id);
}

// Company Notices (`company_notices`)
export async function saveCompanyNoticeToSupabase(notice: any): Promise<boolean> {
  const sanitizedNotice = { ...notice };
  // Comprime automaticamente qualquer foto Base64 grande antes de enviar ao banco (~98% de economia)
  if (typeof sanitizedNotice.imageUrl === 'string' && sanitizedNotice.imageUrl.startsWith('data:image/')) {
    sanitizedNotice.imageUrl = await compressBase64ImageForStorage(sanitizedNotice.imageUrl, 800, 600, 0.58);
  }
  const nowIso = new Date().toISOString();
  const row = {
    id: String(sanitizedNotice.id),
    title: String(sanitizedNotice.title || ''),
    content: String(sanitizedNotice.content || sanitizedNotice.message || ''),
    author: String(sanitizedNotice.author || ''),
    priority: String(sanitizedNotice.priority || 'normal'),
    date: String(sanitizedNotice.date || sanitizedNotice.createdAt || ''),
    is_active: sanitizedNotice.isActive !== undefined ? !!sanitizedNotice.isActive : true,
    raw_data: sanitizedNotice,
    updated_at: nowIso
  };
  const ok = await upsertToSupabase('company_notices', row);
  if (ok) {
    updateSupabaseTableCacheRow('company_notices', { id: row.id, updated_at: nowIso, raw_data: sanitizedNotice });
  }
  return ok;
}

export async function deleteCompanyNoticeFromSupabase(id: string): Promise<boolean> {
  const ok = await deleteFromSupabase('company_notices', id);
  if (ok) removeSupabaseTableCacheRow('company_notices', id);
  return ok;
}

// Operator Penalties (`operator_penalties`) - NO updated_at column in schema
export async function saveOperatorPenaltyToSupabase(pen: any): Promise<boolean> {
  return upsertToSupabase('operator_penalties', {
    id: String(pen.id),
    operator_name: String(pen.operatorName || ''),
    reason: String(pen.reason || ''),
    severity: String(pen.severity || 'Leve'),
    date: String(pen.date || ''),
    notes: String(pen.notes || ''),
    raw_data: pen
  });
}

export async function deleteOperatorPenaltyFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('operator_penalties', id);
}

// Stock Entries (`stock_entries`) - NO updated_at column in schema
export async function saveStockEntryToSupabase(entry: any): Promise<boolean> {
  return upsertToSupabase('stock_entries', {
    id: String(entry.id),
    material: String(entry.material || 'Estoque Diário'),
    quantity: Number(entry.quantity) || 0,
    unit: String(entry.unit || 'kg'),
    date: String(entry.date || entry.id || ''),
    user_id: String(entry.userId || ''),
    raw_data: entry
  });
}

export async function deleteStockEntryFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('stock_entries', id);
}

// Training Records & Operator Training Sheets
export async function saveTrainingRecordToSupabase(rec: any): Promise<boolean> {
  return upsertToSupabase('training_records', {
    id: String(rec.id),
    operator_name: String(rec.operator || ''),
    module_id: String(rec.moduleId || ''),
    status: String(rec.status || 'Pendente'),
    score: Number(rec.score) || 0,
    instructor: String(rec.instructor || ''),
    participants: Array.isArray(rec.participants) ? rec.participants : [],
    raw_data: rec,
    updated_at: rec.updatedAt || new Date().toISOString()
  });
}

export async function deleteTrainingRecordFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('training_records', id);
}

export async function saveOperatorTrainingSheetToSupabase(sheet: any): Promise<boolean> {
  return upsertToSupabase('operator_training_sheets', {
    id: String(sheet.id),
    operator_name: String(sheet.operatorName || ''),
    sector: String(sheet.sector || 'Extrusão'),
    machine: String(sheet.machine || ''),
    modules: Array.isArray(sheet.modules) ? sheet.modules : [],
    last_updated: String(sheet.lastUpdated || ''),
    raw_data: sheet,
    updated_at: sheet.updatedAt || new Date().toISOString()
  });
}

export async function deleteOperatorTrainingSheetFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('operator_training_sheets', id);
}

// Custom Sectors (`custom_sectors`) - NO updated_at column in schema
export async function saveCustomSectorToSupabase(sector: any): Promise<boolean> {
  return upsertToSupabase('custom_sectors', {
    id: String(sector.id),
    name: String(sector.name || ''),
    machines: Array.isArray(sector.machines) ? sector.machines : [],
    roles: Array.isArray(sector.roles) ? sector.roles : [],
    raw_data: sector
  });
}

export async function deleteCustomSectorFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('custom_sectors', id);
}

// Lunch Schedules (`lunch_schedules`) - NO updated_at column in schema
export async function saveLunchScheduleToSupabase(alloc: any): Promise<boolean> {
  return upsertToSupabase('lunch_schedules', {
    id: String(alloc.id),
    date: String(alloc.dayOfWeek || alloc.date || ''),
    shift: String(alloc.shift || ''),
    sector: String(alloc.sector || ''),
    schedule: Array.isArray(alloc.employeeIds) ? alloc.employeeIds : (Array.isArray(alloc.schedule) ? alloc.schedule : []),
    raw_data: alloc
  });
}

export async function saveLunchSchedulesBatchToSupabase(upserts: any[], deleteIds: string[]): Promise<boolean> {
  const rows = upserts.map(alloc => ({
    id: String(alloc.id),
    date: String(alloc.dayOfWeek || alloc.date || ''),
    shift: String(alloc.shift || ''),
    sector: String(alloc.sector || ''),
    schedule: Array.isArray(alloc.employeeIds) ? alloc.employeeIds : (Array.isArray(alloc.schedule) ? alloc.schedule : []),
    raw_data: alloc
  }));
  deleteIds.forEach((id) => removeSupabaseTableCacheRow('lunch_schedules', String(id)));
  rows.forEach((row) => updateSupabaseTableCacheRow('lunch_schedules', row));

  const client = getSupabaseClient();
  if (!client) {
    deleteIds.forEach((id) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'delete', id: String(id) }));
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'upsert', row }));
    return false;
  }
  let allOk = true;
  try {
    if (deleteIds.length > 0) {
      for (let i = 0; i < deleteIds.length; i += 100) {
        const chunk = deleteIds.slice(i, i + 100);
        const { error } = await client.from('lunch_schedules').delete().in('id', chunk);
        if (error) {
          allOk = false;
          if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
          chunk.forEach((id) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'delete', id: String(id) }));
        } else {
          chunk.forEach((id) => removeOfflineOutboxOp('lunch_schedules', String(id)));
        }
      }
    }
    if (rows.length > 0) {
      for (let i = 0; i < rows.length; i += 100) {
        const chunk = rows.slice(i, i + 100);
        const { error } = await client.from('lunch_schedules').upsert(chunk, { onConflict: 'id' });
        if (error) {
          allOk = false;
          if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
          chunk.forEach((row) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'upsert', row }));
        } else {
          chunk.forEach((row) => removeOfflineOutboxOp('lunch_schedules', String(row.id)));
        }
      }
    }
    if (allOk) markSupabaseAvailable();
    return allOk;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn('[Supabase] Erro em lote lunch_schedules:', err?.message);
    deleteIds.forEach((id) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'delete', id: String(id) }));
    rows.forEach((row) => enqueueOfflineOutboxOp({ table: 'lunch_schedules', action: 'upsert', row }));
    return false;
  }
}

export async function deleteLunchScheduleFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('lunch_schedules', id);
}

// Overtime Entries (`overtime_entries`) - NO updated_at column in schema
export async function saveOvertimeEntryToSupabase(entry: any): Promise<boolean> {
  const id = String(entry.id || generateSupabaseId('ot'));
  const full = { ...entry, id };
  return upsertToSupabase('overtime_entries', {
    id,
    date: String(full.date || ''),
    collaborator_name: String(full.employeeName || full.collaboratorName || ''),
    hours: Number(full.overtimeHours !== undefined ? full.overtimeHours : full.hours) || 0,
    reason: String(full.reason || ''),
    sector: String(full.sector || ''),
    shift: String(full.shift || ''),
    raw_data: full
  });
}

export async function deleteOvertimeEntryFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('overtime_entries', id);
}

// Overtime Requests (`overtime_requests`) - NO updated_at column in schema
export async function saveOvertimeRequestToSupabase(req: any): Promise<boolean> {
  const id = String(req.id || generateSupabaseId('otreq'));
  const full = { ...req, id };
  return upsertToSupabase('overtime_requests', {
    id,
    date: String(full.date || ''),
    requested_by: String(full.requesterName || full.requestedBy || ''),
    status: String(full.approvalStatus || full.status || 'Pendente'),
    details: full,
    raw_data: full
  });
}

export async function deleteOvertimeRequestFromSupabase(id: string): Promise<boolean> {
  return deleteFromSupabase('overtime_requests', id);
}

// Reasons Library (`reasons_library` - holds reasons_library, overtime_reasons, quick_loss_reasons, quick_downtime_reasons)
export async function fetchReasonsByCategoryFromSupabase(
  category: string,
  forceRefresh = false
): Promise<Array<{ id: string; reason: string; category: string }>> {
  if (!category) return [];
  const TTL_MS = 15 * 60 * 1000; // 15 min cache para evitar consultas repetidas ao abrir modais
  const now = Date.now();

  if (!forceRefresh) {
    const mem = reasonsMemoryCache.get(category);
    if (mem && now - mem.ts < TTL_MS) {
      return mem.items;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem(`${SB_REASONS_CACHE_PREFIX}${category}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items) && now - Number(parsed.ts || 0) < TTL_MS) {
            reasonsMemoryCache.set(category, { ts: parsed.ts, items: parsed.items });
            return parsed.items;
          }
        }
      } catch {}
    }
  }

  const readReasonsCache = (): Array<{ id: string; reason: string; category: string }> => {
    const mem = reasonsMemoryCache.get(category);
    if (mem?.items) return mem.items;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const raw = localStorage.getItem(`${SB_REASONS_CACHE_PREFIX}${category}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items)) return parsed.items;
        }
      } catch {}
    }
    return [];
  };

  if (isSupabaseOfflineActive()) {
    return readReasonsCache();
  }
  const client = getSupabaseClient();
  if (!client) {
    return readReasonsCache();
  }
  try {
    const { data, error } = await client
      .from('reasons_library')
      .select('id, reason, category')
      .eq('category', category)
      .order('created_at', { ascending: false });

    if (error) {
      if (isSupabaseBlockedError(error)) markSupabaseUnavailable(error.message);
      console.warn(`[Supabase] Erro ao buscar reasons_library (${category}):`, error.message);
      return readReasonsCache();
    }
    markSupabaseAvailable();
    const items = (data || []).map((r: any) => ({
      id: r.id,
      reason: String(r.reason || '').trim(),
      category: String(r.category || category)
    })).filter((r: any) => r.reason.length > 0);

    reasonsMemoryCache.set(category, { ts: now, items });
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        localStorage.setItem(`${SB_REASONS_CACHE_PREFIX}${category}`, JSON.stringify({ ts: now, items }));
      } catch {}
    }
    return items;
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    console.warn(`[Supabase] Exceção ao buscar reasons_library (${category}):`, err?.message);
    return readReasonsCache();
  }
}

export async function saveReasonToSupabase(category: string, reasonText: string, sector = 'Extrusão'): Promise<string | null> {
  const trimmed = reasonText.trim();
  if (!trimmed || !category) return null;
  const slug = `${category}_${trimmed}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '_').slice(0, 80);
  const ok = await upsertToSupabase('reasons_library', {
    id: slug,
    category,
    reason: trimmed,
    sector
  });
  if (ok) {
    reasonsMemoryCache.delete(category);
    if (typeof window !== 'undefined' && window.localStorage) {
      try { localStorage.removeItem(`${SB_REASONS_CACHE_PREFIX}${category}`); } catch {}
    }
  }
  return ok ? slug : null;
}

export async function deleteReasonFromSupabase(id: string): Promise<boolean> {
  const ok = await deleteFromSupabase('reasons_library', id);
  if (ok) {
    reasonsMemoryCache.clear();
  }
  return ok;
}

// Audit Trail (`audit_trail`)
export async function fetchAuditLogsFromSupabase(maxEntries = 100): Promise<any[]> {
  if (isSupabaseOfflineActive()) return [];
  const client = getSupabaseClient();
  if (!client) return [];
  try {
    const { data, error } = await client
      .from('audit_trail')
      .select('id, timestamp, action, module, target_title, target_id, user_name, user_id, user_role, new_state')
      .order('timestamp', { ascending: false })
      .limit(Math.min(maxEntries, 100));

    if (error) {
      console.warn('[Supabase] Erro ao ler audit_trail:', error.message);
      return [];
    }
    return (data || []).map((row: any) => {
      if (row.new_state && typeof row.new_state === 'object' && row.new_state.id) {
        return row.new_state;
      }
      return {
        id: row.id,
        timestamp: row.timestamp,
        userId: row.user_id || 'system',
        userName: row.user_name || 'Sistema',
        userRole: row.user_role || 'Operador',
        action: row.action,
        module: row.module,
        targetId: row.target_id,
        targetTitle: row.target_title,
        diff: [],
        reason: undefined,
        metadata: undefined
      };
    });
  } catch (err: any) {
    console.warn('[Supabase] Exceção ao ler audit_trail:', err?.message);
    return [];
  }
}

export async function saveAuditLogToSupabase(entry: any): Promise<boolean> {
  return upsertToSupabase('audit_trail', {
    id: String(entry.id),
    action: String(entry.action || 'UPDATE'),
    module: String(entry.module || ''),
    target_title: String(entry.targetTitle || ''),
    target_id: String(entry.targetId || ''),
    user_name: String(entry.userName || ''),
    user_id: String(entry.userId || 'system'),
    user_role: String(entry.userRole || 'Operador'),
    timestamp: entry.timestamp || new Date().toISOString(),
    old_state: null,
    new_state: entry
  });
}

// Generic helper for optional collections (tries dedicated table if created, falls back cleanly to `settings` KV store)
export async function fetchCollectionSmartFromSupabase<T = any>(tableName: string): Promise<T[]> {
  if (KV_ONLY_COLLECTIONS.has(tableName) || missingOptionalTables.has(tableName)) {
    return fetchKvCollectionFromSupabase<T>(tableName);
  }
  if (isSupabaseOfflineActive()) {
    return fetchKvCollectionFromSupabase<T>(tableName);
  }
  const client = getSupabaseClient();
  if (!client) {
    return fetchKvCollectionFromSupabase<T>(tableName);
  }
  try {
    const { data, error } = await client.from(tableName).select('*');
    if (error) {
      if (isTableNotFoundError(error)) {
        missingOptionalTables.add(tableName);
      } else if (isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
      return fetchKvCollectionFromSupabase<T>(tableName);
    }
    markSupabaseAvailable();
    return (data || []).map((row: any) => mapRawRow<T>(row));
  } catch (err: any) {
    if (isSupabaseBlockedError(err)) markSupabaseUnavailable(err?.message);
    return fetchKvCollectionFromSupabase<T>(tableName);
  }
}

export async function upsertCollectionItemSmartToSupabase<T extends { id: string }>(
  tableName: string,
  item: T,
  maxItems = 500
): Promise<boolean> {
  const effectiveMax = tableName === 'user_activity_logs'
    ? Math.min(maxItems, 80)
    : tableName === 'access_logs'
      ? Math.min(maxItems, 150)
      : maxItems;

  if (!KV_ONLY_COLLECTIONS.has(tableName) && !missingOptionalTables.has(tableName)) {
    const client = getSupabaseClient();
    if (client) {
      const { error } = await client.from(tableName).upsert({ id: item.id, raw_data: item }, { onConflict: 'id' });
      if (!error) return true;
      if (isTableNotFoundError(error)) {
        missingOptionalTables.add(tableName);
      } else if (isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    }
  }
  const current = await fetchKvCollectionFromSupabase<T>(tableName);
  const next = [item, ...current.filter((x) => x.id !== item.id)].slice(0, effectiveMax);
  return saveKvCollectionToSupabase(tableName, next);
}

export async function deleteCollectionItemSmartFromSupabase(tableName: string, id: string): Promise<boolean> {
  if (!KV_ONLY_COLLECTIONS.has(tableName) && !missingOptionalTables.has(tableName)) {
    const client = getSupabaseClient();
    if (client) {
      const { error } = await client.from(tableName).delete().eq('id', id);
      if (!error) return true;
      if (isTableNotFoundError(error)) {
        missingOptionalTables.add(tableName);
      } else if (isSupabaseBlockedError(error)) {
        markSupabaseUnavailable(error.message);
      }
    }
  }
  const current = await fetchKvCollectionFromSupabase<{ id: string }>(tableName);
  const next = current.filter((x) => x.id !== id);
  return saveKvCollectionToSupabase(tableName, next);
}

// Unified Realtime Channel Subscription for any set of Supabase tables (with optional row-level filters)
export function subscribeSupabaseTableChanges(
  channelName: string,
  tables: string[],
  onChange: (table: string, payload: any) => void,
  tableFilters?: Record<string, string>
): (() => void) | null {
  if (isSupabaseOfflineActive()) return null;
  const client = getSupabaseClient();
  if (!client || tables.length === 0) return null;

  try {
    let channel: RealtimeChannel = client.channel(channelName);
    tables.forEach((tbl) => {
      const cfg: any = { event: '*', schema: 'public', table: tbl };
      if (tableFilters && tableFilters[tbl]) {
        cfg.filter = tableFilters[tbl];
      }
      channel = channel.on('postgres_changes', cfg, (payload) => onChange(tbl, payload));
    });
    channel.subscribe((status, err) => {
      if (err && isSupabaseBlockedError(err)) {
        markSupabaseUnavailable(err?.message || `Realtime ${status}`);
      }
    });

    return () => {
      try {
        client.removeChannel(channel);
      } catch {}
    };
  } catch (err) {
    console.warn(`[Supabase Realtime] Erro ao assinar canal ${channelName}:`, err);
    return null;
  }
}

export async function seedInitialDataToSupabase(data: {
  productionEntries?: any[];
  ribbonEntries?: any[];
  employees?: any[];
  collaborators?: any[];
  logs?: any[];
  stockEntries?: any[];
  vacations?: any[];
  operatorPenalties?: any[];
  companyNotices?: any[];
  trainingRecords?: any[];
  operatorTrainingSheets?: any[];
  shifts?: any[];
  customSectors?: any[];
  operators?: string[];
  roles?: string[];
  goals?: Record<string, number>;
  ribbonGoals?: Record<string, number>;
  eremaGoals?: Record<string, number>;
  extrusionWasteLimits?: Record<string, number>;
  extrusionWasteLimit?: number;
}): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const upsertChunks = async (table: string, rows: any[]): Promise<boolean> => {
      for (let i = 0; i < rows.length; i += 100) {
        const { error } = await client.from(table).upsert(rows.slice(i, i + 100), { onConflict: 'id' });
        if (error) {
          console.warn(`[Supabase] Erro ao sincronizar lote em ${table}:`, error.message);
          return false;
        }
      }
      return true;
    };

    if (Array.isArray(data.productionEntries) && data.productionEntries.length > 0) {
      const ok = await upsertChunks('production_entries', data.productionEntries.map(mapProductionEntryToSupabaseRow));
      if (!ok) return false;
    }
    if (Array.isArray(data.ribbonEntries) && data.ribbonEntries.length > 0) {
      const rows = data.ribbonEntries.map((r) => ({
        id: String(r.id),
        date: String(r.date || ''),
        shift: String(r.shift || ''),
        machine: String(r.machine || ''),
        operator: String(r.operator || ''),
        net_weight: Number(r.netWeight) || 0,
        scrap: Number(r.scrap) || 0,
        stops: Array.isArray(r.stops) ? r.stops : [],
        raw_data: r,
        updated_at: r.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('ribbon_cutting_entries', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.employees) && data.employees.length > 0) {
      const rows = data.employees.map((emp) => ({
        id: String(emp.id),
        name: String(emp.name || ''),
        role: String(emp.role || ''),
        sector: String(emp.sector || 'Extrusão'),
        machine: String(emp.machine || ''),
        shift: String(emp.shift || ''),
        status: String(emp.status || 'Ativo'),
        collaborator_id: String(emp.collaboratorId || ''),
        raw_data: emp,
        updated_at: emp.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('employees', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.collaborators) && data.collaborators.length > 0) {
      const rows = data.collaborators.map((c) => ({
        id: String(c.id),
        name: String(c.name || ''),
        registration: String(c.registration || ''),
        role: String(c.role || 'Auxiliar de Produção'),
        sector: String(c.sector || 'Extrusão'),
        shift: String(c.shift || ''),
        machine: String(c.machine || ''),
        status: String(c.status || 'Ativo'),
        is_silenced: !!c.isSilenced,
        silence_reason: String(c.silenceReason || ''),
        raw_data: c,
        updated_at: c.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('collaborators', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.logs) && data.logs.length > 0) {
      const rows = data.logs.map((log) => ({
        id: String(log.id),
        date: String(log.date || new Date().toISOString()),
        shift: String(log.shift || ''),
        sector: String(log.sector || ''),
        notes: String(log.details || log.notes || ''),
        entries: Array.isArray(log.entries) ? log.entries : [],
        raw_data: log,
        updated_at: String(log.date || new Date().toISOString())
      }));
      const ok = await upsertChunks('personnel_logs', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.stockEntries) && data.stockEntries.length > 0) {
      const rows = data.stockEntries.map((entry) => ({
        id: String(entry.id),
        material: String(entry.material || 'Estoque Diário'),
        quantity: Number(entry.quantity) || 0,
        unit: String(entry.unit || 'kg'),
        date: String(entry.date || entry.id || ''),
        user_id: String(entry.userId || ''),
        raw_data: entry
      }));
      const ok = await upsertChunks('stock_entries', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.vacations) && data.vacations.length > 0) {
      const rows = data.vacations.map((vac) => ({
        id: String(vac.id),
        employee_id: String(vac.employeeId || vac.registration || ''),
        employee_name: String(vac.employeeName || vac.name || ''),
        start_date: String(vac.startDate || ''),
        end_date: String(vac.endDate || ''),
        status: String(vac.status || 'Programado'),
        raw_data: vac,
        updated_at: vac.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('vacations', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.operatorPenalties) && data.operatorPenalties.length > 0) {
      const rows = data.operatorPenalties.map((pen) => ({
        id: String(pen.id),
        operator_name: String(pen.operatorName || ''),
        reason: String(pen.reason || ''),
        severity: String(pen.severity || 'Leve'),
        date: String(pen.date || ''),
        notes: String(pen.notes || ''),
        raw_data: pen
      }));
      const ok = await upsertChunks('operator_penalties', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.trainingRecords) && data.trainingRecords.length > 0) {
      const rows = data.trainingRecords.map((rec) => ({
        id: String(rec.id),
        operator_name: String(rec.operator || ''),
        module_id: String(rec.moduleId || ''),
        status: String(rec.status || 'Pendente'),
        score: Number(rec.score) || 0,
        instructor: String(rec.instructor || ''),
        participants: Array.isArray(rec.participants) ? rec.participants : [],
        raw_data: rec,
        updated_at: rec.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('training_records', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.operatorTrainingSheets) && data.operatorTrainingSheets.length > 0) {
      const rows = data.operatorTrainingSheets.map((sheet) => ({
        id: String(sheet.id),
        operator_name: String(sheet.operatorName || ''),
        sector: String(sheet.sector || 'Extrusão'),
        machine: String(sheet.machine || ''),
        modules: Array.isArray(sheet.modules) ? sheet.modules : [],
        last_updated: String(sheet.lastUpdated || ''),
        raw_data: sheet,
        updated_at: sheet.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('operator_training_sheets', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.shifts) && data.shifts.length > 0) {
      const rows = data.shifts.map((s) => ({
        id: String(s.id),
        date: String(s.date || s.name || ''),
        shift: String(s.shift || s.name || ''),
        sector: String(s.sector || 'Extrusão'),
        operator: String(s.operator || ''),
        machine: String(s.machine || ''),
        net_weight: Number(s.netWeight) || 0,
        scrap: Number(s.scrap) || 0,
        raw_data: s,
        updated_at: s.updatedAt || new Date().toISOString()
      }));
      const ok = await upsertChunks('shifts', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.customSectors) && data.customSectors.length > 0) {
      const rows = data.customSectors.map((sector) => ({
        id: String(sector.id),
        name: String(sector.name || ''),
        machines: Array.isArray(sector.machines) ? sector.machines : [],
        roles: Array.isArray(sector.roles) ? sector.roles : [],
        raw_data: sector
      }));
      const ok = await upsertChunks('custom_sectors', rows);
      if (!ok) return false;
    }
    if (Array.isArray(data.companyNotices) && data.companyNotices.length > 0) {
      for (const notice of data.companyNotices) {
        const ok = await saveCompanyNoticeToSupabase(notice);
        if (!ok) return false;
      }
    }

    const settingsPayload: Record<string, any> = {
      operators: data.operators,
      availableRoles: data.roles,
      goals: data.goals,
      lastSynced: new Date().toISOString()
    };
    if (data.ribbonGoals) settingsPayload.ribbonGoals = data.ribbonGoals;
    if (data.eremaGoals) settingsPayload.eremaGoals = data.eremaGoals;
    if (data.extrusionWasteLimits) settingsPayload.extrusionWasteLimits = data.extrusionWasteLimits;
    if (data.extrusionWasteLimit !== undefined) settingsPayload.extrusionWasteLimit = data.extrusionWasteLimit;

    const settingsOk = await mergeSettingsInSupabase('global', settingsPayload);
    return settingsOk;
  } catch (err: any) {
    console.warn('[Supabase] Erro ao semear dados iniciais:', err?.message);
    return false;
  }
}

