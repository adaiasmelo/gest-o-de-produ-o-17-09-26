import React, { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  X,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  Layers,
} from 'lucide-react';
import { PcpExcelParsePreview } from '../../types/pcpPlanning';
import { parsePcpExcelFile } from '../../utils/pcpExcelParser';
import { formatPcpKg, formatPcpM2 } from '../../utils/pcpPlanningCalculations';
import { formatDateBR } from '../../utils/stockManagementCalculations';

interface PcpExcelUploadModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmImport: (preview: PcpExcelParsePreview, confirmedFileDate: string) => void;
}

export const PcpExcelUploadModal: React.FC<PcpExcelUploadModalProps> = ({
  open,
  onClose,
  onConfirmImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<PcpExcelParsePreview | null>(null);
  const [fileDate, setFileDate] = useState<string>('');
  const [acknowledgeZeroStretch, setAcknowledgeZeroStretch] = useState(false);

  if (!open) return null;

  const isStretchZero = Boolean(
    preview &&
      (preview.summary.stretchMissing ||
        preview.summary.opsCast1 + preview.summary.opsCast2 === 0 ||
        preview.summary.totalKgExtrusion <= 0)
  );

  const resetAndClose = () => {
    setPreview(null);
    setErrorMsg(null);
    setFileDate('');
    setAcknowledgeZeroStretch(false);
    setIsParsing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsParsing(true);
    setErrorMsg(null);
    setPreview(null);
    setAcknowledgeZeroStretch(false);

    try {
      const parsed = await parsePcpExcelFile(file);
      setPreview(parsed);
      setFileDate(parsed.fileDate);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível ler a planilha do PCP. Verifique o formato (.xlsm / .xlsx).';
      setErrorMsg(message);
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirm = () => {
    if (!preview) return;
    if (isStretchZero && !acknowledgeZeroStretch) return;
    onConfirmImport(preview, fileDate || preview.fileDate);
    resetAndClose();
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#003E58] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-white/15 text-[#C5F028] shrink-0">
              <FileSpreadsheet size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight truncate">
                Carregar Programação Diária do PCP (.xlsm / .xlsx)
              </h2>
              <p className="text-xs text-cyan-100/90 truncate">
                Leitura das abas EXTRUSORA (Cast 1), CAST 2, FITA PP e espelhos Ghezzi / Lyntech / Wutec
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 bg-slate-50/40">
          {/* File Dropzone */}
          <div className="bg-white border border-dashed border-slate-300 rounded-lg p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Selecione o arquivo diário do PCP (ex.: PROGRAMAÇÃO TOTAL.xlsm)
              </p>
              <p className="text-xs text-slate-600">
                Nenhum dado é gravado antes da conferência da prévia. O sistema identifica automaticamente OPs,
                códigos, descrições (ATX / LC), quantidades (kg, unidades e m²) e datas programadas.
              </p>
            </div>
            <div className="shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsm,.xlsx,.xls"
                onChange={handleFileChange}
                className="hidden"
                id="pcp-excel-file-input"
              />
              <label
                htmlFor="pcp-excel-file-input"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#005A7D] hover:bg-[#003E58] text-white text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
              >
                <Upload size={15} />
                <span>{isParsing ? 'Lendo planilha...' : preview ? 'Trocar Arquivo' : 'Selecionar Excel'}</span>
              </label>
            </div>
          </div>

          {/* Error state */}
          {errorMsg && (
            <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-3 text-rose-900">
              <AlertTriangle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold mb-0.5">Erro na leitura da planilha</p>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Preview */}
          {preview && (
            <div className="space-y-5">
              {/* Prominent blocking warning when Stretch = 0 */}
              {isStretchZero && (
                <div className="p-4 rounded-lg bg-rose-50 border-2 border-rose-300 space-y-2.5 text-rose-950">
                  <div className="flex items-start gap-3">
                    <AlertTriangle size={20} className="text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 text-xs leading-relaxed">
                      <p className="text-sm font-bold text-rose-900">
                        Atenção: Nenhuma OP de Stretch (Cast 1 / Cast 2) foi encontrada neste arquivo!
                      </p>
                      <p>
                        O total de Extrusão veio zerado (<strong>0 OPs Cast 1</strong>,{' '}
                        <strong>0 OPs Cast 2</strong>, <strong>0 kg</strong>). Apenas as OPs de Fita PP foram lidas.
                        Confira se a planilha possui as abas <strong>EXTRUSORA</strong> / <strong>CAST 2</strong> com
                        cabeçalho contendo <strong>OP</strong>, <strong>Descrição</strong> e <strong>Qde (kg)</strong>.
                      </p>
                      {preview.summary.allWorkbookSheets && preview.summary.allWorkbookSheets.length > 0 && (
                        <p className="text-[11px] text-rose-800">
                          Abas encontradas no arquivo:{' '}
                          <span className="font-mono">
                            {preview.summary.allWorkbookSheets.map((s) => `"${s}"`).join(', ')}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 pt-2 border-t border-rose-200 text-xs font-semibold text-rose-900 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={acknowledgeZeroStretch}
                      onChange={(e) => setAcknowledgeZeroStretch(e.target.checked)}
                      className="w-4 h-4 rounded border-rose-400 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                    <span>
                      Estou ciente de que Stretch veio zerado (0 kg) e desejo gravar somente a programação de Fita PP
                    </span>
                  </label>
                </div>
              )}

              {/* File info & editable date */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  {isStretchZero ? (
                    <div className="flex items-center gap-2 text-amber-700 text-xs font-semibold">
                      <AlertTriangle size={15} />
                      <span>Leitura parcial — nenhuma OP de Stretch identificada</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-emerald-700 text-xs font-semibold">
                      <CheckCircle2 size={15} />
                      <span>Leitura concluída — confira os números antes de gravar</span>
                    </div>
                  )}
                  <p className="text-sm font-bold text-slate-900 truncate">{preview.fileName}</p>
                  <p className="text-xs text-slate-500">
                    Abas lidas:{' '}
                    {preview.summary.detectedSheets
                      .map(
                        (s) =>
                          `${s.sheetName} (${s.usedCount} OPs${s.headerRowNumber ? `, cab. L${s.headerRowNumber}` : ''})`
                      )
                      .join(' · ')}
                    {preview.summary.earliestDate && preview.summary.latestDate
                      ? ` · Datas: ${formatDateBR(preview.summary.earliestDate)} a ${formatDateBR(preview.summary.latestDate)}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Calendar size={15} className="text-slate-500" />
                  <label className="text-xs font-semibold text-slate-700" htmlFor="pcp-file-date-input">
                    Data do arquivo:
                  </label>
                  <input
                    id="pcp-file-date-input"
                    type="date"
                    value={fileDate}
                    onChange={(e) => setFileDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                  />
                </div>
              </div>

              {/* KPI Preview Grid */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                <div
                  className={`bg-white border rounded-lg p-3 ${
                    preview.summary.opsCast1 === 0 ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    OPs Cast 1
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {preview.summary.opsCast1}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {formatPcpKg(preview.summary.totalKgCast1 ?? 0, 0)}
                  </p>
                </div>
                <div
                  className={`bg-white border rounded-lg p-3 ${
                    preview.summary.opsCast2 === 0 ? 'border-slate-200' : 'border-slate-200'
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    OPs Cast 2
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {preview.summary.opsCast2}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {formatPcpKg(preview.summary.totalKgCast2 ?? 0, 0)}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Total kg ATX
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#003E58] mt-1">
                    {formatPcpKg(preview.summary.totalKgATX, 0)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {preview.summary.opsATX ?? 0} OP(s) ATX
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Total kg LC
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[#005A7D] mt-1">
                    {formatPcpKg(preview.summary.totalKgLC, 0)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {preview.summary.opsLC ?? 0} OP(s) LC
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-3 col-span-2 md:col-span-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Fita PP (OPs / m²)
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                    {formatPcpM2(preview.summary.totalM2Fita, 0)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                    {preview.summary.opsFita} OP(s) · {preview.summary.totalUnitsFita.toLocaleString('pt-BR')} un
                  </p>
                </div>
              </div>

              {/* Warnings */}
              {preview.summary.warnings.length > 0 && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1 text-amber-950">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                    <span>Observações da leitura</span>
                  </div>
                  <ul className="list-disc pl-5 text-xs space-y-0.5 text-amber-900">
                    {preview.summary.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Sample rows table */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Layers size={14} className="text-[#005A7D]" />
                    <span>
                      Amostra das OPs identificadas ({Math.min(15, preview.orders.length)} de{' '}
                      {preview.orders.length})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Total Stretch: {formatPcpKg(preview.summary.totalKgExtrusion, 0)} ({preview.summary.opsCast1 + preview.summary.opsCast2} OPs) · Fita:{' '}
                    {preview.summary.opsFita} OPs
                  </span>
                </div>
                <div className="overflow-x-auto max-h-64">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                        <th className="py-2 px-3">Aba / Máq.</th>
                        <th className="py-2 px-3">OP</th>
                        <th className="py-2 px-3">Tipo</th>
                        <th className="py-2 px-3">Código</th>
                        <th className="py-2 px-3">Descrição</th>
                        <th className="py-2 px-3 text-right">Qtd. Programada</th>
                        <th className="py-2 px-3">Data Prog.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {preview.orders.slice(0, 15).map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50/60">
                          <td className="py-2 px-3 whitespace-nowrap text-slate-700 font-medium">
                            {o.machine}
                            <span className="text-slate-400 font-normal"> · {o.sheetName}</span>
                          </td>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {o.op}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap font-semibold">
                            {o.sector === 'fita' ? (
                              <span className="text-emerald-700">FITA</span>
                            ) : o.extrusionType === 'ATX' ? (
                              <span className="text-[#003E58]">ATX</span>
                            ) : o.extrusionType === 'LC' ? (
                              <span className="text-cyan-700">LC</span>
                            ) : (
                              <span className="text-amber-700">OUTRO</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {o.productCode || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-800 max-w-xs truncate" title={o.description}>
                            {o.description}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {o.sector === 'extrusao'
                              ? formatPcpKg(o.qtyKg, 0)
                              : `${formatPcpM2(o.qtyM2, 0)}${o.qtyUnits > 0 ? ` (${o.qtyUnits.toLocaleString('pt-BR')} un)` : ''}`}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {o.scheduledDate ? formatDateBR(o.scheduledDate) : o.scheduledDateRaw || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {isStretchZero
              ? 'Stretch zerado: marque a ciência acima para confirmar ou selecione a planilha correta.'
              : 'A gravação substitui a programação ativa no PCP e registra a carga no histórico.'}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!preview || isParsing || (isStretchZero && !acknowledgeZeroStretch)}
              onClick={handleConfirm}
              className={`px-4 py-2 rounded-lg disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                isStretchZero
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-[#005A7D] hover:bg-[#003E58]'
              }`}
            >
              {isStretchZero ? 'Gravar Somente Fita' : 'Confirmar e Gravar Programação'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
