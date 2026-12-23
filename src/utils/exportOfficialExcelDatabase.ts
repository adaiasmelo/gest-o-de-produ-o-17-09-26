import * as XLSX from 'xlsx';
import type {
  Collaborator,
  Employee,
  MaintenanceIssue,
  OperatorPenalty,
  ProductionEntry,
  QualityOccurrence,
  RibbonCuttingEntry,
  StockEntry,
  Vacation,
} from '../types';
import { getEremaStandardGoal } from './ribbonStandardGoals';
import {
  BonusIncidentRecord,
  buildExcelSyncDatasets,
  buildExcelWorkbook,
} from './excelSyncDataBuilder';

export interface OfficialExcelExportParams {
  scope: 'all' | 'year' | 'month';
  year?: string;
  month?: string; // YYYY-MM
  productionData: ProductionEntry[];
  ribbonEntries: RibbonCuttingEntry[];
  employees: Employee[];
  collaborators: Collaborator[];
  vacations: Vacation[];
  operatorPenalties: OperatorPenalty[];
  bonusIncidents?: BonusIncidentRecord[];
  qualityOccurrences: QualityOccurrence[];
  stockEntries: StockEntry[];
  maintenanceIssues: MaintenanceIssue[];
  goals: Record<string, number>;
  eremaGoals: Record<string, number>;
  ribbonGoals: Record<string, any>;
  extrusionWasteLimit: number;
  extrusionWasteLimits: Record<string, number>;
}

export function exportOfficialExcelDatabase(params: OfficialExcelExportParams): {
  filename: string;
  totalRows: number;
  sheetCount: number;
} {
  const datasets = buildExcelSyncDatasets({
    ...params,
    eremaDailyStandardGoal: getEremaStandardGoal(),
  });

  const wb = buildExcelWorkbook(datasets);
  const todayIso = datasets.generatedAt.slice(0, 10);
  const suffix =
    params.scope === 'month' && params.month
      ? params.month
      : params.scope === 'year' && params.year
        ? params.year
        : `Completa_${todayIso}`;
  const filename = `Gestao_Producao_Excel_Completo_${suffix}.xlsx`;

  XLSX.writeFile(wb, filename);

  return {
    filename,
    totalRows: datasets.totalRows,
    sheetCount: wb.SheetNames.length,
  };
}
