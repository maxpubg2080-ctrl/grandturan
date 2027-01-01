import ExcelJS from 'exceljs';
import { normalizeHex } from '../src/shared/theme';
import type { Locale } from '../src/shared/i18n-core';

export interface SummaryRowSpec {
  label: string;
  values: Record<string, string | number>;
  tone?: 'total' | 'profit' | 'loss' | 'debt' | 'expense' | 'net';
}

const TONE_FILL: Record<NonNullable<SummaryRowSpec['tone']>, { bg: string; fg: string }> = {
  total: { bg: 'FFEFF6FF', fg: 'FF1E3A8A' },
  profit: { bg: 'FFECFDF5', fg: 'FF065F46' },
  loss: { bg: 'FFFEF2F2', fg: 'FF991B1B' },
  debt: { bg: 'FFFFFBEB', fg: 'FF92400E' },
  expense: { bg: 'FFFEE2E2', fg: 'FF991B1B' },
  net: { bg: 'FFE0E7FF', fg: 'FF1E1B4B' },
};

export async function buildStyledWorkbook(params: {
  sheetName: string;
  accentHex: string;
  columns: Array<{ header: string; key: string; width: number }>;
  rows: Array<Record<string, string | number | null | undefined>>;
  summaryRows?: SummaryRowSpec[];
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(params.sheetName.slice(0, 31));
  ws.columns = params.columns;

  const argbAccent = 'FF' + normalizeHex(params.accentHex, '#1F5EFF').slice(1);
  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbAccent } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const r of params.rows) {
    ws.addRow(r);
  }

  if (params.summaryRows && params.summaryRows.length > 0 && params.columns.length > 0) {
    ws.addRow({});
    const labelKey = params.columns[0].key;
    for (const sr of params.summaryRows) {
      const rowData: Record<string, string | number> = { [labelKey]: sr.label, ...sr.values };
      const row = ws.addRow(rowData);
      const tone = TONE_FILL[sr.tone || 'total'];
      row.height = 22;
      for (let c = 1; c <= params.columns.length; c++) {
        const cell = row.getCell(c);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tone.bg } };
        cell.font = { bold: true, color: { argb: tone.fg }, size: 11 };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      }
      if (params.columns.length >= 2) {
        const hasLabelMerge = Object.keys(sr.values).every((k) => k !== params.columns[1].key);
        if (hasLabelMerge && params.columns[0].width < 18) {
          ws.mergeCells(row.number, 1, row.number, 2);
          row.getCell(1).value = sr.label;
        }
      }
    }
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

const SAMPLE_HEADERS: Record<Locale, { sheet: string; cols: Array<{ header: string; key: string; width: number }> }> = {
  uz: {
    sheet: 'Import',
    cols: [
      { header: 'Ism', key: 'name', width: 26 },
      { header: 'Telefon', key: 'phone', width: 18 },
      { header: "Yo'nalish", key: 'route', width: 28 },
      { header: 'Summa', key: 'amount', width: 14 },
      { header: 'Sana', key: 'date', width: 14 },
      { header: 'Bosqich', key: 'stage', width: 14 },
    ],
  },
  ru: {
    sheet: 'Импорт',
    cols: [
      { header: 'Имя', key: 'name', width: 26 },
      { header: 'Телефон', key: 'phone', width: 18 },
      { header: 'Направление', key: 'route', width: 28 },
      { header: 'Сумма', key: 'amount', width: 14 },
      { header: 'Дата', key: 'date', width: 14 },
      { header: 'Этап', key: 'stage', width: 14 },
    ],
  },
  en: {
    sheet: 'Import',
    cols: [
      { header: 'Name', key: 'name', width: 26 },
      { header: 'Phone', key: 'phone', width: 18 },
      { header: 'Route', key: 'route', width: 28 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Date', key: 'date', width: 14 },
      { header: 'Stage', key: 'stage', width: 14 },
    ],
  },
};

export async function buildSampleImportWorkbook(locale: Locale = 'uz'): Promise<Buffer> {
  const cfg = SAMPLE_HEADERS[locale] || SAMPLE_HEADERS.uz;
  return buildStyledWorkbook({
    sheetName: cfg.sheet,
    accentHex: '#1F5EFF',
    columns: cfg.cols,
    rows: [],
  });
}
