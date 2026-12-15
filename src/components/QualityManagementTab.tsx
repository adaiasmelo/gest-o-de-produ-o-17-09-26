import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  Pencil,
  Trash2,
  Download,
  Eye,
  X,
  AlertTriangle,
  Filter,
} from 'lucide-react';
import { QualityOccurrence } from '../types';
import {
  QUALITY_STATUS_OPTIONS,
  PT_BR_MONTH_NAMES,
  formatQualityDateBR,
  parseJumbosNumeric,
} from '../constants/qualityConstants';

export interface QualityManagementTabProps {
  entries: QualityOccurrence[];
  onOpenNewLaunch: () => void;
  onEditEntry: (entry: QualityOccurrence) => void;
  onDeleteEntry: (id: string) => void;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canExport?: boolean;
  isReadOnly?: boolean;
}

const getStatusStyle = (status: string): string => {
  switch (status) {
    case 'Concluída':
      return 'text-emerald-700 font-semibold';
    case 'Respondida':
      return 'text-blue-700 font-semibold';
    case 'Plano de ação':
      return 'text-amber-700 font-semibold';
    case 'Aguardando informação':
      return 'text-orange-700 font-semibold';
    case 'Cancelada':
      return 'text-slate-500 font-medium line-through';
    case 'Em análise':
    default:
      return 'text-teal-700 font-semibold';
  }
};

export const QualityManagementTab: React.FC<QualityManagementTabProps> = ({
  entries,
  onOpenNewLaunch,
  onEditEntry,
  onDeleteEntry,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  canExport = true,
  isReadOnly = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [viewingEntry, setViewingEntry] = useState<QualityOccurrence | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<QualityOccurrence | null>(null);

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      if (e.ano?.trim()) set.add(e.ano.trim());
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const availableSuppliers = useMemo(() => {
    const set = new Set<string>();
    entries.forEach((e) => {
      if (e.fornecedor?.trim()) set.add(e.fornecedor.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries
      .filter((item) => {
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (monthFilter !== 'ALL' && (item.mesNome || '').toLowerCase() !== monthFilter.toLowerCase()) return false;
        if (yearFilter !== 'ALL' && (item.ano || '') !== yearFilter) return false;
        if (supplierFilter !== 'ALL' && (item.fornecedor || '') !== supplierFilter) return false;
        if (!q) return true;
        const haystack = [
          item.solicitante,
          item.data,
          item.ordemProducao,
          item.descricaoProduto,
          item.ocorrenciaCodigo,
          item.descricaoOcorrencia,
          item.resumoOcorrencia,
          item.numeroPallet,
          item.fornecedor,
          item.numeroMaquina,
          item.maquinaConvertida,
          item.analiseQualidade,
          item.causaRaiz,
          item.acaoCorretivaPreventiva,
          item.respostaCliente,
          item.responsavelResposta,
          item.status,
          item.evidenciaAnexo,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const dA = a.data || '';
        const dB = b.data || '';
        if (dA !== dB) return dB.localeCompare(dA);
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
  }, [entries, searchTerm, statusFilter, monthFilter, yearFilter, supplierFilter]);

  const metrics = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    let totalJumbos = 0;
    let inProgress = 0;
    let completed = 0;
    let overdue = 0;

    filteredEntries.forEach((item) => {
      totalJumbos += parseJumbosNumeric(item.qtdeJumbos);
      if (item.status === 'Concluída' || item.status === 'Respondida') {
        completed += 1;
      } else if (item.status !== 'Cancelada') {
        inProgress += 1;
        if (item.prazoResposta && /^\d{4}-\d{2}-\d{2}$/.test(item.prazoResposta) && item.prazoResposta < todayIso) {
          overdue += 1;
        }
      }
    });

    return {
      totalOccurrences: filteredEntries.length,
      totalJumbos,
      inProgress,
      completed,
      overdue,
    };
  }, [filteredEntries]);

  const handleExportCsv = () => {
    const headers = [
      'Mês',
      'Solicitante',
      'Data',
      'Mês (Extenso)',
      'Ano',
      'Ordem de produção',
      'DESCRIÇÃO',
      'Ocorrência',
      'Descrição da Ocorrência',
      'Resumo da Ocorrência',
      'Qtde de Jumbos',
      'Nº DO PALLET',
      'Fornecedor',
      'Número',
      'Máquina Convertida',
      'Análise da Qualidade',
      'Causa Raiz',
      'Ação Corretiva / Preventiva',
      'Resposta ao Cliente',
      'Responsável pela Resposta',
      'Prazo para Resposta',
      'Data da Resposta',
      'Status',
      'Evidência / Anexo',
    ];

    const escapeCell = (val: string) => {
      const str = String(val ?? '').replace(/\r?\n/g, ' ');
      if (str.includes(';') || str.includes('"')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredEntries.map((item) =>
      [
        item.mesNumero,
        item.solicitante,
        formatQualityDateBR(item.data),
        item.mesNome,
        item.ano,
        item.ordemProducao,
        item.descricaoProduto,
        item.ocorrenciaCodigo,
        item.descricaoOcorrencia,
        item.resumoOcorrencia,
        item.qtdeJumbos,
        item.numeroPallet,
        item.fornecedor,
        item.numeroMaquina,
        item.maquinaConvertida,
        item.analiseQualidade,
        item.causaRaiz,
        item.acaoCorretivaPreventiva,
        item.respostaCliente,
        item.responsavelResposta,
        item.prazoResposta ? formatQualityDateBR(item.prazoResposta) : '',
        item.dataResposta ? formatQualityDateBR(item.dataResposta) : '',
        item.status,
        item.evidenciaAnexo,
      ]
        .map(escapeCell)
        .join(';')
    );

    const csv = '\uFEFF' + [headers.map(escapeCell).join(';'), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Gestao_Qualidade_Ocorrencias_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasActiveFilters =
    searchTerm.trim() !== '' ||
    statusFilter !== 'ALL' ||
    monthFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    supplierFilter !== 'ALL';

  const resetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setMonthFilter('ALL');
    setYearFilter('ALL');
    setSupplierFilter('ALL');
  };

  return (
    <div className="space-y-5 pb-12">
      {/* Cabeçalho do módulo */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <ClipboardCheck size={22} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Gestão de Qualidade
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Acompanhamento de ocorrências, análise técnica, causa raiz, plano de ação e retorno ao cliente
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {canExport && entries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Exportar planilha com todas as colunas"
            >
              <Download size={15} />
              <span>Exportar Excel (CSV)</span>
            </button>
          )}

          {!isReadOnly && canCreate && (
            <button
              type="button"
              onClick={onOpenNewLaunch}
              className="px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus size={16} />
              <span>Novo Lançamento</span>
            </button>
          )}
        </div>
      </div>

      {/* Faixa de KPIs (zerados enquanto não houver lançamentos) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total de Ocorrências</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {metrics.totalOccurrences}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Registros filtrados</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Qtde de Jumbos</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {metrics.totalJumbos}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Total reportado</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Em Aberto / Análise</p>
          <p className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
            {metrics.inProgress}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Aguardando conclusão</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Respondidas / Concluídas</p>
          <p className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {metrics.completed}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Tratamento finalizado</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-slate-500">Prazo Vencido</p>
          <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${metrics.overdue > 0 ? 'text-red-600' : 'text-slate-900'}`}>
            {metrics.overdue}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Pendentes após prazo</p>
        </div>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por OP, solicitante, ocorrência, pallet, máquina..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              aria-label="Filtrar por Status"
            >
              <option value="ALL">Todos os Status</option>
              {QUALITY_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 capitalize"
              aria-label="Filtrar por Mês"
            >
              <option value="ALL">Todos os Meses</option>
              {PT_BR_MONTH_NAMES.map((m) => (
                <option key={m} value={m}>
                  {m.charAt(0).toUpperCase() + m.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1">
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 font-mono tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              aria-label="Filtrar por Ano"
            >
              <option value="ALL">Ano</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              aria-label="Filtrar por Fornecedor"
            >
              <option value="ALL">Todos Fornecedores</option>
              {availableSuppliers.map((sup) => (
                <option key={sup} value={sup}>
                  {sup}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <Filter size={13} />
              <span>
                Exibindo <strong className="text-slate-800 font-mono tabular-nums">{filteredEntries.length}</strong> de{' '}
                <strong className="text-slate-800 font-mono tabular-nums">{entries.length}</strong> registro(s)
              </span>
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="text-teal-700 hover:text-teal-900 font-semibold hover:underline cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        )}
      </div>

      {/* Tabela de Lançamentos ou Estado Vazio */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-lg mx-auto">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
              <ClipboardCheck size={24} />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Nenhum lançamento de qualidade registrado
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1.5 leading-relaxed">
              A base está zerada e pronta para receber os primeiros registros de ocorrências, análises técnicas, ações corretivas e respostas ao cliente.
            </p>
            {!isReadOnly && canCreate && (
              <button
                type="button"
                onClick={onOpenNewLaunch}
                className="mt-5 px-5 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Plus size={16} />
                <span>Lançar Primeiro Registro de Qualidade</span>
              </button>
            )}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Nenhum registro encontrado com os filtros aplicados
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 px-4 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1650px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                  <th className="py-3 px-3 whitespace-nowrap">Data</th>
                  <th className="py-3 px-3 whitespace-nowrap">Mês / Ano</th>
                  <th className="py-3 px-3 whitespace-nowrap">Solicitante</th>
                  <th className="py-3 px-3 whitespace-nowrap">OP</th>
                  <th className="py-3 px-3 whitespace-nowrap">Descrição (Produto)</th>
                  <th className="py-3 px-3 whitespace-nowrap">Cód.</th>
                  <th className="py-3 px-3 whitespace-nowrap">Descrição da Ocorrência</th>
                  <th className="py-3 px-3 whitespace-nowrap">Resumo da Ocorrência</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right">Jumbos</th>
                  <th className="py-3 px-3 whitespace-nowrap">Nº Pallet</th>
                  <th className="py-3 px-3 whitespace-nowrap">Fornecedor</th>
                  <th className="py-3 px-3 whitespace-nowrap">Máquina Convertida</th>
                  <th className="py-3 px-3 whitespace-nowrap">Análise da Qualidade</th>
                  <th className="py-3 px-3 whitespace-nowrap">Causa Raiz</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ação Corretiva / Preventiva</th>
                  <th className="py-3 px-3 whitespace-nowrap">Responsável</th>
                  <th className="py-3 px-3 whitespace-nowrap">Prazo / Resposta</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Evidência / Anexo</th>
                  <th className="py-3 px-3 whitespace-nowrap text-right sticky right-0 bg-slate-50 border-l border-slate-200">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {filteredEntries.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap text-slate-900 font-medium">
                      {formatQualityDateBR(item.data)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-600 capitalize">
                      {item.mesNumero ? `${item.mesNumero} · ` : ''}
                      {item.mesNome || '—'}
                      {item.ano ? ` / ${item.ano}` : ''}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-900">
                      {item.solicitante || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      {item.ordemProducao || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-[220px] truncate" title={item.descricaoProduto}>
                      {item.descricaoProduto || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap text-slate-600">
                      {item.ocorrenciaCodigo || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-[200px] font-medium text-slate-900" title={item.descricaoOcorrencia}>
                      <div className="line-clamp-2">{item.descricaoOcorrencia || '—'}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]" title={item.resumoOcorrencia}>
                      <div className="line-clamp-2 text-slate-600">{item.resumoOcorrencia || '—'}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-right whitespace-nowrap font-semibold text-slate-900">
                      {item.qtdeJumbos || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                      {item.numeroPallet || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.fornecedor || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.numeroMaquina ? `${item.numeroMaquina} · ` : ''}
                      {item.maquinaConvertida || '—'}
                    </td>
                    <td className="py-3 px-3 max-w-[220px]" title={item.analiseQualidade}>
                      <div className="line-clamp-2 text-slate-600">{item.analiseQualidade || '—'}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[220px]" title={item.causaRaiz}>
                      <div className="line-clamp-2 text-slate-600">{item.causaRaiz || '—'}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]" title={item.acaoCorretivaPreventiva}>
                      <div className="line-clamp-2 text-slate-600">{item.acaoCorretivaPreventiva || '—'}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {item.responsavelResposta || '—'}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap text-slate-600">
                      <div>Prazo: {formatQualityDateBR(item.prazoResposta)}</div>
                      <div>Envio: {formatQualityDateBR(item.dataResposta)}</div>
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${getStatusStyle(item.status)}`}>
                      {item.status || 'Em análise'}
                    </td>
                    <td className="py-3 px-3 max-w-[160px] truncate" title={item.evidenciaAnexo}>
                      {item.evidenciaAnexo || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-right sticky right-0 bg-white border-l border-slate-100">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingEntry(item)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                          title="Visualizar detalhes completos"
                          aria-label="Visualizar detalhes"
                        >
                          <Eye size={15} />
                        </button>
                        {!isReadOnly && canEdit && (
                          <button
                            type="button"
                            onClick={() => onEditEntry(item)}
                            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                            title="Editar lançamento"
                            aria-label="Editar lançamento"
                          >
                            <Pencil size={15} />
                          </button>
                        )}
                        {!isReadOnly && canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeletingEntry(item)}
                            className="p-1.5 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                            title="Excluir lançamento"
                            aria-label="Excluir lançamento"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal de Visualização Completa */}
      {viewingEntry && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div
            onClick={() => setViewingEntry(null)}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs cursor-pointer"
          />
          <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-bold">
                  Detalhes da Ocorrência — OP {viewingEntry.ordemProducao || 'N/I'}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {formatQualityDateBR(viewingEntry.data)} · {viewingEntry.solicitante || 'Sem solicitante'} · {viewingEntry.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingEntry(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-4 border-b border-slate-100">
                <div>
                  <span className="text-slate-500 block">Mês (Nº / Extenso)</span>
                  <span className="font-semibold text-slate-900 capitalize">
                    {viewingEntry.mesNumero || '—'} / {viewingEntry.mesNome || '—'} ({viewingEntry.ano || '—'})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Solicitante</span>
                  <span className="font-semibold text-slate-900">{viewingEntry.solicitante || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Ordem de Produção</span>
                  <span className="font-semibold font-mono tabular-nums text-slate-900">{viewingEntry.ordemProducao || '—'}</span>
                </div>
                <div className="col-span-2 sm:col-span-3">
                  <span className="text-slate-500 block">Descrição do Produto</span>
                  <span className="font-semibold text-slate-900">{viewingEntry.descricaoProduto || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Ocorrência (Código / Descrição)</span>
                  <span className="font-semibold text-slate-900">
                    {viewingEntry.ocorrenciaCodigo ? `${viewingEntry.ocorrenciaCodigo} — ` : ''}
                    {viewingEntry.descricaoOcorrencia || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Qtde de Jumbos · Nº Pallet</span>
                  <span className="font-semibold font-mono tabular-nums text-slate-900">
                    {viewingEntry.qtdeJumbos || '—'} · Pallet {viewingEntry.numeroPallet || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Fornecedor · Máquina</span>
                  <span className="font-semibold text-slate-900">
                    {viewingEntry.fornecedor || '—'} · {viewingEntry.numeroMaquina ? `${viewingEntry.numeroMaquina} - ` : ''}{viewingEntry.maquinaConvertida || '—'}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <span className="text-slate-500 font-semibold block mb-1">Resumo da Ocorrência</span>
                  <p className="text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {viewingEntry.resumoOcorrencia || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block mb-1">Análise da Qualidade</span>
                  <p className="text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {viewingEntry.analiseQualidade || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block mb-1">Causa Raiz</span>
                  <p className="text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {viewingEntry.causaRaiz || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block mb-1">Ação Corretiva / Preventiva</span>
                  <p className="text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {viewingEntry.acaoCorretivaPreventiva || 'Não informado'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 font-semibold block mb-1">Resposta ao Cliente</span>
                  <p className="text-slate-800 whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-lg p-3">
                    {viewingEntry.respostaCliente || 'Não informado'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <span className="text-slate-500 block">Responsável</span>
                  <span className="font-semibold text-slate-900">{viewingEntry.responsavelResposta || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Prazo para Resposta</span>
                  <span className="font-semibold font-mono tabular-nums text-slate-900">
                    {formatQualityDateBR(viewingEntry.prazoResposta)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Data da Resposta</span>
                  <span className="font-semibold font-mono tabular-nums text-slate-900">
                    {formatQualityDateBR(viewingEntry.dataResposta)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Evidência / Anexo</span>
                  <span className="font-semibold text-slate-900">{viewingEntry.evidenciaAnexo || '—'}</span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setViewingEntry(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Fechar
              </button>
              <div className="flex items-center gap-2">
                {!isReadOnly && canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingEntry;
                      setViewingEntry(null);
                      onEditEntry(target);
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Pencil size={14} />
                    <span>Editar</span>
                  </button>
                )}
                {!isReadOnly && canDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingEntry;
                      setViewingEntry(null);
                      setDeletingEntry(target);
                    }}
                    className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Excluir</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {deletingEntry && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            onClick={() => setDeletingEntry(null)}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs cursor-pointer"
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-5 z-10 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Excluir Lançamento de Qualidade</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Tem certeza que deseja excluir permanentemente a ocorrência{' '}
                  <strong>{deletingEntry.descricaoOcorrencia || deletingEntry.ordemProducao || 'selecionada'}</strong>{' '}
                  ({formatQualityDateBR(deletingEntry.data)})? Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingEntry(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteEntry(deletingEntry.id);
                  setDeletingEntry(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={14} />
                <span>Confirmar Exclusão</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
