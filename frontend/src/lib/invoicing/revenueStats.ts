import { isWithinDateFilter } from './dateFilter'
import { PAYMENT_ITEM_STATUS } from '@/lib/constant'
import type { TermItem } from './termCalculation'

interface ChartEntry {
  name: string
  value: number
  color: string
  [key: string]: unknown
}

export interface InvoiceRecordLike {
  id: string
  invoice_number?: string
  type?: string
  category?: string
  division?: string
  total_amount?: number
  amount?: number
  updated?: string
  items?: TermItem[] | string | null
  expand?: {
    client_id?: { company_name?: string; name?: string }
    project_id?: { expand?: { client_id?: { company_name?: string; name?: string } } }
  }
}

export interface RealizedInvoiceItem extends InvoiceRecordLike {
  paidAmount: number
}

export interface InvoiceRevenueData {
  totalActual: number
  chartData: ChartEntry[]
  topInvoices: RealizedInvoiceItem[]
}

function parseInvoiceItems(raw: unknown): TermItem[] {
  if (Array.isArray(raw)) return raw as TermItem[]
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? (parsed as TermItem[]) : []
    } catch {
      return []
    }
  }
  return []
}

export function buildInvoiceRevenueData(
  invoices: InvoiceRecordLike[],
  filter: string,
  appliedStart: string,
  appliedEnd: string
): InvoiceRevenueData {
  const distribution = {
    architecture: 0,
    civil: 0,
    interior: 0,
    uncategorized: 0,
  }
  let totalActual = 0

  const realizedInvoices: RealizedInvoiceItem[] = []

  for (const inv of invoices) {
    const items = parseInvoiceItems(inv.items)
    if (items.length === 0) continue

    const paidAmount = items
      .filter((item) => {
        if (item.status !== PAYMENT_ITEM_STATUS.SUCCESS) return false
        const paymentDate = item.paymentDate || inv.updated || ''
        return isWithinDateFilter(paymentDate, filter, appliedStart, appliedEnd)
      })
      .reduce((sum, item) => sum + (Number(item.amount) || 0), 0)

    if (paidAmount <= 0) continue

    totalActual += paidAmount
    const category = String(inv.type || inv.category || inv.division || '')
      .toLowerCase()
      .trim()
    if (category === 'design') distribution.architecture += paidAmount
    else if (category === 'civil' || category === 'sipil')
      distribution.civil += paidAmount
    else if (category === 'interior') distribution.interior += paidAmount
    else distribution.uncategorized += paidAmount

    realizedInvoices.push({ ...inv, paidAmount })
  }

  const chartData: ChartEntry[] = [
    { name: 'Design', value: distribution.architecture, color: '#2b6cb0' },
    { name: 'Civil', value: distribution.civil, color: '#B45309' },
    { name: 'Interior', value: distribution.interior, color: '#047857' },
    { name: 'Other', value: distribution.uncategorized, color: '#94a3b8' },
  ].filter((item) => item.value > 0)

  const topInvoices = realizedInvoices
    .sort((a, b) => b.paidAmount - a.paidAmount)
    .slice(0, 5)

  return { totalActual, chartData, topInvoices }
}
