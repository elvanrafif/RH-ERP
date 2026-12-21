import { formatRupiah } from '@/lib/helpers'
import type { PettyCash, PettyCashEntry } from '@/types/pettyCash'
import type { PettyCashBalance } from './balance'

// --- Layout constants (A4 portrait, mm) ---
const PAGE_WIDTH = 210
const PAGE_HEIGHT = 297
const MARGIN = 14
const CONTENT_W = PAGE_WIDTH - MARGIN * 2 // 182
const CONTENT_RIGHT = PAGE_WIDTH - MARGIN // 196
const FOOTER_RULE_Y = PAGE_HEIGHT - 14 // 283
const CONTENT_BOTTOM = FOOTER_RULE_Y - 7 // 276

// Table column positions & widths (sum + gaps = 182mm, aligned to CONTENT_RIGHT)
const COLS = {
  no: { x: MARGIN, w: 7 }, // 14..21
  date: { x: 23, w: 19 }, // 23..42
  type: { x: 44, w: 17 }, // 44..61
  person: { x: 64, w: 27 }, // 64..91
  purpose: { x: 94, w: 66 }, // 94..160
  amount: { x: 163, w: 33 }, // 163..196 (right-aligned)
} as const

const TABLE_HEADER_H = 8
const ROW_PAD_TOP = 2.8
const ROW_PAD_BOTTOM = 2.8
const LINE_H_BODY = 3.6
const LINE_H_NOTES = 3.1
const PURPOSE_NOTES_GAP = 1.1

// Color palette (Minimal Light Editorial, emerald-teal accent)
type RGB = readonly [number, number, number]

const COLOR = {
  ink: [15, 23, 42] as RGB, // slate-900
  text: [51, 65, 85] as RGB, // slate-700
  muted: [100, 116, 139] as RGB, // slate-500
  subtle: [148, 163, 184] as RGB, // slate-400
  ruleStrong: [30, 41, 59] as RGB, // slate-800
  border: [226, 232, 240] as RGB, // slate-200
  surface: [248, 250, 252] as RGB, // slate-50
  accent: [16, 132, 92] as RGB, // emerald-teal
  emeraldText: [21, 128, 61] as RGB, // green-700
  emeraldBg: [236, 253, 245] as RGB, // emerald-50
  redText: [185, 28, 28] as RGB, // red-700
  redBg: [254, 242, 242] as RGB, // red-50
}

function formatMoney(value: number): string {
  // Normalize NBSP from Intl so jsPDF Helvetica width/alignment stays exact.
  return formatRupiah(value).replace(/\u00a0/g, ' ')
}

function formatDateShort(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
  })
}

function buildSafeFilename(name: string): string {
  const slug = name
    .trim()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
  return `petty-cash-${slug || 'report'}.pdf`
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

export async function exportPettyCashReport(
  period: PettyCash,
  entries: PettyCashEntry[],
  balance: PettyCashBalance
) {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })

  const sorted = [...entries].sort(
    (a, b) =>
      new Date(a.transaction_date).getTime() -
      new Date(b.transaction_date).getTime()
  )

  const generatedLabel = formatDateShort(new Date().toISOString())
  const isOpen = period.status === 'open'
  const isNegative = balance.balance < 0

  const setColor = (c: RGB) => pdf.setTextColor(c[0], c[1], c[2])
  const setFill = (c: RGB) => pdf.setFillColor(c[0], c[1], c[2])
  const setDraw = (c: RGB) => pdf.setDrawColor(c[0], c[1], c[2])

  const fitFontSize = (
    text: string,
    maxWidth: number,
    startSize: number,
    minSize = 7
  ): number => {
    let size = startSize
    pdf.setFontSize(size)
    while (size > minSize && pdf.getTextWidth(text) > maxWidth) {
      size -= 0.5
      pdf.setFontSize(size)
    }
    return size
  }

  // ---- Page 1 Light Editorial Header ----
  const drawReportHeader = (): number => {
    // Thin top accent bar (emerald segment + soft neutral rule)
    setFill(COLOR.ink)
    pdf.rect(MARGIN, MARGIN, CONTENT_W, 0.9, 'F')
    setFill(COLOR.accent)
    pdf.rect(MARGIN, MARGIN, 34, 0.9, 'F')

    const top = MARGIN + 8

    // Status pill (top right)
    const statusText = isOpen ? 'OPEN' : 'CLOSED'
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(6.6)
    const badgeW = pdf.getTextWidth(statusText) + 8
    const badgeH = 5.4
    const badgeX = CONTENT_RIGHT - badgeW
    setFill(isOpen ? COLOR.emeraldBg : COLOR.surface)
    setDraw(isOpen ? COLOR.emeraldText : COLOR.border)
    pdf.setLineWidth(0.22)
    pdf.roundedRect(badgeX, top - 0.8, badgeW, badgeH, 2.7, 2.7, 'FD')
    setColor(isOpen ? COLOR.emeraldText : COLOR.muted)
    pdf.text(statusText, badgeX + badgeW / 2, top + 2.8, { align: 'center' })

    // Generated date below status pill
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(7)
    setColor(COLOR.subtle)
    pdf.text(`Generated ${generatedLabel}`, CONTENT_RIGHT, top + 9.8, {
      align: 'right',
    })

    // Eyebrow label
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(7.2)
    setColor(COLOR.accent)
    pdf.text('PETTY CASH REPORT', MARGIN, top + 2.2)

    // Period title (wraps cleanly if long)
    const titleMaxW = CONTENT_W - badgeW - 14
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(17.5)
    setColor(COLOR.ink)
    const titleLines = pdf.splitTextToSize(period.name, titleMaxW) as string[]
    const titleY = top + 10
    titleLines.forEach((line, i) => {
      pdf.text(line, MARGIN, titleY + i * 6.8)
    })

    // Minimal metadata: transaction count only
    const metaY = titleY + (titleLines.length - 1) * 6.8 + 5.6
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8.2)
    setColor(COLOR.muted)
    pdf.text(pluralize(sorted.length, 'transaction'), MARGIN, metaY)

    // ---- Open Horizontal KPI Strip (no boxes, hairline dividers only) ----
    const stripTop = metaY + 7
    const stripH = 18.5
    const colW = CONTENT_W / 4

    setDraw(COLOR.border)
    pdf.setLineWidth(0.25)
    pdf.line(MARGIN, stripTop, CONTENT_RIGHT, stripTop)
    pdf.line(MARGIN, stripTop + stripH, CONTENT_RIGHT, stripTop + stripH)

    const kpis: Array<{
      label: string
      value: string
      color: RGB
      emphasize?: boolean
      note?: string
    }> = [
      {
        label: 'INITIAL BALANCE',
        value: formatMoney(period.initial_balance),
        color: COLOR.ink,
      },
      {
        label: 'TOTAL TOP-UP',
        value: formatMoney(balance.totalTopup),
        color: COLOR.emeraldText,
      },
      {
        label: 'TOTAL SPENT',
        value: formatMoney(balance.totalSpent),
        color: COLOR.redText,
      },
      {
        label: 'REMAINING BALANCE',
        value: formatMoney(balance.balance),
        color: isNegative ? COLOR.redText : COLOR.ink,
        emphasize: true,
        note: isNegative ? 'Over budget' : undefined,
      },
    ]

    kpis.forEach((kpi, i) => {
      const colX = MARGIN + i * colW
      const textX = i === 0 ? colX : colX + 5
      const maxTextW = i === 0 ? colW - 5 : colW - 8

      if (i > 0) {
        setDraw(COLOR.border)
        pdf.setLineWidth(0.22)
        pdf.line(colX, stripTop + 3.5, colX, stripTop + stripH - 3.5)
      }

      if (kpi.emphasize) {
        setFill(isNegative ? COLOR.redText : COLOR.accent)
        pdf.rect(colX, stripTop, colW, 0.7, 'F')
      }

      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(6.2)
      setColor(COLOR.subtle)
      pdf.text(kpi.label, textX, stripTop + 6.2)

      pdf.setFont('helvetica', 'bold')
      const baseSize = kpi.emphasize ? 12 : 11
      const valSize = fitFontSize(kpi.value, maxTextW, baseSize, 7.5)
      pdf.setFontSize(valSize)
      setColor(kpi.color)
      pdf.text(kpi.value, textX, stripTop + (kpi.note ? 12.2 : 13.2))

      if (kpi.note) {
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(6.2)
        setColor(COLOR.redText)
        pdf.text(kpi.note, textX, stripTop + 16.2)
      }
    })

    // Section heading above ledger
    const sectionY = stripTop + stripH + 9.5
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(7.2)
    setColor(COLOR.muted)
    pdf.text('TRANSACTIONS', MARGIN, sectionY)

    return sectionY + 3
  }

  // ---- Compact header for continuation pages ----
  const drawContinuationHeader = (): number => {
    setFill(COLOR.accent)
    pdf.rect(MARGIN, MARGIN, 18, 0.8, 'F')
    setFill(COLOR.border)
    pdf.rect(MARGIN + 18, MARGIN, CONTENT_W - 18, 0.8, 'F')

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(8.5)
    setColor(COLOR.ink)
    const label = pdf.splitTextToSize(
      `Petty Cash Report - ${period.name}`,
      CONTENT_W - 32
    ) as string[]
    pdf.text(label[0], MARGIN, MARGIN + 6)

    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(7)
    setColor(COLOR.subtle)
    pdf.text('Continued', CONTENT_RIGHT, MARGIN + 6, { align: 'right' })

    return MARGIN + 9.5
  }

  // ---- Light Editorial Table Header ----
  const drawTableHeader = (top: number): number => {
    setFill(COLOR.surface)
    pdf.rect(MARGIN, top, CONTENT_W, TABLE_HEADER_H, 'F')

    // Subtle top rule & crisp bottom rule
    setDraw(COLOR.border)
    pdf.setLineWidth(0.22)
    pdf.line(MARGIN, top, CONTENT_RIGHT, top)

    setDraw(COLOR.ruleStrong)
    pdf.setLineWidth(0.45)
    pdf.line(MARGIN, top + TABLE_HEADER_H, CONTENT_RIGHT, top + TABLE_HEADER_H)

    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(6.6)
    setColor(COLOR.text)
    const baseline = top + TABLE_HEADER_H / 2 + 1.05

    pdf.text('#', COLS.no.x + 1.5, baseline)
    pdf.text('DATE', COLS.date.x, baseline)
    pdf.text('TYPE', COLS.type.x, baseline)
    pdf.text('PERSON', COLS.person.x, baseline)
    pdf.text('PURPOSE / NOTES', COLS.purpose.x, baseline)
    pdf.text('AMOUNT', COLS.amount.x + COLS.amount.w - 1, baseline, {
      align: 'right',
    })

    return top + TABLE_HEADER_H
  }

  // ---- Footer across all pages ----
  const drawFooters = () => {
    const pageCount = pdf.getNumberOfPages()
    for (let i = 1; i <= pageCount; i++) {
      pdf.setPage(i)
      setDraw(COLOR.border)
      pdf.setLineWidth(0.22)
      pdf.line(MARGIN, FOOTER_RULE_Y, CONTENT_RIGHT, FOOTER_RULE_Y)

      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7)
      setColor(COLOR.subtle)
      const footerLeft = pdf.splitTextToSize(
        `Petty Cash Report  |  ${period.name}`,
        CONTENT_W - 40
      ) as string[]
      pdf.text(footerLeft[0], MARGIN, FOOTER_RULE_Y + 4.8)
      pdf.text(
        `Page ${i} of ${pageCount}`,
        CONTENT_RIGHT,
        FOOTER_RULE_Y + 4.8,
        { align: 'right' }
      )
    }
  }

  // ---- Render Report ----
  const tableStartY = drawReportHeader()
  let y = drawTableHeader(tableStartY)

  if (sorted.length === 0) {
    const emptyH = 24
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(8.5)
    setColor(COLOR.muted)
    pdf.text('No transactions recorded for this period.', PAGE_WIDTH / 2, y + 13, {
      align: 'center',
    })
    y += emptyH
    setDraw(COLOR.border)
    pdf.setLineWidth(0.22)
    pdf.line(MARGIN, y, CONTENT_RIGHT, y)
  } else {
    sorted.forEach((entry, index) => {
      const isExpense = entry.type === 'expense'
      const personText = entry.person_name?.trim() || '-'
      const purposeText = entry.purpose?.trim() || (entry.notes?.trim() ? '' : '-')
      const notesText = entry.notes?.trim() || ''

      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7.8)
      const personLines = pdf.splitTextToSize(personText, COLS.person.w) as string[]
      const purposeLines = purposeText
        ? (pdf.splitTextToSize(purposeText, COLS.purpose.w) as string[])
        : []

      pdf.setFontSize(6.9)
      const notesLines = notesText
        ? (pdf.splitTextToSize(notesText, COLS.purpose.w) as string[])
        : []

      const purposeBlockH =
        purposeLines.length * LINE_H_BODY +
        (purposeLines.length > 0 && notesLines.length > 0 ? PURPOSE_NOTES_GAP : 0) +
        notesLines.length * LINE_H_NOTES

      const personBlockH = personLines.length * LINE_H_BODY
      const contentH = Math.max(4.6, personBlockH, purposeBlockH)
      const rowH = ROW_PAD_TOP + contentH + ROW_PAD_BOTTOM

      if (y + rowH > CONTENT_BOTTOM) {
        pdf.addPage()
        y = drawTableHeader(drawContinuationHeader())
      }

      // Subtle zebra fill on odd rows (open editorial look, no outer box borders)
      if (index % 2 === 1) {
        setFill(COLOR.surface)
        pdf.rect(MARGIN, y, CONTENT_W, rowH, 'F')
      }

      const baseline = y + ROW_PAD_TOP + 2.7

      // #
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7.2)
      setColor(COLOR.subtle)
      pdf.text(String(index + 1), COLS.no.x + 1.5, baseline)

      // Date
      pdf.setFontSize(7.7)
      setColor(COLOR.text)
      pdf.text(formatDateShort(entry.transaction_date), COLS.date.x, baseline)

      // Type pill badge
      const pillW = 14.5
      const pillH = 4.2
      const pillY = baseline - 3.05
      setFill(isExpense ? COLOR.redBg : COLOR.emeraldBg)
      pdf.roundedRect(COLS.type.x, pillY, pillW, pillH, 1.4, 1.4, 'F')
      pdf.setFont('helvetica', 'bold')
      pdf.setFontSize(6.2)
      setColor(isExpense ? COLOR.redText : COLOR.emeraldText)
      pdf.text(
        isExpense ? 'Expense' : 'Top-up',
        COLS.type.x + pillW / 2,
        pillY + 2.95,
        { align: 'center' }
      )

      // Person
      pdf.setFont('helvetica', 'normal')
      pdf.setFontSize(7.7)
      setColor(COLOR.text)
      personLines.forEach((line, i) => {
        pdf.text(line, COLS.person.x, baseline + i * LINE_H_BODY)
      })

      // Purpose & Notes stacked cleanly
      let purposeCursorY = baseline
      if (purposeLines.length > 0) {
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(7.8)
        setColor(COLOR.ink)
        purposeLines.forEach((line) => {
          pdf.text(line, COLS.purpose.x, purposeCursorY)
          purposeCursorY += LINE_H_BODY
        })
      }
      if (notesLines.length > 0) {
        if (purposeLines.length > 0) {
          purposeCursorY += PURPOSE_NOTES_GAP - (LINE_H_BODY - LINE_H_NOTES)
        }
        pdf.setFont('helvetica', 'normal')
        pdf.setFontSize(6.9)
        setColor(COLOR.muted)
        notesLines.forEach((line) => {
          pdf.text(line, COLS.purpose.x, purposeCursorY)
          purposeCursorY += LINE_H_NOTES
        })
      }

      // Amount (right-aligned, signed & color-coded)
      const amountLabel = `${isExpense ? '- ' : '+ '}${formatMoney(entry.amount)}`
      pdf.setFont('helvetica', 'bold')
      const amountSize = fitFontSize(amountLabel, COLS.amount.w - 2, 7.8, 6.2)
      pdf.setFontSize(amountSize)
      setColor(isExpense ? COLOR.redText : COLOR.emeraldText)
      pdf.text(amountLabel, COLS.amount.x + COLS.amount.w - 1, baseline, {
        align: 'right',
      })

      y += rowH
      const isLast = index === sorted.length - 1
      setDraw(isLast ? COLOR.ruleStrong : COLOR.border)
      pdf.setLineWidth(isLast ? 0.35 : 0.2)
      pdf.line(MARGIN, y, CONTENT_RIGHT, y)
    })
  }

  drawFooters()
  pdf.save(buildSafeFilename(period.name))
}
