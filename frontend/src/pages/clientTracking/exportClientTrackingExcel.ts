import type { CellObject, CellStyle, WorkSheet } from 'xlsx-js-style'
import type { Project } from '@/types'
import { sumUniqueInvoiceAmount } from '@/hooks/useClientTracking'
import type { ServiceFilter, YearFilter } from '@/hooks/useClientTracking'
import { formatClientName } from '@/components/shared/ClientName'
import { getInvoiceGrandTotal } from '@/lib/invoicing/termCalculation'

export interface ExportClientTrackingParams {
  year: YearFilter
  serviceFilter: ServiceFilter
  s1: Project[]
  s2: Project[]
}

const SERVICE_LABELS: Record<Project['type'], string> = {
  architecture: 'Design',
  civil: 'Build',
  interior: 'Interior',
}

const SERVICE_FILTER_LABELS: Record<ServiceFilter, string> = {
  all: 'All Projects',
  architecture: 'Design',
  civil: 'Build',
  interior: 'Interior',
}

const COLORS = {
  headerBg: '1E293B',
  headerText: 'FFFFFF',
  subHeaderBg: 'F1F5F9',
  subHeaderText: '475569',
  tableHeaderBg: '334155',
  tableHeaderText: 'FFFFFF',
  zebraBg: 'F8FAFC',
  totalBg: 'E2E8F0',
  totalText: '0F172A',
  kpiBg: 'F8FAFC',
  kpiLabel: '64748B',
  kpiValue: '0F172A',
  border: 'CBD5E1',
  darkBorder: '1E293B',
  bodyText: '1E293B',
  mutedText: '64748B',
}

const SERVICE_BADGE_COLORS: Record<Project['type'], { bg: string; text: string }> = {
  architecture: { bg: 'DBEAFE', text: '1E40AF' },
  civil: { bg: 'FEF3C7', text: '92400E' },
  interior: { bg: 'EDE9FE', text: '5B21B6' },
}

const THIN_BORDER = { style: 'thin' as const, color: { rgb: COLORS.border } }
const MED_BORDER = { style: 'medium' as const, color: { rgb: COLORS.darkBorder } }
const FULL_THIN_BORDER = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
}
const TOTAL_BORDER = {
  top: MED_BORDER,
  bottom: MED_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
}

const CURRENCY_FORMAT = '"Rp" #,##0'
const PERCENT_FORMAT = '0.0%'
const INTEGER_FORMAT = '#,##0'

const SEMESTER_COLUMNS = [
  { header: 'No', width: 6, align: 'center' as const },
  { header: 'Client', width: 32, align: 'left' as const },
  { header: 'Service', width: 14, align: 'center' as const },
  { header: 'Status', width: 18, align: 'center' as const },
  { header: 'Invoice No.', width: 26, align: 'left' as const },
  { header: 'Total Invoice (Rp)', width: 22, align: 'right' as const },
]

function colLetter(colIndex: number): string {
  let result = ''
  let n = colIndex
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result
    n = Math.floor(n / 26) - 1
  }
  return result
}

function cellRef(row: number, col: number): string {
  return `${colLetter(col)}${row + 1}`
}

function setCell(ws: WorkSheet, row: number, col: number, cell: CellObject) {
  ws[cellRef(row, col)] = cell
}

function fillStyle(rgb: string): NonNullable<CellStyle['fill']> {
  return { patternType: 'solid', fgColor: { rgb } }
}

function baseStyle(overrides: Partial<CellStyle> = {}): CellStyle {
  return {
    font: { name: 'Calibri', sz: 10, color: { rgb: COLORS.bodyText } },
    alignment: { vertical: 'center', horizontal: 'left' },
    border: FULL_THIN_BORDER,
    ...overrides,
  }
}

function totalStyle(align: 'left' | 'center' | 'right'): CellStyle {
  return {
    fill: fillStyle(COLORS.totalBg),
    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: COLORS.totalText } },
    alignment: { vertical: 'center', horizontal: align },
    border: TOTAL_BORDER,
  }
}

function formatStatus(status?: string): string {
  if (!status) return '—'
  return status
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function getClientDisplayName(project: Project): string {
  return project.expand?.client ? formatClientName(project.expand.client) : '—'
}

function sortProjectsForSheet(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => {
    const nameDiff = getClientDisplayName(a).localeCompare(
      getClientDisplayName(b),
      'id',
    )
    if (nameDiff !== 0) return nameDiff
    return (a.type || '').localeCompare(b.type || '')
  })
}

function finalizeSheet(
  ws: WorkSheet,
  lastRow: number,
  lastCol: number,
  colWidths: number[],
  rowHeights: Record<number, number>,
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
) {
  ws['!ref'] = `A1:${cellRef(lastRow, lastCol)}`
  ws['!cols'] = colWidths.map((wch) => ({ wch }))
  ws['!rows'] = Array.from({ length: lastRow + 1 }, (_, r) => ({
    hpt: rowHeights[r] ?? 20,
  }))
  if (merges.length > 0) {
    ws['!merges'] = merges
  }
}

function writeBanner(
  ws: WorkSheet,
  lastCol: number,
  title: string,
  subtitle: string,
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
  rowHeights: Record<number, number>,
) {
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: lastCol } })
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: lastCol } })
  rowHeights[0] = 30
  rowHeights[1] = 19
  rowHeights[2] = 10

  for (let c = 0; c <= lastCol; c++) {
    setCell(ws, 0, c, {
      t: 's',
      v: c === 0 ? title : '',
      s: {
        fill: fillStyle(COLORS.headerBg),
        font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: COLORS.headerText } },
        alignment: { vertical: 'center', horizontal: 'left' },
      },
    })
    setCell(ws, 1, c, {
      t: 's',
      v: c === 0 ? subtitle : '',
      s: {
        fill: fillStyle(COLORS.subHeaderBg),
        font: { name: 'Calibri', sz: 9, italic: true, color: { rgb: COLORS.subHeaderText } },
        alignment: { vertical: 'center', horizontal: 'left' },
        border: { bottom: THIN_BORDER },
      },
    })
  }
}

function writeSectionHeader(
  ws: WorkSheet,
  row: number,
  lastCol: number,
  title: string,
  merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>,
  rowHeights: Record<number, number>,
) {
  merges.push({ s: { r: row, c: 0 }, e: { r: row, c: lastCol } })
  rowHeights[row] = 22
  for (let c = 0; c <= lastCol; c++) {
    setCell(ws, row, c, {
      t: 's',
      v: c === 0 ? title : '',
      s: {
        fill: fillStyle(COLORS.headerBg),
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: COLORS.headerText } },
        alignment: { vertical: 'center', horizontal: 'left' },
      },
    })
  }
}

function writeTableHeader(
  ws: WorkSheet,
  row: number,
  headers: Array<{ label: string; align: 'left' | 'center' | 'right' }>,
  rowHeights: Record<number, number>,
) {
  rowHeights[row] = 23
  headers.forEach((h, c) => {
    setCell(ws, row, c, {
      t: 's',
      v: h.label,
      s: {
        fill: fillStyle(COLORS.tableHeaderBg),
        font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: COLORS.tableHeaderText } },
        alignment: { vertical: 'center', horizontal: h.align },
        border: TOTAL_BORDER,
      },
    })
  })
}

function buildSemesterSheet(
  title: string,
  dateRange: string,
  filterLabel: string,
  exportedAt: string,
  projects: Project[],
): WorkSheet {
  const ws: WorkSheet = {}
  const sorted = sortProjectsForSheet(projects)
  const lastCol = SEMESTER_COLUMNS.length - 1
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = []
  const rowHeights: Record<number, number> = {}

  writeBanner(
    ws,
    lastCol,
    `Client Tracking — ${title}`,
    `${dateRange}  |  Filter: ${filterLabel}  |  ${sorted.length} ${sorted.length === 1 ? 'project' : 'projects'}  |  Exported: ${exportedAt}`,
    merges,
    rowHeights,
  )

  const headerRow = 3
  writeTableHeader(
    ws,
    headerRow,
    SEMESTER_COLUMNS.map((c) => ({ label: c.header, align: c.align })),
    rowHeights,
  )

  if (sorted.length === 0) {
    merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: lastCol } })
    rowHeights[4] = 32
    for (let c = 0; c <= lastCol; c++) {
      setCell(ws, 4, c, {
        t: 's',
        v: c === 0 ? 'No projects in this semester.' : '',
        s: baseStyle({
          font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: COLORS.mutedText } },
          alignment: { vertical: 'center', horizontal: 'center' },
        }),
      })
    }
    finalizeSheet(
      ws,
      4,
      lastCol,
      SEMESTER_COLUMNS.map((c) => c.width),
      rowHeights,
      merges,
    )
    return ws
  }

  sorted.forEach((project, idx) => {
    const r = headerRow + 1 + idx
    rowHeights[r] = 22
    const fill = idx % 2 === 1 ? fillStyle(COLORS.zebraBg) : undefined
    const invoice = project.expand?.invoice_id
    const badge = SERVICE_BADGE_COLORS[project.type]

    setCell(ws, r, 0, {
      t: 'n',
      v: idx + 1,
      z: INTEGER_FORMAT,
      s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'center' } }),
    })
    setCell(ws, r, 1, {
      t: 's',
      v: getClientDisplayName(project),
      s: baseStyle({
        fill,
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: COLORS.bodyText } },
      }),
    })
    setCell(ws, r, 2, {
      t: 's',
      v: SERVICE_LABELS[project.type],
      s: baseStyle({
        fill: fillStyle(badge.bg),
        font: { name: 'Calibri', sz: 9.5, bold: true, color: { rgb: badge.text } },
        alignment: { vertical: 'center', horizontal: 'center' },
      }),
    })
    setCell(ws, r, 3, {
      t: 's',
      v: formatStatus(project.status),
      s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'center' } }),
    })
    setCell(ws, r, 4, {
      t: 's',
      v: invoice?.invoice_number || 'No invoice',
      s: baseStyle({
        fill,
        font: {
          name: 'Calibri',
          sz: 10,
          italic: !invoice,
          color: { rgb: invoice ? COLORS.bodyText : COLORS.mutedText },
        },
      }),
    })
    setCell(
      ws,
      r,
      5,
      invoice
        ? {
            t: 'n',
            v: getInvoiceGrandTotal(invoice),
            z: CURRENCY_FORMAT,
            s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }),
          }
        : {
            t: 's',
            v: 'No invoice',
            s: baseStyle({
              fill,
              font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: COLORS.mutedText } },
              alignment: { vertical: 'center', horizontal: 'right' },
            }),
          },
    )
  })

  const totalInvoice = sumUniqueInvoiceAmount(sorted)
  const firstExcelRow = headerRow + 2
  const lastExcelRow = headerRow + 1 + sorted.length
  const totalRow = headerRow + 1 + sorted.length
  rowHeights[totalRow] = 24

  merges.push({ s: { r: totalRow, c: 0 }, e: { r: totalRow, c: 4 } })
  for (let c = 0; c <= 4; c++) {
    setCell(ws, totalRow, c, {
      t: 's',
      v:
        c === 0
          ? `TOTAL (${sorted.length} ${sorted.length === 1 ? 'project' : 'projects'})`
          : '',
      s: totalStyle(c === 0 ? 'right' : 'left'),
    })
  }

  const hasDuplicateInvoice =
    new Set(sorted.map((p) => p.expand?.invoice_id?.id).filter(Boolean)).size <
    sorted.filter((p) => Boolean(p.expand?.invoice_id?.id)).length
  setCell(ws, totalRow, 5, {
    t: 'n',
    ...(hasDuplicateInvoice ? {} : { f: `SUM(F${firstExcelRow}:F${lastExcelRow})` }),
    v: totalInvoice,
    z: CURRENCY_FORMAT,
    s: totalStyle('right'),
  })

  ws['!autofilter'] = {
    ref: `${cellRef(headerRow, 0)}:${cellRef(headerRow + sorted.length, lastCol)}`,
  }

  finalizeSheet(
    ws,
    totalRow,
    lastCol,
    SEMESTER_COLUMNS.map((c) => c.width),
    rowHeights,
    merges,
  )
  return ws
}

function buildSummarySheet(
  year: YearFilter,
  filterLabel: string,
  exportedAt: string,
  s1: Project[],
  s2: Project[],
): WorkSheet {
  const ws: WorkSheet = {}
  const lastCol = 5
  const merges: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }> = []
  const rowHeights: Record<number, number> = {}
  const yearLabel = year === 'all' ? 'All Years' : String(year)

  const allProjects = [...s1, ...s2]
  const uniqueClientCount = new Set(allProjects.map((p) => p.client).filter(Boolean)).size
  const totalInvoice = sumUniqueInvoiceAmount(allProjects)
  const s1Total = sumUniqueInvoiceAmount(s1)
  const s2Total = sumUniqueInvoiceAmount(s2)

  writeBanner(
    ws,
    lastCol,
    `Client Tracking — Summary (${yearLabel})`,
    `Filter: ${filterLabel}  |  Exported: ${exportedAt}`,
    merges,
    rowHeights,
  )

  // 3 KPI Cards (rows 3–4 -> Excel rows 4–5)
  const kpis = [
    { startCol: 0, endCol: 1, label: 'TOTAL CLIENTS', value: uniqueClientCount, z: INTEGER_FORMAT },
    { startCol: 2, endCol: 3, label: 'TOTAL PROJECTS', value: allProjects.length, z: INTEGER_FORMAT },
    { startCol: 4, endCol: 5, label: 'TOTAL INVOICE (RP)', value: totalInvoice, z: CURRENCY_FORMAT },
  ]
  rowHeights[3] = 20
  rowHeights[4] = 30
  rowHeights[5] = 12

  kpis.forEach((kpi) => {
    merges.push({ s: { r: 3, c: kpi.startCol }, e: { r: 3, c: kpi.endCol } })
    merges.push({ s: { r: 4, c: kpi.startCol }, e: { r: 4, c: kpi.endCol } })
    for (let c = kpi.startCol; c <= kpi.endCol; c++) {
      setCell(ws, 3, c, {
        t: 's',
        v: c === kpi.startCol ? kpi.label : '',
        s: {
          fill: fillStyle(COLORS.kpiBg),
          font: { name: 'Calibri', sz: 8.5, bold: true, color: { rgb: COLORS.kpiLabel } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: {
            top: MED_BORDER,
            left: c === kpi.startCol ? THIN_BORDER : undefined,
            right: c === kpi.endCol ? THIN_BORDER : undefined,
          },
        },
      })
      setCell(ws, 4, c, {
        t: c === kpi.startCol ? 'n' : 's',
        v: c === kpi.startCol ? kpi.value : '',
        ...(c === kpi.startCol ? { z: kpi.z } : {}),
        s: {
          fill: fillStyle(COLORS.kpiBg),
          font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: COLORS.kpiValue } },
          alignment: { vertical: 'center', horizontal: 'center' },
          border: {
            bottom: THIN_BORDER,
            left: c === kpi.startCol ? THIN_BORDER : undefined,
            right: c === kpi.endCol ? THIN_BORDER : undefined,
          },
        },
      })
    }
  })

  // Section 1: Semester Breakdown (rows 6–10 -> Excel rows 7–11)
  writeSectionHeader(ws, 6, lastCol, 'Semester Breakdown', merges, rowHeights)
  writeTableHeader(
    ws,
    7,
    [
      { label: 'Semester', align: 'left' },
      { label: 'Period', align: 'center' },
      { label: 'Projects', align: 'right' },
      { label: 'Clients', align: 'right' },
      { label: 'Total Invoice (Rp)', align: 'right' },
      { label: 'Share (%)', align: 'right' },
    ],
    rowHeights,
  )

  const semRows = [
    {
      label: 'Semester 1',
      period: year === 'all' ? 'Jan – Jun (All)' : `Jan – Jun ${year}`,
      projects: s1.length,
      clients: new Set(s1.map((p) => p.client).filter(Boolean)).size,
      total: s1Total,
    },
    {
      label: 'Semester 2',
      period: year === 'all' ? 'Jul – Des (All)' : `Jul – Des ${year}`,
      projects: s2.length,
      clients: new Set(s2.map((p) => p.client).filter(Boolean)).size,
      total: s2Total,
    },
  ]

  semRows.forEach((d, idx) => {
    const r = 8 + idx
    const excelR = r + 1
    rowHeights[r] = 22
    const fill = idx % 2 === 1 ? fillStyle(COLORS.zebraBg) : undefined
    const share = totalInvoice > 0 ? d.total / totalInvoice : 0

    setCell(ws, r, 0, {
      t: 's',
      v: d.label,
      s: baseStyle({ fill, font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: COLORS.bodyText } } }),
    })
    setCell(ws, r, 1, { t: 's', v: d.period, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'center' } }) })
    setCell(ws, r, 2, { t: 'n', v: d.projects, z: INTEGER_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 3, { t: 'n', v: d.clients, z: INTEGER_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 4, { t: 'n', v: d.total, z: CURRENCY_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 5, { t: 'n', f: `IF($E$11=0,0,E${excelR}/$E$11)`, v: share, z: PERCENT_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
  })

  rowHeights[10] = 24
  setCell(ws, 10, 0, { t: 's', v: 'TOTAL', s: totalStyle('left') })
  setCell(ws, 10, 1, { t: 's', v: yearLabel, s: totalStyle('center') })
  setCell(ws, 10, 2, { t: 'n', f: 'SUM(C9:C10)', v: allProjects.length, z: INTEGER_FORMAT, s: totalStyle('right') })
  setCell(ws, 10, 3, { t: 'n', v: uniqueClientCount, z: INTEGER_FORMAT, s: totalStyle('right') })
  setCell(ws, 10, 4, { t: 'n', v: totalInvoice, z: CURRENCY_FORMAT, s: totalStyle('right') })
  setCell(ws, 10, 5, { t: 'n', f: 'IF($E$11=0,0,SUM(F9:F10))', v: totalInvoice > 0 ? 1 : 0, z: PERCENT_FORMAT, s: totalStyle('right') })
  rowHeights[11] = 12

  // Section 2: Service Breakdown (rows 12–17 -> Excel rows 13–18)
  writeSectionHeader(ws, 12, lastCol, 'Service Breakdown', merges, rowHeights)
  writeTableHeader(
    ws,
    13,
    [
      { label: 'Service', align: 'left' },
      { label: 'S1', align: 'right' },
      { label: 'S2', align: 'right' },
      { label: 'Total', align: 'right' },
      { label: 'Total Invoice (Rp)', align: 'right' },
      { label: 'Share (%)', align: 'right' },
    ],
    rowHeights,
  )

  const serviceTypes: Project['type'][] = ['architecture', 'civil', 'interior']
  serviceTypes.forEach((type, idx) => {
    const r = 14 + idx
    const excelR = r + 1
    rowHeights[r] = 22
    const fill = idx % 2 === 1 ? fillStyle(COLORS.zebraBg) : undefined
    const s1Count = s1.filter((p) => p.type === type).length
    const s2Count = s2.filter((p) => p.type === type).length
    const typeTotal = sumUniqueInvoiceAmount(allProjects.filter((p) => p.type === type))
    const share = totalInvoice > 0 ? typeTotal / totalInvoice : 0
    const badge = SERVICE_BADGE_COLORS[type]

    setCell(ws, r, 0, {
      t: 's',
      v: SERVICE_LABELS[type],
      s: baseStyle({
        fill: fillStyle(badge.bg),
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: badge.text } },
      }),
    })
    setCell(ws, r, 1, { t: 'n', v: s1Count, z: INTEGER_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 2, { t: 'n', v: s2Count, z: INTEGER_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 3, { t: 'n', f: `B${excelR}+C${excelR}`, v: s1Count + s2Count, z: INTEGER_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 4, { t: 'n', v: typeTotal, z: CURRENCY_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
    setCell(ws, r, 5, { t: 'n', f: `IF($E$18=0,0,E${excelR}/$E$18)`, v: share, z: PERCENT_FORMAT, s: baseStyle({ fill, alignment: { vertical: 'center', horizontal: 'right' } }) })
  })

  rowHeights[17] = 24
  setCell(ws, 17, 0, { t: 's', v: 'TOTAL', s: totalStyle('left') })
  setCell(ws, 17, 1, { t: 'n', f: 'SUM(B15:B17)', v: s1.length, z: INTEGER_FORMAT, s: totalStyle('right') })
  setCell(ws, 17, 2, { t: 'n', f: 'SUM(C15:C17)', v: s2.length, z: INTEGER_FORMAT, s: totalStyle('right') })
  setCell(ws, 17, 3, { t: 'n', f: 'SUM(D15:D17)', v: allProjects.length, z: INTEGER_FORMAT, s: totalStyle('right') })
  setCell(ws, 17, 4, { t: 'n', v: totalInvoice, z: CURRENCY_FORMAT, s: totalStyle('right') })
  setCell(ws, 17, 5, { t: 'n', f: 'IF($E$18=0,0,SUM(F15:F17))', v: totalInvoice > 0 ? 1 : 0, z: PERCENT_FORMAT, s: totalStyle('right') })

  finalizeSheet(ws, 17, lastCol, [18, 20, 12, 12, 22, 14], rowHeights, merges)
  return ws
}

export async function exportClientTrackingExcel({
  year,
  serviceFilter,
  s1,
  s2,
}: ExportClientTrackingParams): Promise<void> {
  const XLSX = await import('xlsx-js-style')
  const filterLabel = SERVICE_FILTER_LABELS[serviceFilter]
  const exportedAt = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date())

  const yearLabel = year === 'all' ? 'All_Years' : String(year)
  const periodLabel = year === 'all' ? '(All Years)' : String(year)

  const wb = XLSX.utils.book_new()
  wb.Props = {
    Title: `Client Tracking ${year === 'all' ? 'All Years' : year} (${filterLabel})`,
    Author: 'RH-ERP',
    CreatedDate: new Date(),
  }

  XLSX.utils.book_append_sheet(
    wb,
    buildSummarySheet(year, filterLabel, exportedAt, s1, s2),
    'Summary',
  )
  XLSX.utils.book_append_sheet(
    wb,
    buildSemesterSheet(
      'Semester 1',
      `Jan – Jun ${periodLabel}`,
      filterLabel,
      exportedAt,
      s1,
    ),
    'Semester 1',
  )
  XLSX.utils.book_append_sheet(
    wb,
    buildSemesterSheet(
      'Semester 2',
      `Jul – Des ${periodLabel}`,
      filterLabel,
      exportedAt,
      s2,
    ),
    'Semester 2',
  )

  const safeFilter = filterLabel.replace(/\s+/g, '_')
  XLSX.writeFile(wb, `Client_Tracking_${yearLabel}_${safeFilter}.xlsx`)
}
