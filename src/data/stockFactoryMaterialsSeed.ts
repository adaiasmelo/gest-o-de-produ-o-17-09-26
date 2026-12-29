import { ExtruderInsumoKey } from '../types';
import {
  StockMaterial,
  StockMaterialLot,
  StockMaterialRole,
  StockMovementEntry,
  StockConsumptionComplement,
  StockOutputComplement,
  StockDailyClosing,
  StockDailyClosingMaterialLine,
} from '../types/stockManagement';

/**
 * Cadastro oficial de dezembro da fábrica (cadastro-dezembro.csv — 156 itens):
 * - Insumos: 116
 * - Matéria-prima: 18
 * - Produto acabado: 22
 * Códigos, descrições e categorias mantidos EXATAMENTE como no arquivo original.
 * Nenhuma quantidade do arquivo é importada (saldos vêm exclusivamente dos lançamentos do sistema).
 */
const FACTORY_MATERIALS_CSV = `categoria,codigo,descricao
Insumos,40.10.10.10.0896,"ARRUELA 76,65 X 2,2 X 45 45X100 FITAS ECOMM PREMIUM MANAUS"
Insumos,40.10.10.10.0794,"ARRUELA 76,65 X 5.0 X 48 LUARI 48X1200"
Insumos,40.10.10.10.0843,"ARRUELA 2.2 X 47,5 PROTEX MANAUS"
Insumos,40.10.10.10.0808,ARRUELA 2.2 X 45  MIPEL / VAL.: JAN/29
Insumos,40.10.10.10.0898,ARRUELA 2.2 X 45  DILETAPE / VAL.: JAN/29
Insumos,40.10.10.10.0899,ARRUELA 2.2 X 45  EMBATECK / VAL.: JAN/29
Insumos,40.10.10.10.0856,ARRUELA 2.2 X 45 AMAZONIA
Insumos,40.10.10.10.0897,"ARRUELA 76,65 X 2,2 X 47,5 48X100 GUARAÇAI MANAUS"
Insumos,40.10.10.10.0488,"ARRUELA 76,65 X 2,2 X 47,5 WG EMBALAGEM - MANAUS"
Insumos,40.10.10.10.0901,"ARRUELA 76,65 X 2,2 X 47,5 48X100 EMBATECH CNPJ AZUL MANAUS"
Insumos,40.10.10.10.0792,"ARRUELA  076,65 X 47,5 X 2,2 LUPATINI"
Insumos,40.10.10.10.0748,"ARRUELA 76,65 x 45 x 2,2 GA ADESIVOS"
Insumos,40.10.10.10.0836,"ARRUELA  076,65 X 47,5 X 2,2 48XEMBALAMAIS"
Insumos,40.10.10.10.0451,"ARRUELA 2.4 X 47,5  MIPEL / VAL.: JAN/29"
Insumos,40.10.10.10.0853,"ARRUELA 2.4 X 47,5  SCHMIT / VAL.: JUL/28"
Insumos,40.10.10.10.0838,"ARRUELA 2.4 X 47,5  MOONPACK -JAN/29"
Insumos,40.10.10.10.0496,"ARRUELA 2.2 X 47,5  CODITAPE - sem data"
Insumos,40.10.10.10.0846,ARRUELA 2.2 X 47 BLUFITAS     - JUL/29
Insumos,40.10.10.10.0871,"ARRUELA 2.2 X 47,5 M3 SUPRIMENTOS - JAN/29"
Insumos,40.10.10.10.0852,"ARRUELA 2.2 X 47,5 DELAPEL - JAN/29"
Insumos,40.10.10.10.0749,"ARRUELA 2.2 X 47,5 PLASFORMULA - JAN/29"
Insumos,40.10.10.10.0883,ARRUELA 2.2 X 45 FACOL - JAN/29
Insumos,40.10.10.10.0743,"ARRUELA 2.2 X 47,5 G.A ADESIVO - JAN/36"
Insumos,40.10.10.10.0867,"ARRUELA 2.2 X 47,5 BIG PACK  - JAN/29"
Insumos,40.10.10.10.0450,ARRUELA 2.2 X 45 - FITAMA - JAN/29
Insumos,40.10.10.10.0800,"ARRUELA 2.2 X 47,5 PLASTIM - JAN/29"
Insumos,40.10.10.10.0870,"ARRUELA 2.2 X 47,5 JAE- JAN/29"
Insumos,40.10.10.10.0874,ARRUELA 2.2 X 47 - MILPACK  - JAN/32   A45AC
Insumos,40.10.10.10.0872,ARRUELA 2.2 X 45 - SKLA- JAN/29
Insumos,40.10.10.10.0884,"ARRUELA 2.2 X 47,5 - SKLA- JAN/29"
Insumos,40.10.10.10.0840,ARRUELA 2.2 X 45 - REPACK - JAN/29
Insumos,40.10.10.10.0881,"ARRUELA 76,65 X 2,2 X 47,5 DDE PACK"
Insumos,40.10.10.10.0802,"ARRUELA 2.2 X 47,5 KOHLER - JAN/29"
Insumos,40.10.10.10.0793,ARRUELA 2.2 X 45 LUARI - JAN/29
Insumos,40.10.10.10.0879,"ARRUELA 2.2 X 47,5 BC - JAN/29"
Insumos,40.10.10.10.0773,"ARRUELA 2.2 X 47,5 LUARI - JAN/29"
Insumos,40.10.10.10.0621,"ARRUELA 2.2 X 47,5 MAGIPACK - JAN/29"
Insumos,40.10.10.10.0835,"ARRUELA 2.2 X 47,5 PACKPAR - JAN/29"
Insumos,40.10.10.10.0863,"ARRUELA 2.2 X 47,5 HLM DISTRIBUIDORA - JAN/29"
Insumos,40.10.10.10.0766,"ARRUELA 2.2 X 47,5 AGAPEL - JAN/29"
Insumos,40.10.10.10.0885,"ARRUELA 2.2 X 47,5  TOTALPACK    JAN/29"
Insumos,40.10.10.10.0744,"ARRUELA 2.2 X 47,5  BOLINHA"
Insumos,40.10.10.10.0892,"ARRUELA 2.2 X 47,5 COEX"
Insumos,40.10.10.10.0804,ARRUELA 2.2 X 45 MAGIPACK
Insumos,40.10.10.10.0891,"ARRUELA 2.2 X 47,5 ROYAL PLAST"
Insumos,40.10.10.10.0772,"ARRUELA 2.2 X 47,5 PIRES"
Insumos,40.10.10.10.0890,"ARRUELA 2.2 X 47,5 NICPACK"
Insumos,40.10.10.10.0862,ARRUELA 2.2 X 45 PROVISÃO
Insumos,40.10.10.10.0859,"ARRUELA 2.2 X 47,5 FITAX"
Insumos,40.10.10.10.0893,"ARRUELA 2.2 X 47,5 PLASFIT"
Insumos,40.10.10.10.0894,"ARRUELA 2.2 X 47,5 BBP MANAUS"
Insumos,40.10.10.10.0857,"ARRUELA 2.2 X 47,5 VESI MANAUS"
Insumos,40.10.10.10.0716,"ARRUELA 2.2 X 47,5 ACEFRAN"
Insumos,40.10.10.10.0755,"ARRUELA 2.4 X 47,5  AMAFORTE/"
Insumos,40.10.10.10.0875,ARRUELA 2.2 X 45 T2M -
Insumos,40.10.10.10.0645,"ARRUELA 2.4 X 47,5  MANAUS SEM LOGO"
Insumos,40.10.10.10.0727,"ARRUELA 76,65 X 2,2 X 44,8 X MANAUS S/LOGO"
Insumos,40.10.10.10.0758,"ARRUELA 2.2x 47,5  AMAFORTE"
Insumos,40.10.10.10.0797,"ARRUELA 2.2 X 44,5  SULPACK"
Insumos,40.10.10.10.0767,"ARRUELA 2.2 X 47,5  AGAPEL    48X40"
Insumos,40.10.10.10.0740,"ARRUELA 2.2 X 47,5 OPOLO"
Insumos,40.10.10.10.0822,"ARRUELA 2.2 X 47,5 AGNUS"
Insumos,40.10.10.10.0888,"ARRUELA 76,65 X 36 X 2,2 MANAUS SEM LOGO - MÉDIA -JAN/33"
Insumos,40.10.10.10.0887,"ARRUELA 76,65 X 24 X 2,2 MANAUS SEM LOGO - FINA - JAN/33"
Insumos,40.10.10.10.0889,"ARRUELA 76,65 X 72 X 2,2 MANAUS SEM LOGO - GRANDE - JJUL/33"
Insumos,40.10.10.10.0803,ARRUELA 2.2 X 47 - FITAMA -
Insumos,40.10.10.10.0850,ARRUELA 2.2 X 45 METALICA   -
Insumos,40.10.10.10.0832,ARRUELA 2.2 X 47 FILME PACK  - JAN/29
Insumos,40.10.10.10.0848,ARRUELA 2.2 X 45 AKZO - SEM VAL:
Insumos,40.10.10.10.0858,"ARRUELA 2.2 X 47,5  VESI sem data"
Insumos,40.10.10.10.0865,"ARRUELA 2.2 X 47,5 TD SUPRIMENTOS - JAN/29"
Insumos,40.10.10.10.0864,"ARRUELA 2.2 X 47,5  JDM"
Insumos,40.10.10.10.0796,"ARRUELA 2.2 X 47,5 INOVAPACK  - JAN/29  - JAN/28 UMA CAIXA"
Insumos,40.10.10.10.0801,ARRUELA 2.4 X 45  MOONPACK -
Insumos,40.10.10.10.0810,"ARRUELA 2.4 X 47,5  MOONPACK -"
Insumos,40.10.10.10.0805,"ARRUELA 2.4 X 47,5  MADU"
Insumos,40.10.10.10.0504,"ARRUELA 76,65 X 2,2 X 47,5 - MANAUS S/LOGO"
Insumos,40.10.10.10.0272,"ARRUELA 76,65X2,4X47,5 - MM"
Insumos,40.10.10.10.0449,"ARRUELA 76,65X5,0X144"
Insumos,40.10.10.10.0729,"ARRUELA 76,65X2,2X44,5"
Insumos,40.10.10.10.0847,"PERSONALIZADA BLU FITAS 45X2,2"
Insumos,40.10.10.10.0795,PERSONALIZADA INOVA PACK
Insumos,40.20.20.10.0151,"TUBETE JBO MAQ 1130 MAX 78,5X10X510 PAPEL NOBRE S/ LOGO - SONOCO"
Insumos,40.20.20.10.0149,"TUBETE 1100GR PARDO 78,5X10X510 TUBOKRAFT"
Insumos,40.20.20.10.0148,"TUBETE 1100GR 77,5X10X510 HIBRAPEL"
Insumos,40.20.20.10.0082,"TUBETE LEV 76,65X6,0X510 600 GRAMAS S/ LOGO"
Insumos,40.20.20.10.0150,"TUBETE 1100GR Ø 78,3 X 10,8 X 510 CELTA"
Insumos,40.10.20.10.0140,CAIXA PAPELAO  45X100 S/LOGO PARDA
Insumos,40.10.20.10.0009,CAIXA PAPELAO  48X1200 SEM LOGO PARDA 62556-7
Insumos,40.10.20.10.0082,CAIXA PAPELAO  72X050 S/LOGO PARDA
Insumos,40.10.20.10.0145,CAIXA 48 X 050  THR
Insumos,40.10.20.10.0081,CAIXA PAPELAO  72X100 S/LOGO PARDA
Insumos,40.20.10.10.0025,CHAPA DE PAPELÃO 1100MMX1000MMX6MM - MANAUS
Insumos,40.10.30.10.0001,"CANTONEIRA ANGOLARE 50X50X3X1,80"
Insumos,40.20.10.10.0074,ETIQUETA PARA BALANÇA 050X020 TERMICA
Insumos,40.20.10.10.0076,ETIQUETA 100X100 MM COUCHE BRANCA
Insumos,40.20.10.10.0029,ETIQUETA PARA STRETCH PROD/COD/QTDE/ DATA/ ARD/P
Insumos,40.20.10.10.0082,ETIQUETA ADESIVA 105 X 210 MM – ROLO C/ 235 ETIQUETAS
Insumos,40.20.10.10.0010,"FILME DE COBERTURA RECICLADO DUPLO 0,80X0,08"
Insumos,40.10.30.10.0058,FILME POLIOLEFINICO TERMO BOLLORE - BE C DOBRADO 400MMX15
Insumos,40.10.30.10.0009,"SACO PLASTICO 22X45X0,05 USO INTERNO"
Insumos,40.20.10.10.0016,COLA EUROMELT - QTDE: 400 KG
Insumos,40.20.10.10.0007,PALETE DE MADEIRA 1.00X1.20
Insumos,40.20.10.10.0081,"PALETE DE MADEIRA 0,90 X 1,20 MANAUS"
Insumos,40.20.10.10.0012,PAPEL ONDULADO (ENVOLTORIO)  - QTDE: 10.000 UND
Insumos,40.20.10.10.0020,ESTRADOS DE MADEIRA 1.00X1.20M
Insumos,40.10.30.10.0083,PONTEIRA 045X100
Insumos,40.10.30.10.0070,PONTEIRA 048X040
Insumos,40.10.30.10.0062,PONTEIRA 048X045
Insumos,40.10.30.10.0063,PONTEIRA 048X050
Insumos,40.10.30.10.0064,PONTEIRA 048X080
Insumos,40.10.30.10.0065,PONTEIRA 048X090
Insumos,40.10.30.10.0066,PONTEIRA 048X100
Insumos,40.10.30.10.0067,PONTEIRA 048X1200
Insumos,40.10.30.10.0069,PONTEIRA 144X1200
Insumos,40.10.30.10.0036,PONTEIRA BRANCA 20MM - DIAM. 50MM
Matéria-prima,20.10.20.61.0001,JUMBO FITA ADESIVA ACRILICA (TR) 38/40 MICRAS
Matéria-prima,20.10.20.20.0107,JUMBO FITA ADESIVA AR9 (TR) 45 MICRAS
Matéria-prima,20.10.20.20.0113,JUMBO FITA ADESIVA AR9 (VM) 45 MICRAS
Matéria-prima,20.10.30.11.0113,JUMBO FITA ADESIVA HM 40 (TR)
Matéria-prima,20.10.30.12.0120,JUMBO FITA ADESIVA HM 45 (TR)
Matéria-prima,20.10.40.11.0129,JUMBO AS 50 TR 1620X6000M
Matéria-prima,20.40.10.41.0003,POLIETILENO RECICLADO MANAUS
Matéria-prima,20.40.10.10.0024,RESINA PE BUTENO NACIONAL
Matéria-prima,20.40.10.10.0025,RESINA PE BUTENO IMPORTADO
Matéria-prima,20.40.10.40.0009,RESINA PE HEXENO NACIONAL
Matéria-prima,20.40.10.40.0010,RESINA PE HEXENO IMPORTADO
Matéria-prima,20.40.10.30.0011,RESINA PE METALOCENO IMPORTADO
Matéria-prima,20.40.10.30.0010,RESINA PE METALOCENO NACIONAL
Matéria-prima,20.40.10.30.0008,RESINA PE METALOCENO LUMICENE M 2735
Matéria-prima,20.40.20.10.0003,VISTAMAXX 6102
Matéria-prima,20.40.20.10.0014,AUX. DE FLUXO
Matéria-prima,30.20.10.26.0113,ECOSTRETCH TIPO B
Matéria-prima,30.20.10.26.0111,ECOSTRETCH TIPO A
Produto acabado,30.10.70.01.0001,FITA PP TIPO 1 E 2
Produto acabado,30.10.10.12.0188,FITA PP AA 40 TR 045X100 - NT
Produto acabado,30.10.10.12.0044,FITA PP AA 40 TR 048X100 - M
Produto acabado,30.10.10.18.0282,FITA PP AR9 45 TR 048X100 - NT
Produto acabado,30.10.10.12.0187,FITA PP AA 40 TR 048X100 - NT
Produto acabado,30.10.10.13.0284,FITA PP AS- 50 TR 144x1200 M
Produto acabado,30.10.10.18.0185,FITA PP AR9-45 TR 144x1200 M
Produto acabado,30.10.10.12.0191,FITA PP AA 40 TR 048X90 - NT
Produto acabado,30.10.30.13.0106,FITA PP HM 40 TR 144X1200 MANAUS
Produto acabado,20.10.10.10.0073,JUMBINHO DE FITA PP (TR) 288X1200
Produto acabado,30.10.10.12.0066,FITA PP AA 40 TR 144X1200 - M
Produto acabado,20.20.30.18.0002,"STRETCH FIL. 3""500X23 MAQ LC2/50  - MANAUS"
Produto acabado,20.20.40.13.0018,"STRETCH FIL. 3""500X17 MAQ 150/50 LIQ - MANAUS"
Produto acabado,20.20.40.13.0019,"STRETCH FIL. 3""500X19 MAQ LC3/50 LIQ - MANAUS"
Produto acabado,20.20.40.13.0017,"STRETCH FIL. 3""500X25 MAQ 150/50 LIQ - MANAUS"
Produto acabado,20.20.40.14.0008,"STRETCH FIL. 3""500X30 MAQ 150/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0023,"STRETCH FIL. 3""500X15 MAQ ATX/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0011,"STRETCH FIL. 3""500X17 MAQ 250/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0012,"STRETCH FIL. 3""500X19 MAQ 250/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0007,"STRETCH FIL. 3""500X25 MAQ 250/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0008,"STRETCH FIL. 3""500X30 MAQ 250/50 LIQ - MANAUS"
Produto acabado,20.20.10.10.0010,"STRETCH FIL. 3""500X40 MAQ ATX/50 LIQ - MANAUS"`;

export const OFFICIAL_DECEMBER_CATEGORIES = [
  'Insumos',
  'Matéria-prima',
  'Produto acabado',
] as const;

export type OfficialDecemberCategory = (typeof OFFICIAL_DECEMBER_CATEGORIES)[number];

/**
 * Parser CSV RFC-4180 para linhas `categoria,codigo,descricao`,
 * preservando integralmente vírgulas, aspas duplas ("") e espaços originais.
 */
function parseCsvRow(line: string): [string, string, string] | null {
  const cleanLine = line.replace(/\r$/, '');
  if (!cleanLine.trim()) return null;

  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < cleanLine.length; i++) {
    const ch = cleanLine[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleanLine[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);

  if (fields.length < 3) return null;
  const category = fields[0].trim();
  const code = fields[1].trim();
  const description = fields.slice(2).join(',');
  if (!code || code.toLowerCase() === 'codigo') return null;
  return [category, code, description];
}

export interface FactoryRawSeedRow {
  category: string;
  code: string;
  description: string;
}

export const FACTORY_RAW_SEED_ROWS: FactoryRawSeedRow[] = FACTORY_MATERIALS_CSV.split('\n')
  .map(parseCsvRow)
  .filter((row): row is [string, string, string] => row !== null)
  .map(([category, code, description]) => ({ category, code, description }));

export const FACTORY_FAVORITE_CODES = new Set<string>([
  '20.40.10.10.0025', // RESINA PE BUTENO IMPORTADO
  '20.40.10.10.0024', // RESINA PE BUTENO NACIONAL
  '20.40.10.30.0011', // RESINA PE METALOCENO IMPORTADO
  '20.40.10.30.0010', // RESINA PE METALOCENO NACIONAL
  '20.40.10.30.0008', // RESINA PE METALOCENO LUMICENE M 2735
  '20.40.10.40.0010', // RESINA PE HEXENO IMPORTADO
  '20.40.10.40.0009', // RESINA PE HEXENO NACIONAL
  '20.40.10.41.0003', // POLIETILENO RECICLADO MANAUS
  '20.40.20.10.0003', // VISTAMAXX 6102
  '20.40.20.10.0014', // AUX. DE FLUXO
  '30.20.10.26.0111', // ECOSTRETCH TIPO A
  '30.20.10.26.0113', // ECOSTRETCH TIPO B
  '40.20.20.10.0151', // TUBETE JBO MAQ 1130 MAX 78,5X10X510 PAPEL NOBRE S/ LOGO - SONOCO
]);

/**
 * Mapa de equivalência de códigos antigos (cadastro anterior de 297 itens / placeholders)
 * para os códigos oficiais do cadastro de dezembro (156 itens), garantindo transferência
 * integral de saldos, lotes, movimentações e fechamentos sem zerar, duplicar ou perder saldo.
 */
export const LEGACY_CODE_REMAP: Record<string, string> = {
  // (1) Auxiliar de fluxo: saldo de 490 kg que estava em 20.40.30.01.0001 (POLIMAXX+) -> 20.40.20.10.0014 (AUX. DE FLUXO)
  '20.40.30.01.0001': '20.40.20.10.0014',
  '20.40.30.01.1000': '20.40.20.10.0014',
  '20.40.30.01.4000': '20.40.20.10.0014',
  '20.40.30.01.6000': '20.40.20.10.0014',
  '20.40.30.01.7000': '20.40.20.10.0014',
  // (2) EcoStretch B: consolidar código antigo duplicado 30.20.10.26.0117 -> 30.20.10.26.0113 (ECOSTRETCH TIPO B)
  '30.20.10.26.0117': '30.20.10.26.0113',
  // (3) Tubete máquina (saldo de 7.380 kg que estava em 40.20.20.10.0098) -> 40.20.20.10.0151 (TUBETE JBO MAQ 1130 MAX 78,5X10X510 PAPEL NOBRE S/ LOGO - SONOCO)
  '40.20.20.10.0098': '40.20.20.10.0151',
  '40.20.20.10.0137': '40.20.20.10.0151',
  '40.20.20.10.0129': '40.20.20.10.0151',
  '40.20.20.10.0081': '40.20.20.10.0151',
};

export const LEGACY_ID_TO_CODE_REMAP: Record<string, string> = {
  'mat-buteno': '20.40.10.10.0025',
  'mat-metaloceno': '20.40.10.30.0011',
  'mat-hexeno': '20.40.10.40.0010',
  'mat-vistamax': '20.40.20.10.0003',
  'mat-aditivo': '20.40.20.10.0014',
  'mat-ecob-pendente': '30.20.10.26.0113',
  'mat-ecob-reciclado-erema': '20.40.10.41.0003',
  'mat-csv-20-40-30-01-0001': '20.40.20.10.0014',
  'mat-csv-20-40-30-01-1000': '20.40.20.10.0014',
  'mat-csv-20-40-30-01-4000': '20.40.20.10.0014',
  'mat-csv-20-40-30-01-6000': '20.40.20.10.0014',
  'mat-csv-20-40-30-01-7000': '20.40.20.10.0014',
  'mat-csv-30-20-10-26-0117': '30.20.10.26.0113',
  'mat-csv-40-20-20-10-0098': '40.20.20.10.0151',
  'mat-csv-40-20-20-10-0137': '40.20.20.10.0151',
  'mat-csv-40-20-20-10-0129': '40.20.20.10.0151',
  'mat-csv-40-20-20-10-0081': '40.20.20.10.0151',
};

export function buildCanonicalMaterialId(code: string): string {
  return `mat-csv-${code.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').toLowerCase()}`;
}

export function classifyFactoryMaterial(
  code: string,
  description: string,
  csvCategory?: string
): {
  category: string;
  systemRole: StockMaterialRole;
  recipeKey: ExtruderInsumoKey | 'ecob_pendente' | null;
  isFavorite: boolean;
} {
  const c = code.trim().toUpperCase();
  const d = description.toUpperCase();
  const isFavorite = FACTORY_FAVORITE_CODES.has(c);
  const category = csvCategory?.trim() || 'Insumos';

  // Itens principais do ciclo fechado de resinas / reciclagem / aditivos / EcoStretch
  if (c === '20.40.10.10.0025') {
    return { category, systemRole: 'resina', recipeKey: 'buteno', isFavorite: true };
  }
  if (c === '20.40.10.30.0011') {
    return { category, systemRole: 'resina', recipeKey: 'metaloceno', isFavorite: true };
  }
  if (c === '20.40.10.40.0010') {
    return { category, systemRole: 'resina', recipeKey: 'hexeno', isFavorite: true };
  }
  if (c === '20.40.10.41.0003') {
    return { category, systemRole: 'reciclado_erema', recipeKey: 'reciclado', isFavorite: true };
  }
  if (c === '20.40.20.10.0003' || d.includes('VISTAMAXX')) {
    return { category, systemRole: 'aditivo', recipeKey: 'agente_pega', isFavorite: true };
  }
  if (c === '20.40.20.10.0014' || d.includes('AUX. DE FLUXO')) {
    return { category, systemRole: 'aditivo', recipeKey: 'dosadores', isFavorite: true };
  }
  if (c === '30.20.10.26.0113') {
    return { category, systemRole: 'ecob_pendente', recipeKey: 'ecob_pendente', isFavorite: true };
  }
  if (c === '30.20.10.26.0111') {
    return { category, systemRole: 'outro', recipeKey: null, isFavorite: true };
  }

  // Demais resinas virgens (nacionais / Lumicene)
  if (c.startsWith('20.40.10.')) {
    return { category, systemRole: 'resina', recipeKey: null, isFavorite };
  }
  if (c.startsWith('20.40.20.')) {
    return { category, systemRole: 'aditivo', recipeKey: null, isFavorite };
  }

  return { category, systemRole: 'outro', recipeKey: null, isFavorite };
}

export function inferDefaultMaterialUnit(code: string, description: string): 'kg' | 'un' {
  const c = (code || '').trim().toUpperCase();
  const d = (description || '').toUpperCase();
  if (c.startsWith('40.20.20.10.') || d.includes('TUBETE')) {
    return 'un';
  }
  return 'kg';
}

export function buildFactorySeedMaterials(): StockMaterial[] {
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const result: StockMaterial[] = [];

  for (const row of FACTORY_RAW_SEED_ROWS) {
    const key = row.code.trim().toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const meta = classifyFactoryMaterial(row.code, row.description, row.category);
    const unit = inferDefaultMaterialUnit(row.code, row.description);
    result.push({
      id: buildCanonicalMaterialId(row.code),
      code: row.code,
      name: row.description,
      category: meta.category,
      unit,
      minStock: 0,
      active: true,
      notes: '',
      systemRole: meta.systemRole,
      recipeKey: meta.recipeKey,
      isFavorite: meta.isFavorite,
      lots: [],
      createdAt: now,
      updatedAt: now,
    });
  }

  return result;
}

const LEGACY_PLACEHOLDER_IDS = new Set<string>([
  'mat-buteno',
  'mat-metaloceno',
  'mat-hexeno',
  'mat-vistamax',
  'mat-aditivo',
  'mat-ecob-pendente',
  'mat-ecob-reciclado-erema',
]);

function mergeLotsUnique(existingLots: StockMaterialLot[], incomingLots: StockMaterialLot[]): StockMaterialLot[] {
  if (incomingLots.length === 0) return existingLots;
  const result = [...existingLots];
  const seen = new Set(existingLots.map((l) => (l.lotNumber || '').trim().toUpperCase()));
  for (const lot of incomingLots) {
    const key = (lot.lotNumber || '').trim().toUpperCase();
    if (!key || !seen.has(key)) {
      result.push(lot);
      if (key) seen.add(key);
    }
  }
  return result;
}

/**
 * Substituição idempotente para o cadastro oficial de dezembro (156 itens):
 * - Mantém exatamente os 156 códigos/descrições/categorias do cadastro-dezembro.csv
 *   (Insumos = 116, Matéria-prima = 18, Produto acabado = 22).
 * - Remove do Cadastro os itens antigos fora dos 156 (provenientes do seed anterior de 297 ou placeholders).
 * - Preserva lotes, estoque mínimo, observações e novos cadastros criados manualmente pelo usuário.
 * - Transfere lotes/configurações de códigos antigos remapeados (ex.: 20.40.30.01.0001 -> 20.40.20.10.0014,
 *   30.20.10.26.0117 -> 30.20.10.26.0113, 40.20.20.10.0098 -> 40.20.20.10.0151).
 */
export function mergeFactorySeedMaterialsIdempotent(existing: StockMaterial[]): {
  materials: StockMaterial[];
  addedCount: number;
  changed: boolean;
} {
  const seedList = buildFactorySeedMaterials();
  const seedByCode = new Map<string, StockMaterial>();
  seedList.forEach((s) => seedByCode.set(s.code.trim().toUpperCase(), s));

  const existingList = Array.isArray(existing) ? existing : [];
  const existingByCode = new Map<string, StockMaterial>();
  const remappedLotsByTargetCode = new Map<string, StockMaterialLot[]>();
  const remappedMinStockByTargetCode = new Map<string, number>();

  for (const item of existingList) {
    const codeKey = (item.code || '').trim().toUpperCase();
    if (codeKey) {
      existingByCode.set(codeKey, item);
    }
    const isLogisticsItem =
      item.origin === 'logistica_excel' || (item.id || '').startsWith('mat-log-');
    const targetCode = isLogisticsItem
      ? undefined
      : (codeKey && LEGACY_CODE_REMAP[codeKey]) ||
        LEGACY_ID_TO_CODE_REMAP[item.id] ||
        undefined;
    if (targetCode) {
      const targetUpper = targetCode.toUpperCase();
      if (Array.isArray(item.lots) && item.lots.length > 0) {
        const prevLots = remappedLotsByTargetCode.get(targetUpper) || [];
        remappedLotsByTargetCode.set(targetUpper, mergeLotsUnique(prevLots, item.lots));
      }
      if ((item.minStock || 0) > 0 && !remappedMinStockByTargetCode.has(targetUpper)) {
        remappedMinStockByTargetCode.set(targetUpper, item.minStock);
      }
    }
  }

  let addedCount = 0;
  let changed = false;

  const nextList: StockMaterial[] = seedList.map((seedItem) => {
    const codeKey = seedItem.code.trim().toUpperCase();
    const prev = existingByCode.get(codeKey);
    const inheritedLots = remappedLotsByTargetCode.get(codeKey) || [];
    const inheritedMinStock = remappedMinStockByTargetCode.get(codeKey) || 0;

    if (!prev) {
      addedCount += 1;
      changed = true;
      return {
        ...seedItem,
        lots: inheritedLots,
        minStock: inheritedMinStock > 0 ? inheritedMinStock : seedItem.minStock,
      };
    }

    const mergedLots = mergeLotsUnique(Array.isArray(prev.lots) ? prev.lots : [], inheritedLots);
    const syncedUnit =
      seedItem.unit === 'un'
        ? 'un'
        : prev.unit && prev.unit.trim()
          ? prev.unit
          : seedItem.unit;
    const needsSync =
      prev.id !== seedItem.id ||
      prev.code !== seedItem.code ||
      prev.name !== seedItem.name ||
      prev.category !== seedItem.category ||
      prev.unit !== syncedUnit ||
      prev.systemRole !== seedItem.systemRole ||
      (prev.recipeKey ?? null) !== (seedItem.recipeKey ?? null) ||
      mergedLots.length !== (prev.lots || []).length;

    if (needsSync) {
      changed = true;
    }

    return {
      ...prev,
      id: seedItem.id,
      code: seedItem.code,
      name: seedItem.name,
      category: seedItem.category,
      unit: syncedUnit,
      systemRole: seedItem.systemRole,
      recipeKey: seedItem.recipeKey,
      isFavorite: prev.isFavorite !== undefined ? prev.isFavorite : seedItem.isFavorite,
      minStock: prev.minStock > 0 ? prev.minStock : inheritedMinStock,
      lots: mergedLots,
    };
  });

  // Preserva materiais criados manualmente pelo usuário via "+ Novo cadastro" (que não sejam do seed antigo mat-csv- nem placeholders legados)
  for (const prev of existingList) {
    const codeKey = (prev.code || '').trim().toUpperCase();
    const isSeedOrLegacy =
      (prev.id || '').startsWith('mat-csv-') || LEGACY_PLACEHOLDER_IDS.has(prev.id);
    if (!isSeedOrLegacy && (!codeKey || !seedByCode.has(codeKey))) {
      nextList.push({
        ...prev,
        lots: Array.isArray(prev.lots) ? prev.lots : [],
      });
    } else if (isSeedOrLegacy && (!codeKey || !seedByCode.has(codeKey))) {
      // Item antigo fora dos 156 removido do Cadastro
      changed = true;
    }
  }

  if (nextList.length !== existingList.length) {
    changed = true;
  }

  return {
    materials: nextList,
    addedCount,
    changed,
  };
}

/**
 * Resolve o material equivalente no cadastro atual de dezembro (156 itens)
 * a partir de um materialId ou código antigo/atual.
 */
function resolveTargetMaterial(
  materials: StockMaterial[],
  materialId?: string,
  materialCode?: string
): StockMaterial | undefined {
  const byId = new Map<string, StockMaterial>();
  const byCode = new Map<string, StockMaterial>();
  materials.forEach((m) => {
    byId.set(m.id, m);
    const c = (m.code || '').trim().toUpperCase();
    if (c) byCode.set(c, m);
  });

  const cleanCode = (materialCode || '').trim().toUpperCase();
  if (cleanCode && byCode.has(cleanCode)) {
    return byCode.get(cleanCode);
  }
  if (cleanCode && LEGACY_CODE_REMAP[cleanCode]) {
    const mapped = byCode.get(LEGACY_CODE_REMAP[cleanCode].toUpperCase());
    if (mapped) return mapped;
  }
  if (materialId && LEGACY_ID_TO_CODE_REMAP[materialId]) {
    const mapped = byCode.get(LEGACY_ID_TO_CODE_REMAP[materialId].toUpperCase());
    if (mapped) return mapped;
  }
  if (materialId && byId.has(materialId)) {
    return byId.get(materialId);
  }
  return undefined;
}

/**
 * Migra referências de movimentações, complementos e fechamentos existentes
 * para os códigos/IDs/descrições/categorias equivalentes do cadastro de dezembro,
 * preservando 100% do histórico e saldos sem zerar, duplicar ou perder lançamentos.
 */
export function migrateStockRecordsToDecemberCatalog(params: {
  materials: StockMaterial[];
  entries: StockMovementEntry[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements: StockOutputComplement[];
  closings: StockDailyClosing[];
}): {
  entries: StockMovementEntry[];
  consumptionComplements: StockConsumptionComplement[];
  outputComplements: StockOutputComplement[];
  closings: StockDailyClosing[];
  changed: boolean;
} {
  const { materials } = params;
  let changed = false;

  const entries = (params.entries || []).map((e) => {
    const target = resolveTargetMaterial(materials, e.materialId, e.materialCodeSnapshot);
    if (!target) return e;
    const needsUpdate =
      e.materialId !== target.id ||
      e.materialCodeSnapshot !== target.code ||
      e.materialNameSnapshot !== target.name ||
      e.materialCategorySnapshot !== target.category ||
      e.unitSnapshot !== (target.unit || 'kg');
    if (!needsUpdate) return e;
    changed = true;
    return {
      ...e,
      materialId: target.id,
      materialCodeSnapshot: target.code,
      materialNameSnapshot: target.name,
      materialCategorySnapshot: target.category,
      unitSnapshot: target.unit || 'kg',
    };
  });

  const consumptionComplements = (params.consumptionComplements || []).map((c) => {
    const target = resolveTargetMaterial(materials, c.materialId, c.materialCodeSnapshot);
    if (!target) return c;
    const needsUpdate =
      c.materialId !== target.id ||
      c.materialCodeSnapshot !== target.code ||
      c.materialNameSnapshot !== target.name ||
      c.materialCategorySnapshot !== target.category ||
      c.unitSnapshot !== (target.unit || 'kg');
    if (!needsUpdate) return c;
    changed = true;
    return {
      ...c,
      materialId: target.id,
      materialCodeSnapshot: target.code,
      materialNameSnapshot: target.name,
      materialCategorySnapshot: target.category,
      unitSnapshot: target.unit || 'kg',
    };
  });

  const outputComplements = (params.outputComplements || []).map((o) => {
    if (!o.materialId) return o;
    const target = resolveTargetMaterial(materials, o.materialId, undefined);
    if (!target) return o;
    if (o.materialId === target.id && o.materialNameSnapshot === target.name) return o;
    changed = true;
    return {
      ...o,
      materialId: target.id,
      materialNameSnapshot: target.name,
    };
  });

  const closings = (params.closings || []).map((closing) => {
    let closingChanged = false;
    const mergedByMatId = new Map<string, StockDailyClosingMaterialLine>();

    for (const line of closing.lines || []) {
      const target = resolveTargetMaterial(materials, line.materialId, line.materialCode);
      const mappedLine: StockDailyClosingMaterialLine = target
        ? {
            ...line,
            materialId: target.id,
            materialCode: target.code,
            materialName: target.name,
            materialCategory: target.category,
            unit: target.unit || line.unit || 'kg',
            systemRole: target.systemRole,
          }
        : line;

      if (
        target &&
        (line.materialId !== target.id ||
          line.materialCode !== target.code ||
          line.materialName !== target.name ||
          line.materialCategory !== target.category ||
          line.unit !== (target.unit || 'kg'))
      ) {
        closingChanged = true;
      }

      const prev = mergedByMatId.get(mappedLine.materialId);
      if (!prev) {
        mergedByMatId.set(mappedLine.materialId, mappedLine);
      } else {
        // Mescla linha duplicada caso o fechamento antigo possuísse o código antigo e o novo
        closingChanged = true;
        const physicalSum =
          prev.physicalCountKg !== null || mappedLine.physicalCountKg !== null
            ? Number(((prev.physicalCountKg ?? 0) + (mappedLine.physicalCountKg ?? 0)).toFixed(2))
            : null;
        const theoreticalSum = Number((prev.theoreticalFinalKg + mappedLine.theoreticalFinalKg).toFixed(2));
        mergedByMatId.set(mappedLine.materialId, {
          ...prev,
          initialKg: Number((prev.initialKg + mappedLine.initialKg).toFixed(2)),
          externalEntriesKg: Number((prev.externalEntriesKg + mappedLine.externalEntriesKg).toFixed(2)),
          eremaReturnKg: Number((prev.eremaReturnKg + mappedLine.eremaReturnKg).toFixed(2)),
          authorizedAdjustmentsKg: Number((prev.authorizedAdjustmentsKg + mappedLine.authorizedAdjustmentsKg).toFixed(2)),
          machineFlowInKg: Number((prev.machineFlowInKg + mappedLine.machineFlowInKg).toFixed(2)),
          machineFlowOutKg: Number((prev.machineFlowOutKg + mappedLine.machineFlowOutKg).toFixed(2)),
          theoreticalFinalKg: theoreticalSum,
          physicalCountKg: physicalSum,
          differenceKg:
            physicalSum !== null ? Number((physicalSum - theoreticalSum).toFixed(2)) : null,
        });
      }
    }

    if (!closingChanged) return closing;
    changed = true;
    return {
      ...closing,
      lines: Array.from(mergedByMatId.values()),
    };
  });

  return {
    entries,
    consumptionComplements,
    outputComplements,
    closings,
    changed,
  };
}
