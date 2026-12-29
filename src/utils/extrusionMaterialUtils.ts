import { ProductionEntry } from '../types';

export const EXTRUSION_THICKNESS_PRESETS = [17, 19, 23, 25, 30, 40] as const;

/**
 * Normaliza o valor de espessura em micra.
 * Retorna `undefined` quando vazio, zero ou inválido (preservando lançamentos antigos sem espessura).
 */
export function normalizeThicknessValue(value?: number | string | null): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const raw = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
  if (!Number.isFinite(raw) || raw <= 0) return undefined;
  return Number(raw.toFixed(2));
}

/**
 * Formata tipo de material junto com a espessura em micra (ex.: "ATX 30", "LC3 25").
 * Lançamentos antigos sem espessura (undefined ou 0) exibem somente o tipo de material, sem erro.
 */
export function formatMaterialWithThickness(
  materialType?: string | null,
  thickness?: number | string | null
): string {
  const baseType = String(materialType || '').trim();
  const normalizedThickness = normalizeThicknessValue(thickness);
  if (!baseType) {
    return normalizedThickness !== undefined ? `${normalizedThickness} µm` : '';
  }
  if (normalizedThickness === undefined) {
    return baseType;
  }
  const thicknessStr = Number.isInteger(normalizedThickness)
    ? String(normalizedThickness)
    : normalizedThickness.toString().replace('.', ',');
  return `${baseType} ${thicknessStr}`;
}

/**
 * Gera o rótulo resumido de material + espessura de um apontamento de extrusão.
 * Suporta múltiplos itens em `entry.materials` e fallback seguro para lançamentos antigos sem espessura.
 */
export function formatEntryMaterialSummary(
  entry?: Partial<Pick<ProductionEntry, 'materialType' | 'thickness' | 'materials' | 'machine'>> | null
): string {
  if (!entry) return '';

  const entryThickness = normalizeThicknessValue(entry.thickness);
  const mats = Array.isArray(entry.materials) ? entry.materials : [];

  if (mats.length > 0) {
    const labels: string[] = [];
    for (const m of mats) {
      if (!m || !m.materialType) continue;
      const itemThickness =
        normalizeThicknessValue(m.thickness) ??
        (mats.length === 1 ? entryThickness : undefined);
      const formatted = formatMaterialWithThickness(m.materialType, itemThickness);
      if (formatted && !labels.includes(formatted)) {
        labels.push(formatted);
      }
    }
    if (labels.length > 0) {
      return labels.join(', ');
    }
  }

  return formatMaterialWithThickness(entry.materialType, entryThickness);
}
