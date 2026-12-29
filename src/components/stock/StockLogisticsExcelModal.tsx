import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
  Search,
  Sparkles,
  Building2,
  Warehouse,
  Layers,
  Calendar,
} from 'lucide-react';
import { StockMaterial } from '../../types/stockManagement';
import {
  buildLogisticsImportPreview,
  LogisticsImportPreview,
  ParsedLogisticsWorkbook,
  parseLogisticsExcelBuffer,
} from '../../utils/logisticsExcelParser';
import {
  formatDateBR,
  formatKg,
  formatStockQty,
} from '../../utils/stockManagementCalculations';

interface StockLogisticsExcelModalProps {
  isOpen: boolean;
  materials: StockMaterial[];
  currentMatrizByMaterialId: Record<string, number>;
  onClose: () => void;
  onConfirmImport: (preview: LogisticsImportPreview) => void;
}

export const StockLogisticsExcelModal: React.FC<StockLogisticsExcelModalProps> = ({
  isOpen,
  materials,
  currentMatrizByMaterialId,
  onClose,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [parsedWorkbook, setParsedWorkbook] = useState<ParsedLogisticsWorkbook | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [isReading, setIsReading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'new' | 'with_stock'>('with_stock');
  const [isDragOver, setIsDragOver] = useState(false);

  const selectedOption = useMemo(() => {
    if (!parsedWorkbook) return null;
    return (
      parsedWorkbook.dateOptions.find((o) => o.id === selectedOptionId) ||
      parsedWorkbook.dateOptions[0] ||
      null
    );
  }, [parsedWorkbook, selectedOptionId]);

  const preview = useMemo<LogisticsImportPreview | null>(() => {
    if (!parsedWorkbook || !selectedOption) return null;
    return buildLogisticsImportPreview(
      parsedWorkbook.fileName,
      selectedOption,
      materials,
      currentMatrizByMaterialId
    );
  }, [parsedWorkbook, selectedOption, materials, currentMatrizByMaterialId]);

  const filteredPreviewItems = useMemo(() => {
    if (!preview) return [];
    const q = search.trim().toLowerCase();
    return preview.items
      .filter((item) => {
        if (filterMode === 'new' && item.status !== 'novo') return false;
        if (filterMode === 'with_stock' && Math.abs(item.totalQty) < 0.001) return false;
        if (!q) return true;
        return `${item.code} ${item.description} ${item.category}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (filterMode === 'all') {
          const newCmp = Number(b.status === 'novo') - Number(a.status === 'novo');
          if (newCmp !== 0) return newCmp;
        }
        return b.totalQty - a.totalQty || a.code.localeCompare(b.code, 'pt-BR');
      });
  }, [preview, search, filterMode]);

  if (!isOpen) return null;

  const resetState = () => {
    setParsedWorkbook(null);
    setSelectedOptionId('');
    setErrorMsg('');
    setSearch('');
    setFilterMode('with_stock');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFile = async (file: File) => {
    setErrorMsg('');
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsm')) {
      setErrorMsg('Selecione uma planilha Excel válida (.xlsx ou .xls) da contagem diária da logística.');
      return;
    }

    setIsReading(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseLogisticsExcelBuffer(buffer, file.name);
      setParsedWorkbook(parsed);
      setSelectedOptionId(parsed.defaultOptionId);
      setFilterMode('with_stock');
    } catch (err: any) {
      setParsedWorkbook(null);
      setSelectedOptionId('');
      setErrorMsg(
        err?.message ||
          'Erro ao ler o arquivo Excel. Verifique se a planilha segue o padrão da logística (abas mensais, CODIGO, DESCRIÇÃO, MATRIZ e GALPÃO DEP:401).'
      );
    } finally {
      setIsReading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleConfirm = () => {
    if (!preview) return;
    onConfirmImport(preview);
    resetState();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[140] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Cabeçalho */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#003E58] to-[#005A7D] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-white/15 border border-white/20 shrink-0">
              <FileSpreadsheet size={20} className="text-[#C5F028]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black uppercase tracking-wider truncate">
                Carregar Excel da Logística — Matriz × Galpão (DEP:401)
              </h3>
              <p className="text-[11px] text-cyan-100 mt-0.5">
                Lê automaticamente a aba do mês / data mais recente preenchida, atualiza Matriz e Galpão por código e cadastra itens novos. Nada é gravado antes da sua confirmação.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Corpo */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Área de upload (sempre acessível para trocar arquivo) */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm"
            onChange={handleFileChange}
            className="hidden"
          />

          {!parsedWorkbook ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-all ${
                isDragOver
                  ? 'border-[#005A7D] bg-[#005A7D]/5'
                  : 'border-slate-300 hover:border-[#005A7D] bg-slate-50/70 hover:bg-slate-50'
              }`}
            >
              <div className="w-12 h-12 rounded-2xl bg-[#005A7D]/10 text-[#005A7D] flex items-center justify-center mx-auto mb-3">
                <Upload size={24} />
              </div>
              <p className="text-sm font-black text-slate-900">
                {isReading
                  ? 'Lendo planilha Excel da logística...'
                  : 'Clique para selecionar ou arraste o arquivo .xlsx da logística aqui'}
              </p>
              <p className="text-xs text-slate-500 mt-1.5 max-w-xl mx-auto">
                Estrutura suportada: abas mensais (JANEIRO..DEZEMBRO), cabeçalho com <strong>CODIGO / CODIGO-</strong> e{' '}
                <strong>DESCRIÇÃO</strong>, seguido de pares <strong>MATRIZ</strong> e{' '}
                <strong>GALPÃO DEP:401</strong> com a data na linha seguinte (ou layout anterior com datas na mesma linha).
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-600">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold">
                  Importado × Nacional sempre separados
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold">
                  Itens ausentes no Excel preservam saldo atual
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold">
                  Itens novos cadastrados automaticamente
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Barra do arquivo carregado + seletor de data/aba detectada */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileSpreadsheet size={18} className="text-emerald-700 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 truncate">
                      {parsedWorkbook.fileName}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>
                        Aba selecionada: <strong className="text-[#003E58]">{preview?.sheetName}</strong>
                      </span>
                      <span>·</span>
                      <span>
                        Data mais recente detectada:{' '}
                        <strong className="text-emerald-800">{formatDateBR(preview?.countDate)}</strong>
                      </span>
                      {parsedWorkbook.monthSheetsDetected.length > 0 && (
                        <>
                          <span>·</span>
                          <span>{parsedWorkbook.monthSheetsDetected.length} aba(s) mensal(is) lida(s)</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {parsedWorkbook.dateOptions.length > 1 && (
                    <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
                      <Calendar size={13} className="text-[#005A7D]" />
                      <span className="text-[11px] font-bold text-slate-600">Coluna/Data:</span>
                      <select
                        value={selectedOption?.id || ''}
                        onChange={(e) => setSelectedOptionId(e.target.value)}
                        className="bg-transparent text-xs font-mono font-black text-slate-900 outline-none cursor-pointer"
                      >
                        {parsedWorkbook.dateOptions.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {formatDateBR(opt.dateIso)} · {opt.sheetName} ({opt.nonZeroItemsCount} c/ saldo)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Trocar arquivo
                  </button>
                </div>
              </div>

              {parsedWorkbook.warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <div>{parsedWorkbook.warnings.join(' ')}</div>
                </div>
              )}

              {preview && (
                <>
                  {/* Cards resumo da prévia */}
                  <div className="grid grid-cols-2 lg:grid-cols-6 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="text-[10px] font-black uppercase text-slate-500 block">
                        Data da Contagem
                      </span>
                      <strong className="text-base font-mono font-black text-[#003E58] block mt-0.5">
                        {formatDateBR(preview.countDate)}
                      </strong>
                      <span className="text-[10px] text-slate-500">Aba {preview.sheetName}</span>
                    </div>

                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                      <span className="text-[10px] font-black uppercase text-blue-800 block">
                        Itens Atualizados
                      </span>
                      <strong className="text-base font-mono font-black text-blue-950 block mt-0.5">
                        {preview.updatedCount}
                      </strong>
                      <span className="text-[10px] text-blue-700">
                        de {preview.totalItemsInFile} no arquivo
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200">
                      <span className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1">
                        <Sparkles size={11} /> Novos Cadastrados
                      </span>
                      <strong className="text-base font-mono font-black text-amber-950 block mt-0.5">
                        {preview.createdCount}
                      </strong>
                      <span className="text-[10px] text-amber-800">
                        {preview.createdCount > 0 ? 'Cadastro automático' : 'Todos já cadastrados'}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                      <span className="text-[10px] font-black uppercase text-emerald-800 flex items-center gap-1">
                        <Building2 size={11} /> Total Matriz
                      </span>
                      <strong className="text-base font-mono font-black text-emerald-950 block mt-0.5">
                        {formatKg(preview.totalMatrizKg)}
                      </strong>
                      {preview.totalMatrizUn > 0 && (
                        <span className="text-[10px] font-mono font-bold text-emerald-800">
                          + {formatStockQty(preview.totalMatrizUn, 'un')}
                        </span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
                      <span className="text-[10px] font-black uppercase text-indigo-800 flex items-center gap-1">
                        <Warehouse size={11} /> Galpão DEP:401
                      </span>
                      <strong className="text-base font-mono font-black text-indigo-950 block mt-0.5">
                        {formatKg(preview.totalGalpaoKg)}
                      </strong>
                      {preview.totalGalpaoUn > 0 && (
                        <span className="text-[10px] font-mono font-bold text-indigo-800">
                          + {formatStockQty(preview.totalGalpaoUn, 'un')}
                        </span>
                      )}
                    </div>

                    <div className="p-3 rounded-xl bg-[#003E58]/5 border border-[#005A7D]/25">
                      <span className="text-[10px] font-black uppercase text-[#005A7D] flex items-center gap-1">
                        <Layers size={11} /> Total Geral
                      </span>
                      <strong className="text-base font-mono font-black text-[#003E58] block mt-0.5">
                        {formatKg(preview.totalGeneralKg)}
                      </strong>
                      {preview.totalGeneralUn > 0 && (
                        <span className="text-[10px] font-mono font-bold text-[#005A7D]">
                          + {formatStockQty(preview.totalGeneralUn, 'un')}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Aviso de segurança sobre preservação */}
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 text-[11px] text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Garantias aplicadas:</strong> {preview.unchangedExistingCount} item(ns) do cadastro não listados neste arquivo manterão seus saldos atuais sem zerar. Resinas{' '}
                      <strong>IMPORTADO</strong> e <strong>NACIONAL</strong> permanecem rigorosamente separadas por código.
                    </span>
                    {preview.duplicateCodesInFile.length > 0 && (
                      <span className="text-amber-800 font-bold">
                        Atenção: {preview.duplicateCodesInFile.length} código(s) repetido(s) no Excel (usada última linha do código).
                      </span>
                    )}
                  </div>

                  {/* Barra de filtro da tabela de prévia */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFilterMode('with_stock')}
                        className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                          filterMode === 'with_stock'
                            ? 'bg-[#005A7D] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Com Saldo ({preview.items.filter((i) => Math.abs(i.totalQty) > 0.001).length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterMode('new')}
                        className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                          filterMode === 'new'
                            ? 'bg-amber-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Novos Cadastros ({preview.createdCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFilterMode('all')}
                        className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${
                          filterMode === 'all'
                            ? 'bg-[#005A7D] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Todos ({preview.totalItemsInFile})
                      </button>
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search size={13} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filtrar prévia por código ou descrição..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-[#005A7D]"
                      />
                    </div>
                  </div>

                  {/* Tabela de prévia */}
                  <div className="rounded-xl border border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                      <table className="w-full text-left border-collapse text-xs min-w-[780px]">
                        <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500 sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3">Código</th>
                            <th className="py-2.5 px-3">Descrição</th>
                            <th className="py-2.5 px-2.5 text-center">Ação</th>
                            <th className="py-2.5 px-3 text-right bg-emerald-50/70 text-emerald-900">
                              Matriz
                            </th>
                            <th className="py-2.5 px-3 text-right bg-indigo-50/70 text-indigo-900">
                              Galpão (DEP:401)
                            </th>
                            <th className="py-2.5 px-3 text-right bg-slate-100 text-slate-900">
                              Total
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredPreviewItems.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-500">
                                Nenhum item encontrado com o filtro atual.
                              </td>
                            </tr>
                          ) : (
                            filteredPreviewItems.map((item) => (
                              <tr
                                key={item.normalizedCode}
                                className={
                                  item.status === 'novo'
                                    ? 'bg-amber-50/40 hover:bg-amber-50/70'
                                    : 'hover:bg-slate-50/70'
                                }
                              >
                                <td className="py-2 px-3 font-mono font-bold text-slate-800 whitespace-nowrap">
                                  {item.code}
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-bold text-slate-900">{item.description}</div>
                                  <div className="text-[10px] text-slate-500">
                                    {item.category} · un: <strong className="font-mono">{item.unit}</strong>
                                  </div>
                                </td>
                                <td className="py-2 px-2.5 text-center whitespace-nowrap">
                                  {item.status === 'novo' ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase">
                                      <Sparkles size={10} /> Novo
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold uppercase">
                                      Atualizar
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-900 bg-emerald-50/30 whitespace-nowrap">
                                  {formatStockQty(item.matrizQty, item.unit)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-indigo-900 bg-indigo-50/30 whitespace-nowrap">
                                  {formatStockQty(item.galpaoQty, item.unit)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono tabular-nums font-black text-slate-900 bg-slate-50/60 whitespace-nowrap">
                                  {formatStockQty(item.totalQty, item.unit)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
              <AlertTriangle size={16} className="shrink-0 text-rose-600 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Rodapé de confirmação explícita */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500">
            {preview
              ? `Pronto para gravar contagem de ${formatDateBR(preview.countDate)} (${preview.updatedCount} atualizados + ${preview.createdCount} novos).`
              : 'Selecione o arquivo .xlsx para visualizar a prévia antes de confirmar.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!preview}
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer active:scale-[0.98]"
            >
              <CheckCircle2 size={15} />
              <span>Confirmar e Gravar Carga</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
