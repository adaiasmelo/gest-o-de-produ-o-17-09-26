import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  FileSpreadsheet,
  KeyRound,
  Link2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  EXCEL_SYNC_TABLE_KEYS,
  EXCEL_SYNC_TABLE_METADATA,
  ExcelSyncTableKey,
} from '../utils/excelSyncDataBuilder';

interface ExcelSyncStatusResponse {
  configured: boolean;
  source: 'env' | 'managed' | 'none';
  tokenPrefix: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  readOnly: boolean;
  realTime: boolean;
}

interface ExcelSyncPanelProps {
  isAdminUser: boolean;
  currentUserRegistration?: string;
  compact?: boolean;
  onExportCompleteExcel?: () => void;
  isExportingExcel?: boolean;
}

export const ExcelSyncPanel: React.FC<ExcelSyncPanelProps> = ({
  isAdminUser,
  currentUserRegistration = '',
  compact = false,
  onExportCompleteExcel,
  isExportingExcel = false,
}) => {
  const [status, setStatus] = useState<ExcelSyncStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  // Chave mantida exclusivamente em memória do componente (nunca salva em localStorage/sessionStorage)
  const [generatedToken, setGeneratedToken] = useState<string | null>(null);
  const [testTokenInput, setTestTokenInput] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Rotação de chave (Admin)
  const [showRotateForm, setShowRotateForm] = useState(false);
  const [adminRegInput, setAdminRegInput] = useState<string>(currentUserRegistration || '');
  const [adminPassInput, setAdminPassInput] = useState<string>('');
  const [isRotating, setIsRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  // Construtor de URLs individuais
  const [selectedTable, setSelectedTable] = useState<ExcelSyncTableKey>('extrusao');
  const [selectedFormat, setSelectedFormat] = useState<'json' | 'csv'>('json');
  const [showAllBases, setShowAllBases] = useState(false);

  // Teste ao vivo
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    totalRows?: number;
    generatedAt?: string;
    counts?: Record<string, number>;
  } | null>(null);

  const origin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return '';
  }, []);

  const workbookUrl = `${origin}/api/excel-sync/workbook.xlsx`;
  const allJsonUrl = `${origin}/api/excel-sync/all`;
  const singleTableUrl = `${origin}/api/excel-sync/tables/${selectedTable}${selectedFormat === 'csv' ? '?format=csv' : ''}`;

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const resp = await fetch('/api/excel-sync/status', { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error('Não foi possível carregar o status do endpoint.');
      }
      const data = (await resp.json()) as ExcelSyncStatusResponse;
      setStatus(data);
    } catch (err: any) {
      setStatusError(err?.message || 'Erro ao consultar o status da sincronização Excel.');
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (currentUserRegistration && !adminRegInput) {
      setAdminRegInput(currentUserRegistration);
    }
  }, [currentUserRegistration, adminRegInput]);

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Fallback silencioso
    }
  };

  const handleGenerateOrRotateToken = async () => {
    setIsRotating(true);
    setRotateError(null);
    try {
      const resp = await fetch('/api/excel-sync/rotate-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminRegistration: adminRegInput.trim() || currentUserRegistration,
          adminPassword: adminPassInput,
          currentToken: generatedToken || testTokenInput.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data?.error || 'Não foi possível gerar a chave de acesso.');
      }
      setGeneratedToken(data.token);
      setTestTokenInput(data.token);
      setAdminPassInput('');
      setShowRotateForm(false);
      await fetchStatus();
    } catch (err: any) {
      setRotateError(err?.message || 'Erro ao gerar chave de acesso.');
    } finally {
      setIsRotating(false);
    }
  };

  const handleTestLiveConnection = async () => {
    const tokenToUse = (testTokenInput || generatedToken || '').trim();
    if (!tokenToUse) {
      setTestResult({
        ok: false,
        message: 'Informe ou gere uma chave de acesso acima para testar o endpoint em tempo real.',
      });
      return;
    }
    setIsTesting(true);
    setTestResult(null);
    try {
      const resp = await fetch('/api/excel-sync/all', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'X-Excel-Token': tokenToUse,
        },
      });
      const data = await resp.json();
      if (!resp.ok) {
        setTestResult({
          ok: false,
          message: data?.error || `Falha na autenticação (HTTP ${resp.status}).`,
        });
        return;
      }
      setTestResult({
        ok: true,
        message: `Conexão validada em tempo real! ${data.totalRows || 0} registros distribuídos nas 13 bases sincronizadas.`,
        totalRows: data.totalRows,
        generatedAt: data.generatedAt,
        counts: data.counts,
      });
    } catch {
      setTestResult({
        ok: false,
        message: 'Erro de rede ao testar o endpoint de sincronização.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const formatBrDateTime = (iso: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('pt-BR');
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho de Status + Botão de Exportar Excel Completo (opcional) */}
      <div className="bg-[#f7fafb] border border-[#cee0e6] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#065266] text-[#C7D86D] flex items-center justify-center shrink-0">
              <Link2 size={18} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-[#065266]">
                Sincronização Automática com Excel (Power Query)
              </h4>
              <p className="text-[11px] font-semibold text-slate-600 leading-snug mt-0.5">
                Endpoint somente leitura em tempo real. Todo lançamento salvo no sistema aparece imediatamente ao atualizar no Excel — sem baixar arquivo todo dia.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onExportCompleteExcel && (
              <button
                type="button"
                disabled={isExportingExcel}
                onClick={onExportCompleteExcel}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                {isExportingExcel ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />}
                <span>Exportar Excel Completo</span>
              </button>
            )}
            <button
              type="button"
              onClick={fetchStatus}
              disabled={loadingStatus}
              className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Atualizar status"
            >
              <RefreshCw size={14} className={loadingStatus ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {/* Status da chave */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {loadingStatus ? (
            <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
              <Loader2 size={14} className="animate-spin" />
              Verificando proteção por chave...
            </div>
          ) : statusError ? (
            <div className="flex items-center gap-2 text-xs text-rose-600 font-semibold">
              <AlertCircle size={14} />
              {statusError}
            </div>
          ) : status?.configured ? (
            <div className="flex items-start gap-2.5">
              <ShieldCheck size={16} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-700 leading-tight">
                <p className="font-black text-emerald-800 uppercase tracking-tight">
                  Proteção por Chave Ativa ({status.source === 'env' ? 'Variável de Servidor' : 'Chave Gerenciada'})
                </p>
                <p className="text-slate-500 font-semibold mt-0.5">
                  Prefixo: <code className="font-mono text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">{status.tokenPrefix}</code>
                  {status.updatedAt ? ` · Atualizada em ${formatBrDateTime(status.updatedAt)}` : ''}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5">
              <KeyRound size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="text-[11px] text-slate-700 leading-tight">
                <p className="font-black text-amber-800 uppercase tracking-tight">
                  Chave de Acesso Ainda Não Configurada
                </p>
                <p className="text-slate-500 font-semibold mt-0.5">
                  Gere uma chave somente leitura abaixo (ou configure <code className="font-mono">EXCEL_SYNC_TOKEN</code> no servidor) para liberar o Power Query.
                </p>
              </div>
            </div>
          )}

          {isAdminUser && status && status.source !== 'env' && (
            <div className="shrink-0">
              {!status.configured ? (
                <button
                  type="button"
                  disabled={isRotating}
                  onClick={handleGenerateOrRotateToken}
                  className="px-3.5 py-2 rounded-xl bg-[#065266] hover:bg-[#043b49] disabled:bg-slate-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  {isRotating ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} className="text-[#C7D86D]" />}
                  <span>Gerar Chave de Acesso</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRotateError(null);
                    setShowRotateForm((v) => !v);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound size={12} />
                  <span>{showRotateForm ? 'Fechar Renovação' : 'Renovar Chave'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Formulário de confirmação Admin para renovar chave já existente */}
        {showRotateForm && isAdminUser && status?.source !== 'env' && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-2.5">
            <p className="text-[11px] font-bold text-amber-900">
              Renovar a chave invalida imediatamente a chave anterior. Confirme sua matrícula e senha de Administrador (ou informe a chave atual no campo de teste abaixo):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={adminRegInput}
                onChange={(e) => setAdminRegInput(e.target.value)}
                placeholder="Matrícula do Administrador"
                className="px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#065266]"
              />
              <input
                type="password"
                value={adminPassInput}
                onChange={(e) => setAdminPassInput(e.target.value)}
                placeholder="Senha do Administrador"
                className="px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#065266]"
              />
            </div>
            {rotateError && (
              <p className="text-[11px] font-bold text-rose-600">{rotateError}</p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={isRotating}
                onClick={handleGenerateOrRotateToken}
                className="px-4 py-2 rounded-lg bg-[#065266] hover:bg-[#043b49] disabled:bg-slate-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                {isRotating ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                <span>Confirmar e Gerar Nova Chave</span>
              </button>
            </div>
          </div>
        )}

        {rotateError && !showRotateForm && (
          <p className="text-[11px] font-bold text-rose-600">{rotateError}</p>
        )}

        {/* Exibição única da chave recém-gerada */}
        {generatedToken && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900">
                Nova Chave Gerada — Copie e Guarde Agora (exibida apenas uma vez)
              </span>
              <button
                type="button"
                onClick={() => handleCopy('new_token', generatedToken)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black uppercase flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedId === 'new_token' ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedId === 'new_token' ? 'Copiada!' : 'Copiar Chave'}</span>
              </button>
            </div>
            <code className="block w-full break-all font-mono text-[11px] bg-white border border-emerald-200 rounded-lg px-2.5 py-2 text-emerald-950 select-all">
              {generatedToken}
            </code>
          </div>
        )}
      </div>

      {/* URLs do Endpoint (Planilha Multi-Abas .xlsx + JSON Consolidado + Tabelas Individuais) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#065266]">
              1. URL Principal para Excel Power Query (Todas as 13 Bases de Uma Vez)
            </span>
            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              Recomendado
            </span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 select-all">
              {workbookUrl}
            </code>
            <button
              type="button"
              onClick={() => handleCopy('workbook_url', workbookUrl)}
              className="px-3 py-2 rounded-xl bg-[#065266] hover:bg-[#043b49] text-white text-[10px] font-black uppercase flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedId === 'workbook_url' ? <Check size={13} /> : <Copy size={13} />}
              <span>{copiedId === 'workbook_url' ? 'Copiado' : 'Copiar URL'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">
            2. URL por Base Individual (JSON ou CSV PT-BR) ou JSON Consolidado
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              value={selectedTable}
              onChange={(e) => setSelectedTable(e.target.value as ExcelSyncTableKey)}
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#065266]"
            >
              {EXCEL_SYNC_TABLE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {EXCEL_SYNC_TABLE_METADATA[key].sheetName} — {EXCEL_SYNC_TABLE_METADATA[key].label}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedFormat('json')}
                className={`py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                  selectedFormat === 'json' ? 'bg-white text-[#065266] shadow-xs' : 'text-slate-500'
                }`}
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => setSelectedFormat('csv')}
                className={`py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer ${
                  selectedFormat === 'csv' ? 'bg-white text-[#065266] shadow-xs' : 'text-slate-500'
                }`}
              >
                CSV
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 truncate font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 select-all">
              {singleTableUrl}
            </code>
            <button
              type="button"
              onClick={() => handleCopy('table_url', singleTableUrl)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-black uppercase flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedId === 'table_url' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              <span>{copiedId === 'table_url' ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[10px] font-semibold text-slate-500 truncate">
              JSON Consolidado: <code className="font-mono text-slate-700">{allJsonUrl}</code>
            </span>
            <button
              type="button"
              onClick={() => handleCopy('all_url', allJsonUrl)}
              className="text-[10px] font-black text-[#065266] hover:underline uppercase shrink-0 cursor-pointer"
            >
              {copiedId === 'all_url' ? 'Copiado!' : 'Copiar JSON Geral'}
            </button>
          </div>

          <p className="text-[10px] text-slate-500 leading-snug">
            Filtros opcionais suportados em qualquer URL: <code className="font-mono">?year=2026</code> ou <code className="font-mono">?month=2026-12</code>.
          </p>
        </div>

        {/* Lista expansível das 13 bases com nomes estáveis */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowAllBases((v) => !v)}
            className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-600 hover:text-[#065266] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <Database size={12} />
              Ver todas as 13 bases e abas expostas em tempo real
            </span>
            {showAllBases ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {showAllBases && (
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {EXCEL_SYNC_TABLE_KEYS.map((key) => {
                const meta = EXCEL_SYNC_TABLE_METADATA[key];
                return (
                  <div key={key} className="bg-slate-50 border border-slate-200/80 rounded-xl px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black text-[#065266]">{meta.sheetName}</span>
                      <code className="text-[9px] font-mono text-slate-500">/tables/{key}</code>
                    </div>
                    <p className="text-[10px] text-slate-600 leading-tight mt-0.5">{meta.description}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Passo a Passo — Conectar no Excel via Power Query */}
      <div className="bg-[#065266]/5 border border-[#065266]/20 rounded-2xl p-4 space-y-2.5">
        <h5 className="text-[11px] font-black uppercase tracking-wider text-[#065266]">
          Como Conectar no Excel (Power Query — Sem Baixar Arquivo Todo Dia)
        </h5>
        <ol className="space-y-2 text-[11px] text-slate-700 leading-relaxed">
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#065266] text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">1</span>
            <span>
              Abra sua planilha oficial no Excel e clique em <strong>Dados → Obter Dados → De Outras Fontes → Da Web</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#065266] text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">2</span>
            <span>
              Selecione <strong>Avançado</strong>. Em <em>Partes da URL</em>, cole <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">{workbookUrl}</code>. Em <em>Parâmetros de cabeçalho da solicitação HTTP</em>, digite <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">X-Excel-Token</code> à esquerda e cole sua chave de acesso à direita. Clique em <strong>OK</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#065266] text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">3</span>
            <span>
              No <strong>Navegador</strong>, marque <em>Selecionar vários itens</em>, escolha as abas desejadas (<strong>01_Extrusao</strong>, <strong>02_Erema</strong>, <strong>03_Receitas_Lotes</strong>, <strong>04_Paradas</strong>, <strong>05_Corte_Fita</strong>, <strong>06_Pessoal</strong>, <strong>08_Ferias</strong>, <strong>09_Bonus</strong>, <strong>10_Manutencao</strong>, <strong>11_Qualidade</strong>, <strong>12_Metas</strong>) e clique em <strong>Carregar</strong>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="w-5 h-5 rounded-full bg-[#065266] text-white text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">4</span>
            <span>
              Em <strong>Dados → Consultas e Conexões → Propriedades</strong>, marque <em>Atualizar dados ao abrir o arquivo</em> (ou a cada X minutos). Sempre que um novo lançamento for salvo no sistema, clique em <strong>Dados → Atualizar Tudo</strong> no Excel.
            </span>
          </li>
        </ol>
        {!compact && (
          <p className="text-[10px] text-slate-500 pt-1 border-t border-[#065266]/10">
            Dica: Se uma versão antiga do Excel não exibir o modo Avançado de cabeçalho HTTP, também é possível conectar no modo Básico adicionando <code className="font-mono">?token=SUA_CHAVE</code> ao final da URL (mantenha a planilha em pasta restrita da empresa).
          </p>
        )}
      </div>

      {/* Teste instantâneo em tempo real */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
        <span className="block text-[10px] font-black uppercase tracking-widest text-slate-500">
          Testar Endpoint em Tempo Real
        </span>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="password"
            value={testTokenInput}
            onChange={(e) => setTestTokenInput(e.target.value)}
            placeholder="Cole sua chave de acesso (X-Excel-Token) para testar..."
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#065266]"
          />
          <button
            type="button"
            disabled={isTesting}
            onClick={handleTestLiveConnection}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:bg-slate-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            {isTesting ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            <span>Testar Conexão</span>
          </button>
        </div>

        {testResult && (
          <div
            className={`rounded-xl p-2.5 border text-[11px] font-semibold flex items-start gap-2 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle size={15} className="text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p>{testResult.message}</p>
              {testResult.ok && testResult.counts && (
                <p className="text-[10px] text-emerald-800/90">
                  Extrusão: {testResult.counts.extrusao ?? 0} · Erema: {testResult.counts.erema ?? 0} · Receitas: {testResult.counts.receitas ?? 0} · Paradas: {testResult.counts.paradas ?? 0} · Corte de Fita: {testResult.counts.corte_fita ?? 0} · Pessoal: {testResult.counts.pessoal ?? 0} · Férias: {testResult.counts.ferias ?? 0} · Bônus: {testResult.counts.bonus ?? 0} · Manutenção: {testResult.counts.manutencao ?? 0} · Qualidade: {testResult.counts.qualidade ?? 0} · Metas: {testResult.counts.metas ?? 0}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
