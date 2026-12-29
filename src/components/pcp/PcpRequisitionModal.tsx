import React, { useMemo, useState } from 'react';
import { Printer, X, FileText, CheckCircle2 } from 'lucide-react';
import {
  PcpPlanningComputation,
  PcpRequisitionRecord,
  PcpRequisitionResinLine,
} from '../../types/pcpPlanning';
import {
  formatPcpKg,
  formatPcpM2,
  formatPcpNumber,
  getNextRequisitionNumber,
} from '../../utils/pcpPlanningCalculations';
import { formatDateBR, getLocalIsoDate } from '../../utils/stockManagementCalculations';

interface PcpRequisitionModalProps {
  open: boolean;
  mode: 'generate' | 'view';
  existingRequisition?: PcpRequisitionRecord | null;
  computation: PcpPlanningComputation;
  existingHistory: PcpRequisitionRecord[];
  defaultRequester: string;
  sourceFileName?: string | null;
  sourceFileDate?: string | null;
  jumboAvgM2: number;
  systemName?: string;
  systemLogo?: string | null;
  onClose: () => void;
  onSaveRequisition: (record: PcpRequisitionRecord) => void;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildRequisitionPrintHtml(
  record: PcpRequisitionRecord,
  systemName: string,
  systemLogo?: string | null
): string {
  const resinRowsHtml = record.resinLines
    .map((line) => {
      const originsHtml =
        line.breakdownByOrigin.length > 0
          ? line.breakdownByOrigin
              .map(
                (o) =>
                  `<div style="font-size:10px;color:#475569;margin-top:2px;">${escapeHtml(o.code)} · ${escapeHtml(
                    o.origin
                  )} — Matriz: ${formatPcpKg(o.matrizKg, 0)} | Galpão: ${formatPcpKg(o.galpaoKg, 0)}</div>`
              )
              .join('')
          : '';
      return `
        <tr>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;vertical-align:top;">
            <div style="font-weight:700;color:#0f172a;">${escapeHtml(line.groupLabel)}</div>
            ${originsHtml}
          </td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;font-family:monospace;font-size:11px;vertical-align:top;">
            ${escapeHtml(line.code || '—')}
          </td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;vertical-align:top;">
            ${formatPcpKg(line.necessityKg, 1)}
          </td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;vertical-align:top;">
            ${formatPcpKg(line.matrizStockKg, 1)}
          </td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#475569;vertical-align:top;">
            ${formatPcpKg(line.galpaoStockKg, 1)}
          </td>
          <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;color:${
            line.orderKg > 0 ? '#003E58' : '#047857'
          };background:${line.orderKg > 0 ? '#f0f9ff' : '#ecfdf5'};vertical-align:top;">
            ${
              line.orderKg > 0
                ? formatPcpKg(line.orderKg, 1)
                : `0 kg${line.coverageDays !== null ? ` (cobre ${formatPcpNumber(line.coverageDays, 1)}d)` : ''}`
            }
          </td>
        </tr>
      `;
    })
    .join('');

  const totalOrderKg = record.resinLines.reduce((s, l) => s + l.orderKg, 0);
  const fita = record.fitaSummary;
  const fitaBreakdownHtml =
    fita.jumboItems.length > 0
      ? fita.jumboItems
          .map(
            (j) =>
              `<div style="font-size:10px;color:#475569;margin-top:2px;">${escapeHtml(j.code)} · ${escapeHtml(
                j.name
              )} — Matriz: ${formatPcpM2(j.matrizM2, 0)} | Galpão: ${formatPcpM2(j.galpaoM2, 0)}</div>`
          )
          .join('')
      : '';

  const logoHtml = systemLogo
    ? `<img src="${escapeHtml(systemLogo)}" alt="Logo" style="max-height:40px;max-width:140px;object-fit:contain;" />`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Requisição ${escapeHtml(record.number)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 0; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #003E58;padding-bottom:12px;margin-bottom:16px;">
    <div style="display:flex;align-items:center;gap:12px;">
      ${logoHtml}
      <div>
        <div style="font-size:15px;font-weight:800;color:#003E58;letter-spacing:0.3px;">REQUISIÇÃO DE MATERIAL — PCP → LOGÍSTICA</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(systemName)}</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-family:monospace;font-size:14px;font-weight:800;color:#003E58;">${escapeHtml(record.number)}</div>
      <div style="font-size:11px;color:#475569;margin-top:2px;">Emissão: ${escapeHtml(formatDateBR(record.referenceDate))}</div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px;background:#f8fafc;border:1px solid #cbd5e1;padding:10px;border-radius:4px;">
    <div>
      <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700;">Período de Cobertura</div>
      <div style="font-size:13px;font-weight:700;margin-top:2px;">${record.coverageDays} dia(s)</div>
    </div>
    <div>
      <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700;">Solicitante</div>
      <div style="font-size:13px;font-weight:700;margin-top:2px;">${escapeHtml(record.requester)}</div>
    </div>
    <div>
      <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700;">Saldo Extrusão no Período</div>
      <div style="font-size:12px;font-weight:700;font-family:monospace;margin-top:2px;">${formatPcpKg(record.extrusionTotals.totalRemainingKg, 0)} (ATX ${formatPcpKg(record.extrusionTotals.atxRemainingKg, 0)} · LC ${formatPcpKg(record.extrusionTotals.lcRemainingKg, 0)})</div>
    </div>
    <div>
      <div style="font-size:10px;text-transform:uppercase;color:#64748b;font-weight:700;">Base PCP</div>
      <div style="font-size:11px;font-weight:600;margin-top:2px;">${escapeHtml(record.sourceFileName || 'Programação ativa')}${record.sourceFileDate ? ` (${formatDateBR(record.sourceFileDate)})` : ''}</div>
    </div>
  </div>

  <div style="font-size:12px;font-weight:800;color:#003E58;text-transform:uppercase;margin-bottom:6px;">
    1. Extrusão — Resinas e Aditivos (Nacional × Importado discriminados)
  </div>
  <table style="margin-bottom:18px;">
    <thead>
      <tr style="background:#f1f5f9;font-size:10px;text-transform:uppercase;color:#334155;">
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:left;">Material / Composição Estoque</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:left;">Código(s)</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Necessidade</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Estoque Matriz</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Ref. Galpão DEP:401</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Qtd. a Pedir</th>
      </tr>
    </thead>
    <tbody>
      ${resinRowsHtml}
      <tr style="background:#f8fafc;font-weight:700;">
        <td colspan="5" style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;">TOTAL RESINAS A PEDIR À LOGÍSTICA</td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#003E58;">${formatPcpKg(totalOrderKg, 1)}</td>
      </tr>
    </tbody>
  </table>

  <div style="font-size:12px;font-weight:800;color:#003E58;text-transform:uppercase;margin-bottom:6px;">
    2. Corte de Fita PP — Jumbos (Slitting de Jumbo · Sem cálculo de resina)
  </div>
  <table style="margin-bottom:18px;">
    <thead>
      <tr style="background:#f1f5f9;font-size:10px;text-transform:uppercase;color:#334155;">
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:left;">Item / Estoque de Jumbos</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Necessidade (m²)</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Matriz (m²)</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Ref. Galpão (m²)</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Pedido (m²)</th>
        <th style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">Jumbos Est.</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;vertical-align:top;">
          <div style="font-weight:700;">Jumbo para Corte de Fita PP (base ${formatPcpNumber(fita.jumboAvgM2, 1)} m²/jumbo)</div>
          ${fitaBreakdownHtml}
        </td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;vertical-align:top;">${formatPcpM2(fita.necessityM2, 0)}</td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;vertical-align:top;">${formatPcpM2(fita.matrizStockM2, 0)}</td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#475569;vertical-align:top;">${formatPcpM2(fita.galpaoStockM2, 0)}</td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;color:${
          fita.orderM2 > 0 ? '#003E58' : '#047857'
        };background:${fita.orderM2 > 0 ? '#f0f9ff' : '#ecfdf5'};vertical-align:top;">
          ${
            fita.orderM2 > 0
              ? formatPcpM2(fita.orderM2, 0)
              : `0 m²${fita.coverageDays !== null ? ` (${formatPcpNumber(fita.coverageDays, 1)}d)` : ''}`
          }
        </td>
        <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;vertical-align:top;">
          ${fita.orderJumbos > 0 ? `${formatPcpNumber(fita.orderJumbos, 2)} (${Math.ceil(fita.orderJumbos)} un)` : '0'}
        </td>
      </tr>
    </tbody>
  </table>

  ${
    record.notes
      ? `<div style="border:1px solid #cbd5e1;padding:10px;border-radius:4px;margin-bottom:24px;background:#ffffff;">
          <div style="font-size:10px;text-transform:uppercase;font-weight:700;color:#64748b;margin-bottom:4px;">Observações</div>
          <div style="font-size:11px;white-space:pre-wrap;color:#1e293b;">${escapeHtml(record.notes)}</div>
        </div>`
      : '<div style="height:24px;"></div>'
  }

  <div style="display:grid;grid-template-columns:1fr 1fr;gap:48px;margin-top:42px;page-break-inside:avoid;">
    <div style="text-align:center;">
      <div style="border-top:1px solid #334155;padding-top:6px;font-weight:700;font-size:11px;">Solicitante (PCP)</div>
      <div style="font-size:10px;color:#64748b;margin-top:2px;">${escapeHtml(record.requester)} · Data: ____/____/______</div>
    </div>
    <div style="text-align:center;">
      <div style="border-top:1px solid #334155;padding-top:6px;font-weight:700;font-size:11px;">Logística (Recebimento / Separação)</div>
      <div style="font-size:10px;color:#64748b;margin-top:2px;">Assinatura / Matrícula · Data: ____/____/______</div>
    </div>
  </div>
</body>
</html>`;
}

function printHtmlViaHiddenIframe(html: string): void {
  if (typeof document === 'undefined') return;
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1000);
  };

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  setTimeout(triggerPrint, 250);
}

export const PcpRequisitionModal: React.FC<PcpRequisitionModalProps> = ({
  open,
  mode,
  existingRequisition,
  computation,
  existingHistory,
  defaultRequester,
  sourceFileName,
  sourceFileDate,
  jumboAvgM2,
  systemName = 'Gestão Industrial',
  systemLogo,
  onClose,
  onSaveRequisition,
}) => {
  const [requester, setRequester] = useState<string>(defaultRequester || 'PCP');
  const [referenceDate, setReferenceDate] = useState<string>(getLocalIsoDate());
  const [notes, setNotes] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const nextNum = useMemo(
    () => getNextRequisitionNumber(existingHistory, referenceDate),
    [existingHistory, referenceDate]
  );

  const draftRecord: PcpRequisitionRecord = useMemo(() => {
    if (mode === 'view' && existingRequisition) {
      return existingRequisition;
    }

    const resinLines: PcpRequisitionResinLine[] = computation.resinRows.map((row) => ({
      groupKey: row.groupKey,
      groupLabel: row.groupLabel,
      code: row.origins.map((o) => o.code).join(' / ') || '—',
      originNote: row.origins.map((o) => `${o.origin}: ${o.code}`).join(' · '),
      necessityKg: row.totalNecessityKg,
      matrizStockKg: row.matrizTotalKg,
      galpaoStockKg: row.galpaoTotalKg,
      orderKg: row.orderKg,
      coverageDays: row.matrizCoverageDays,
      breakdownByOrigin: row.origins.map((o) => ({
        code: o.code,
        name: o.name,
        origin: o.origin,
        matrizKg: o.matrizKg,
        galpaoKg: o.galpaoKg,
      })),
    }));

    return {
      id: `req-${Date.now()}-${nextNum.sequence}`,
      number: nextNum.number,
      sequence: nextNum.sequence,
      year: nextNum.year,
      createdAt: new Date().toISOString(),
      referenceDate,
      coverageDays: computation.coverageDays,
      requester: requester.trim() || defaultRequester || 'PCP',
      notes: notes.trim() || undefined,
      sourceFileName: sourceFileName || undefined,
      sourceFileDate: sourceFileDate || undefined,
      extrusionTotals: {
        opsCount: computation.periodTotals.extrusionOpsCount,
        atxRemainingKg: computation.periodTotals.atxRemainingKg,
        lcRemainingKg: computation.periodTotals.lcRemainingKg,
        otherRemainingKg: computation.periodTotals.otherRemainingKg,
        totalRemainingKg: computation.periodTotals.totalExtrusionRemainingKg,
      },
      resinLines,
      fitaSummary: {
        necessityM2: computation.fitaSummary.totalRemainingM2InPeriod,
        matrizStockM2: computation.fitaSummary.matrizTotalM2,
        galpaoStockM2: computation.fitaSummary.galpaoTotalM2,
        orderM2: computation.fitaSummary.orderM2,
        orderJumbos: computation.fitaSummary.orderJumbos,
        jumboAvgM2,
        coverageDays: computation.fitaSummary.matrizCoverageDays,
        jumboItems: computation.fitaSummary.jumboItems.map((j) => ({
          code: j.code,
          name: j.name,
          matrizM2: j.matrizM2,
          galpaoM2: j.galpaoM2,
        })),
      },
    };
  }, [
    mode,
    existingRequisition,
    computation,
    nextNum,
    referenceDate,
    requester,
    defaultRequester,
    notes,
    sourceFileName,
    sourceFileDate,
    jumboAvgM2,
  ]);

  if (!open) return null;

  const totalOrderResinsKg = draftRecord.resinLines.reduce((s, l) => s + l.orderKg, 0);

  const handleSaveAndPrint = (shouldPrint: boolean) => {
    if (mode === 'generate') {
      onSaveRequisition(draftRecord);
      setSavedNotice(`Requisição ${draftRecord.number} gravada no histórico.`);
    }
    if (shouldPrint) {
      const html = buildRequisitionPrintHtml(draftRecord, systemName, systemLogo);
      printHtmlViaHiddenIframe(html);
    }
    if (mode === 'generate' && !shouldPrint) {
      setTimeout(() => {
        setSavedNotice(null);
        onClose();
      }, 450);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#003E58] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-white/15 text-[#C5F028] shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold tracking-tight truncate">
                {mode === 'generate'
                  ? `Gerar Requisição à Logística — ${draftRecord.number}`
                  : `Requisição ${draftRecord.number}`}
              </h2>
              <p className="text-xs text-cyan-100/90">
                Layout pronto para impressão ou salvar em PDF · Cobertura de {draftRecord.coverageDays} dia(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setSavedNotice(null);
              onClose();
            }}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5 bg-slate-50/50">
          {savedNotice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* Form inputs in generate mode */}
          {mode === 'generate' && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Data da Requisição
                </label>
                <input
                  type="date"
                  value={referenceDate}
                  onChange={(e) => setReferenceDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Solicitante (PCP)
                </label>
                <input
                  type="text"
                  value={requester}
                  onChange={(e) => setRequester(e.target.value)}
                  placeholder="Nome do responsável"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1">
                  Observações para Logística (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Prioridade para Cast 1 turno B"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:border-[#005A7D]"
                />
              </div>
            </div>
          )}

          {/* Printable Document Preview Sheet */}
          <div className="bg-white border border-slate-300 rounded-lg p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#003E58] pb-4">
              <div>
                <p className="text-sm font-black uppercase tracking-wide text-[#003E58]">
                  Requisição de Material — PCP → Logística
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {systemName} · Cobertura: <strong>{draftRecord.coverageDays} dia(s)</strong> · Emissão:{' '}
                  <strong className="font-mono">{formatDateBR(draftRecord.referenceDate)}</strong>
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-black font-mono text-[#003E58]">{draftRecord.number}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Solicitante: {draftRecord.requester}
                </p>
              </div>
            </div>

            {/* Extrusion Table */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#003E58]">
                  1. Extrusão — Resinas e Aditivos
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  Saldo período: {formatPcpKg(draftRecord.extrusionTotals.totalRemainingKg, 0)} (ATX{' '}
                  {formatPcpKg(draftRecord.extrusionTotals.atxRemainingKg, 0)} · LC{' '}
                  {formatPcpKg(draftRecord.extrusionTotals.lcRemainingKg, 0)})
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      <th className="py-2 px-3">Material</th>
                      <th className="py-2 px-3">Código(s)</th>
                      <th className="py-2 px-3 text-right">Necessidade</th>
                      <th className="py-2 px-3 text-right">Estoque Matriz</th>
                      <th className="py-2 px-3 text-right">Ref. Galpão</th>
                      <th className="py-2 px-3 text-right">Qtd. a Pedir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {draftRecord.resinLines.map((line) => (
                      <tr key={line.groupKey}>
                        <td className="py-2.5 px-3 align-top">
                          <p className="font-bold text-slate-900">{line.groupLabel}</p>
                          {line.breakdownByOrigin.map((o) => (
                            <p key={o.code} className="text-[11px] text-slate-500 font-mono mt-0.5">
                              {o.code} ({o.origin}) · Matriz {formatPcpKg(o.matrizKg, 0)} · Galpão{' '}
                              {formatPcpKg(o.galpaoKg, 0)}
                            </p>
                          ))}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 align-top">
                          {line.code}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 align-top">
                          {formatPcpKg(line.necessityKg, 1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 align-top">
                          {formatPcpKg(line.matrizStockKg, 1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 align-top">
                          {formatPcpKg(line.galpaoStockKg, 1)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold align-top ${
                            line.orderKg > 0 ? 'text-[#003E58] bg-sky-50/60' : 'text-emerald-700 bg-emerald-50/50'
                          }`}
                        >
                          {line.orderKg > 0
                            ? formatPcpKg(line.orderKg, 1)
                            : `0 kg${line.coverageDays !== null ? ` (${formatPcpNumber(line.coverageDays, 1)}d)` : ''}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-300 font-bold">
                      <td colSpan={5} className="py-2 px-3 text-right text-slate-700 uppercase text-[11px]">
                        Total Resinas a Pedir
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#003E58]">
                        {formatPcpKg(totalOrderResinsKg, 1)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Fita PP Section */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#003E58]">
                  2. Corte de Fita PP — Jumbos (Sem cálculo de resina)
                </h3>
                <span className="text-[11px] text-slate-500 font-mono">
                  Base: {formatPcpNumber(draftRecord.fitaSummary.jumboAvgM2, 1)} m²/jumbo
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-right">Necessidade (m²)</th>
                      <th className="py-2 px-3 text-right">Matriz (m²)</th>
                      <th className="py-2 px-3 text-right">Ref. Galpão (m²)</th>
                      <th className="py-2 px-3 text-right">Pedido (m²)</th>
                      <th className="py-2 px-3 text-right">Jumbos Est.</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        Jumbo Fita Adesiva (Slitting)
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatPcpM2(draftRecord.fitaSummary.necessityM2, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatPcpM2(draftRecord.fitaSummary.matrizStockM2, 0)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {formatPcpM2(draftRecord.fitaSummary.galpaoStockM2, 0)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                          draftRecord.fitaSummary.orderM2 > 0
                            ? 'text-[#003E58] bg-sky-50/60'
                            : 'text-emerald-700 bg-emerald-50/50'
                        }`}
                      >
                        {draftRecord.fitaSummary.orderM2 > 0
                          ? formatPcpM2(draftRecord.fitaSummary.orderM2, 0)
                          : '0 m²'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                        {draftRecord.fitaSummary.orderJumbos > 0
                          ? `${formatPcpNumber(draftRecord.fitaSummary.orderJumbos, 2)} (${Math.ceil(
                              draftRecord.fitaSummary.orderJumbos
                            )} un)`
                          : '0'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {draftRecord.notes && (
              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-bold uppercase text-[10px] text-slate-500 block mb-0.5">
                  Observações
                </span>
                {draftRecord.notes}
              </div>
            )}

            {/* Signature lines preview */}
            <div className="grid grid-cols-2 gap-10 pt-6">
              <div className="text-center">
                <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-800">
                  Solicitante (PCP)
                </div>
                <p className="text-[11px] text-slate-500">{draftRecord.requester}</p>
              </div>
              <div className="text-center">
                <div className="border-t border-slate-400 pt-1.5 text-xs font-semibold text-slate-800">
                  Logística (Recebimento / Separação)
                </div>
                <p className="text-[11px] text-slate-500">Assinatura / Matrícula</p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-xs text-slate-500">
            {mode === 'generate'
              ? 'Ao salvar, a requisição recebe numeração sequencial e fica arquivada no histórico.'
              : `Emitida em ${formatDateBR(draftRecord.referenceDate)} por ${draftRecord.requester}.`}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSavedNotice(null);
                onClose();
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Fechar
            </button>
            {mode === 'generate' && (
              <button
                type="button"
                onClick={() => handleSaveAndPrint(false)}
                className="px-4 py-2 rounded-lg border border-[#005A7D] text-[#005A7D] hover:bg-cyan-50 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
              >
                Apenas Salvar
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSaveAndPrint(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#005A7D] hover:bg-[#003E58] text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Printer size={14} />
              <span>{mode === 'generate' ? 'Salvar e Imprimir / PDF' : 'Imprimir / Salvar PDF'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
