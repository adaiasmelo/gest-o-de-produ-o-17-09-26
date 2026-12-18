import React from 'react';
import { FlaskConical, Plus, Trash2, RotateCcw, CheckCircle2, X } from 'lucide-react';
import { ExtruderInsumoKey, ExtruderInsumoRow, ExtruderRecipeEntry } from '../types';

export const DEFAULT_EXTRUDER_INSUMOS: Array<{ tipo: ExtruderInsumoKey; label: string }> = [
  { tipo: 'buteno', label: 'BUTENO' },
  { tipo: 'hexeno', label: 'HEXENO' },
  { tipo: 'metaloceno', label: 'METALOCENO' },
  { tipo: 'agente_pega', label: 'AGENTE DE PEGA' },
  { tipo: 'reciclado', label: 'RECICLADO' },
  { tipo: 'dosadores', label: 'DOSADORES' },
];

export function createEmptyExtruderRecipe(index = 1): ExtruderRecipeEntry {
  return {
    id: `recipe-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: `Receita #${index}`,
    rows: DEFAULT_EXTRUDER_INSUMOS.map((item) => ({
      tipo: item.tipo,
      label: item.label,
      extA: '',
      extB: '',
      extC: '',
      extD: '',
      lote: '',
    })),
    tubeteCode: '',
  };
}

export function parseRecipePercent(val?: string | number): number {
  if (val === undefined || val === null || val === '') return 0;
  const cleaned = String(val).replace('%', '').replace(',', '.').trim();
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function hasExtruderRecipeData(recipe?: ExtruderRecipeEntry | null): boolean {
  if (!recipe) return false;
  if ((recipe.tubeteCode || '').trim().length > 0) return true;
  if (!Array.isArray(recipe.rows)) return false;
  return recipe.rows.some(
    (row) =>
      (row.extA || '').trim().length > 0 ||
      (row.extB || '').trim().length > 0 ||
      (row.extC || '').trim().length > 0 ||
      (row.extD || '').trim().length > 0 ||
      (row.lote || '').trim().length > 0
  );
}

export function normalizeExtruderRecipes(recipes?: ExtruderRecipeEntry[] | null): ExtruderRecipeEntry[] {
  if (!Array.isArray(recipes) || recipes.length === 0) {
    return [createEmptyExtruderRecipe(1)];
  }
  return recipes.map((recipe, idx) => {
    const existingByTipo = new Map<string, ExtruderInsumoRow>();
    if (Array.isArray(recipe.rows)) {
      recipe.rows.forEach((r) => {
        if (r && r.tipo) existingByTipo.set(r.tipo, r);
      });
    }
    const rows: ExtruderInsumoRow[] = DEFAULT_EXTRUDER_INSUMOS.map((def) => {
      const found =
        existingByTipo.get(def.tipo) ||
        (def.tipo === 'dosadores' ? existingByTipo.get('octeno') : undefined);
      return {
        tipo: def.tipo,
        label: def.label,
        extA: found?.extA !== undefined && found?.extA !== null ? String(found.extA) : '',
        extB: found?.extB !== undefined && found?.extB !== null ? String(found.extB) : '',
        extC: found?.extC !== undefined && found?.extC !== null ? String(found.extC) : '',
        extD: found?.extD !== undefined && found?.extD !== null ? String(found.extD) : '',
        lote: found?.lote !== undefined && found?.lote !== null ? String(found.lote) : '',
      };
    });
    return {
      id: recipe.id || `recipe-${idx + 1}-${Date.now()}`,
      label: recipe.label || `Receita #${idx + 1}`,
      rows,
      tubeteCode: recipe.tubeteCode || '',
    };
  });
}

export function sanitizeExtruderRecipesForSave(recipes: ExtruderRecipeEntry[]): ExtruderRecipeEntry[] | undefined {
  const filled = recipes
    .filter((r) => hasExtruderRecipeData(r))
    .map((r, idx) => ({
      id: r.id || `recipe-${idx + 1}-${Date.now()}`,
      label: `Receita #${idx + 1}`,
      rows: r.rows.map((row) => ({
        tipo: row.tipo,
        label: row.label,
        extA: (row.extA || '').trim(),
        extB: (row.extB || '').trim(),
        extC: (row.extC || '').trim(),
        extD: (row.extD || '').trim(),
        lote: (row.lote || '').trim().toUpperCase(),
      })),
      tubeteCode: (r.tubeteCode || '').trim().toUpperCase(),
    }));

  return filled.length > 0 ? filled : undefined;
}

export function calcRecipeTotals(recipe: ExtruderRecipeEntry) {
  let extA = 0;
  let extB = 0;
  let extC = 0;
  let extD = 0;
  (recipe.rows || []).forEach((row) => {
    extA += parseRecipePercent(row.extA);
    extB += parseRecipePercent(row.extB);
    extC += parseRecipePercent(row.extC);
    extD += parseRecipePercent(row.extD);
  });
  const total = extA + extB + extC + extD;
  return {
    extA: Number(extA.toFixed(2)),
    extB: Number(extB.toFixed(2)),
    extC: Number(extC.toFixed(2)),
    extD: Number(extD.toFixed(2)),
    total: Number(total.toFixed(2)),
  };
}

const formatPct = (val: number) =>
  val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

interface ExtruderRecipeSectionProps {
  recipes: ExtruderRecipeEntry[];
  onChange: (next: ExtruderRecipeEntry[]) => void;
  disabled?: boolean;
}

export const ExtruderRecipeSection: React.FC<ExtruderRecipeSectionProps> = ({
  recipes,
  onChange,
  disabled = false,
}) => {
  const handleAddRecipe = () => {
    const nextIdx = recipes.length + 1;
    onChange([...recipes, createEmptyExtruderRecipe(nextIdx)]);
  };

  const handleRemoveRecipe = (id: string) => {
    if (recipes.length <= 1) {
      onChange([createEmptyExtruderRecipe(1)]);
      return;
    }
    const filtered = recipes
      .filter((r) => r.id !== id)
      .map((r, i) => ({ ...r, label: `Receita #${i + 1}` }));
    onChange(filtered);
  };

  const handleClearRecipe = (id: string) => {
    onChange(
      recipes.map((r, idx) =>
        r.id === id
          ? {
              ...createEmptyExtruderRecipe(idx + 1),
              id: r.id,
            }
          : r
      )
    );
  };

  const handleUpdateCell = (
    recipeId: string,
    tipo: ExtruderInsumoKey,
    field: 'extA' | 'extB' | 'extC' | 'extD' | 'lote',
    rawValue: string
  ) => {
    let value = rawValue;
    if (field !== 'lote') {
      // Permite apenas dígitos, ponto e vírgula
      value = rawValue.replace(/[^0-9.,]/g, '');
    } else {
      value = rawValue.toUpperCase();
    }
    onChange(
      recipes.map((recipe) => {
        if (recipe.id !== recipeId) return recipe;
        return {
          ...recipe,
          rows: recipe.rows.map((row) => (row.tipo === tipo ? { ...row, [field]: value } : row)),
        };
      })
    );
  };

  const handleUpdateTubete = (recipeId: string, value: string) => {
    onChange(
      recipes.map((recipe) =>
        recipe.id === recipeId ? { ...recipe, tubeteCode: value.toUpperCase() } : recipe
      )
    );
  };

  const filledCount = recipes.filter((r) => hasExtruderRecipeData(r)).length;

  return (
    <div className="p-2.5 sm:p-3 bg-cyan-50/50 border border-cyan-200/90 rounded-xl space-y-2.5 shadow-2xs">
      {/* Cabeçalho da Seção */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-200/80 pb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-6 h-6 rounded-lg bg-cyan-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
            <FlaskConical size={13} />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-black text-cyan-900 uppercase tracking-widest">
                Receita / Consumo de Insumos (Extrusoras A · B · C · D)
              </span>
              <span className="text-[8.5px] font-black uppercase px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 border border-cyan-200">
                {recipes.length} {recipes.length === 1 ? 'Receita' : 'Receitas'}
                {filledCount > 0 ? ` • ${filledCount} preenchida${filledCount > 1 ? 's' : ''}` : ''}
              </span>
            </div>
            <p className="text-[8.5px] font-semibold text-slate-500 leading-tight">
              Informe as porcentagens (%) de consumo por extrusora, lote de cada insumo e código do tubete. Caso haja troca de receita no turno, clique em &ldquo;+ Nova Receita&rdquo;.
            </p>
          </div>
        </div>

        {!disabled && (
          <button
            type="button"
            onClick={handleAddRecipe}
            className="inline-flex items-center gap-1 text-[9px] font-black text-cyan-900 hover:text-white bg-cyan-100 hover:bg-cyan-600 border border-cyan-300 hover:border-cyan-700 uppercase px-2.5 py-1 rounded-lg shadow-2xs cursor-pointer transition-all active:scale-95"
            title="Adicionar outro card de receita (ex: troca de receita durante o turno)"
          >
            <Plus size={11} />
            <span>Nova Receita</span>
          </button>
        )}
      </div>

      {/* Lista de Cards de Receita */}
      <div className={`grid grid-cols-1 ${recipes.length > 1 ? '2xl:grid-cols-2' : ''} gap-2.5`}>
        {recipes.map((recipe, idx) => {
          const totals = calcRecipeTotals(recipe);
          const hasData = hasExtruderRecipeData(recipe);
          const isTotalExact = totals.total >= 99.5 && totals.total <= 100.5;

          return (
            <div
              key={recipe.id}
              className="bg-white border border-cyan-200/90 rounded-xl overflow-hidden shadow-2xs flex flex-col"
            >
              {/* Barra Superior do Card */}
              <div className="px-2.5 py-1.5 bg-gradient-to-r from-slate-800 to-cyan-950 text-white flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/40 text-cyan-100 text-[9px] font-black uppercase tracking-wider">
                    Insumos • Receita #{idx + 1}
                  </span>
                  {totals.total > 0 && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black uppercase border ${
                        isTotalExact
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                          : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                      }`}
                    >
                      {isTotalExact && <CheckCircle2 size={10} />}
                      Total: {formatPct(totals.total)}
                    </span>
                  )}
                </div>

                {!disabled && (
                  <div className="flex items-center gap-1">
                    {hasData && (
                      <button
                        type="button"
                        onClick={() => handleClearRecipe(recipe.id)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 text-[8.5px] font-bold uppercase cursor-pointer transition-colors"
                        title="Limpar campos desta receita"
                      >
                        <RotateCcw size={10} />
                        <span>Limpar</span>
                      </button>
                    )}
                    {recipes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRecipe(recipe.id)}
                        className="p-1 rounded bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white cursor-pointer transition-colors"
                        title={`Remover Receita #${idx + 1}`}
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Tabela de Insumos (Espelho fiel da Ficha de Apontamento) */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[9px] font-black uppercase text-slate-600 tracking-wider">
                      <th className="py-1.5 px-2.5 w-[135px] border-r border-slate-200">Tipo</th>
                      <th className="py-1.5 px-1.5 text-center w-[86px] border-r border-slate-200">Ext. A</th>
                      <th className="py-1.5 px-1.5 text-center w-[86px] border-r border-slate-200">Ext. B</th>
                      <th className="py-1.5 px-1.5 text-center w-[86px] border-r border-slate-200">Ext. C</th>
                      <th className="py-1.5 px-1.5 text-center w-[86px] border-r border-slate-200">Ext. D</th>
                      <th className="py-1.5 px-2.5">Lote</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 text-[11px]">
                    {recipe.rows.map((row) => (
                      <tr key={row.tipo} className="hover:bg-cyan-50/30 transition-colors">
                        <td className="py-1 px-2.5 font-black text-[10px] text-slate-700 bg-slate-50/70 border-r border-slate-200 whitespace-nowrap">
                          {row.label}
                        </td>
                        {(['extA', 'extB', 'extC', 'extD'] as const).map((extKey) => (
                          <td key={extKey} className="py-1 px-1 border-r border-slate-200">
                            <div className="relative flex items-center">
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={disabled}
                                value={row[extKey] || ''}
                                onChange={(e) => handleUpdateCell(recipe.id, row.tipo, extKey, e.target.value)}
                                placeholder="—"
                                className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-cyan-500 rounded-md pl-1.5 pr-4 py-0.5 text-[11px] font-bold text-slate-800 text-right outline-none h-7 transition-colors disabled:opacity-60"
                              />
                              <span className="absolute right-1.5 text-[9px] font-black text-slate-400 pointer-events-none">
                                %
                              </span>
                            </div>
                          </td>
                        ))}
                        <td className="py-1 px-1.5">
                          <input
                            type="text"
                            disabled={disabled}
                            value={row.lote || ''}
                            onChange={(e) => handleUpdateCell(recipe.id, row.tipo, 'lote', e.target.value)}
                            placeholder="Nº do Lote..."
                            className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-cyan-500 rounded-md px-2 py-0.5 text-[11px] font-mono font-bold text-slate-800 uppercase outline-none h-7 transition-colors disabled:opacity-60"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {/* Linha de Subtotais por Extrusora */}
                    <tr className="bg-slate-50 border-t border-slate-200 text-[9.5px] font-black text-slate-600">
                      <td className="py-1 px-2.5 uppercase border-r border-slate-200 text-slate-500">
                        Subtotal (%)
                      </td>
                      <td className="py-1 px-2 text-right border-r border-slate-200 text-cyan-800">
                        {totals.extA > 0 ? formatPct(totals.extA) : '—'}
                      </td>
                      <td className="py-1 px-2 text-right border-r border-slate-200 text-cyan-800">
                        {totals.extB > 0 ? formatPct(totals.extB) : '—'}
                      </td>
                      <td className="py-1 px-2 text-right border-r border-slate-200 text-cyan-800">
                        {totals.extC > 0 ? formatPct(totals.extC) : '—'}
                      </td>
                      <td className="py-1 px-2 text-right border-r border-slate-200 text-cyan-800">
                        {totals.extD > 0 ? formatPct(totals.extD) : '—'}
                      </td>
                      <td className="py-1 px-2.5 text-right">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                            totals.total === 0
                              ? 'text-slate-400'
                              : isTotalExact
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                          }`}
                        >
                          Soma A+B+C+D: {formatPct(totals.total)}
                        </span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Linha Inferior: Código do TUBETE */}
              <div className="px-2.5 py-2 bg-slate-50/90 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
                <label className="text-[9.5px] font-black text-slate-700 uppercase tracking-wider shrink-0">
                  Código do TUBETE:
                </label>
                <input
                  type="text"
                  disabled={disabled}
                  value={recipe.tubeteCode || ''}
                  onChange={(e) => handleUpdateTubete(recipe.id, e.target.value)}
                  placeholder="Ex: TUBO KRAFT = 3041"
                  className="flex-1 bg-white border border-slate-300 focus:border-cyan-500 rounded-lg px-2.5 py-1 text-xs font-mono font-bold text-slate-800 uppercase outline-none h-7 transition-colors disabled:opacity-60"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface ExtruderRecipePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  recipes?: ExtruderRecipeEntry[];
}

export const ExtruderRecipePreviewModal: React.FC<ExtruderRecipePreviewModalProps> = ({
  isOpen,
  onClose,
  title = 'Receita / Consumo de Insumos',
  subtitle,
  recipes = [],
}) => {
  if (!isOpen || !recipes || recipes.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-gradient-to-r from-cyan-700 to-teal-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FlaskConical size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black uppercase tracking-wide truncate">{title}</h3>
              {subtitle && <p className="text-[11px] text-cyan-100 font-semibold truncate">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {recipes.map((recipe, idx) => {
            const totals = calcRecipeTotals(recipe);
            return (
              <div
                key={recipe.id || idx}
                className="rounded-xl border border-slate-200 overflow-hidden bg-white shadow-2xs"
              >
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase text-slate-800">
                    {recipe.label || `Receita #${idx + 1}`}
                  </span>
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200">
                    Soma A+B+C+D: {formatPct(totals.total)}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-100/80 text-[10px] font-black text-slate-600 uppercase border-b border-slate-200">
                        <th className="py-1.5 px-3 text-left border-r border-slate-200">TIPO</th>
                        <th className="py-1.5 px-2.5 text-right border-r border-slate-200">Ext. A</th>
                        <th className="py-1.5 px-2.5 text-right border-r border-slate-200">Ext. B</th>
                        <th className="py-1.5 px-2.5 text-right border-r border-slate-200">Ext. C</th>
                        <th className="py-1.5 px-2.5 text-right border-r border-slate-200">Ext. D</th>
                        <th className="py-1.5 px-3 text-left">Lote</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(recipe.rows || []).map((row) => (
                        <tr key={row.tipo} className="hover:bg-slate-50/70">
                          <td className="py-1.5 px-3 font-black text-slate-700 border-r border-slate-200">
                            {row.tipo === 'octeno' || row.label === 'OCTENO' ? 'DOSADORES' : row.label}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-800 border-r border-slate-200">
                            {row.extA ? `${row.extA}%` : '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-800 border-r border-slate-200">
                            {row.extB ? `${row.extB}%` : '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-800 border-r border-slate-200">
                            {row.extC ? `${row.extC}%` : '—'}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-800 border-r border-slate-200">
                            {row.extD ? `${row.extD}%` : '—'}
                          </td>
                          <td className="py-1.5 px-3 font-mono font-bold text-slate-700">
                            {row.lote || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-cyan-50/70 border-t border-slate-200 text-[11px] font-black text-cyan-900">
                        <td className="py-1.5 px-3 uppercase border-r border-slate-200">Total</td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-200">
                          {totals.extA > 0 ? formatPct(totals.extA) : '—'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-200">
                          {totals.extB > 0 ? formatPct(totals.extB) : '—'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-200">
                          {totals.extC > 0 ? formatPct(totals.extC) : '—'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right border-r border-slate-200">
                          {totals.extD > 0 ? formatPct(totals.extD) : '—'}
                        </td>
                        <td className="py-1.5 px-3 text-slate-700 font-bold">
                          {recipe.tubeteCode ? `Tubete: ${recipe.tubeteCode}` : '—'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-black uppercase cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExtruderRecipeSection;

