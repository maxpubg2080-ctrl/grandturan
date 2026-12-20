import ExcelJS from 'exceljs';
import { normalizeHex } from '../src/shared/theme';

export async function buildStyledWorkbook(params: {
  sheetName: string;
  accentHex: string;
  columns: Array<{ header: string; key: string; width: number }>;
  rows: Array<Record<string, string | number | null | undefined>>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(params.sheetName.slice(0, 31));
  ws.columns = params.columns;

  const argbAccent = 'FF' + normalizeHex(params.accentHex, '#1F5EFF').slice(1);
  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argbAccent } };
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });

  for (const r of params.rows) {
    ws.addRow(r);
  }

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildSampleImportWorkbook(): Promise<Buffer> {
  return buildStyledWorkbook({
    sheetName: 'Import',
    accentHex: '#1F5EFF',
    columns: [
      { header: 'Ism', key: 'name', width: 26 },
      { header: 'Telefon', key: 'phone', width: 18 },
      { header: 'Yonalish', key: 'route', width: 28 },
      { header: 'Summa', key: 'amount', width: 14 },
      { header: 'Sana', key: 'date', width: 14 },
      { header: 'Bosqich', key: 'stage', width: 14 },
    ],
    rows: [],
  });
}
