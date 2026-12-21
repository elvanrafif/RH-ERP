import { describe, expect, it } from 'vitest'
import {
  buildRevenueReportData,
  getInvoiceRevenue,
  getQuotationRevenue,
} from './reportCalculations'
import type { ReportInvoice, ReportPeriod, ReportQuotation } from './reportCalculations'

const marchPeriod: ReportPeriod = {
  granularity: 'monthly',
  year: 2026,
  month: 3,
  quarter: 1,
}

const invoices: ReportInvoice[] = [
  {
    id: 'inv-1',
    invoice_number: 'INV-DES-1',
    type: 'design',
    status: 'unpaid',
    items: [
      { percent: 'DP', amount: 5_000_000, status: 'Success', paymentDate: '2026-03-10' },
      { percent: 'Settlement', amount: 45_000_000, status: 'Pending', paymentDate: '' },
    ],
  },
  {
    id: 'inv-2',
    invoice_number: 'INV-SIP-1',
    type: 'sipil',
    status: 'paid',
    items: [
      { percent: '100%', amount: 20_000_000, status: 'Success', paymentDate: '2026-03-15' },
    ],
  },
]

const quotations: ReportQuotation[] = [
  {
    id: 'q-1',
    quotation_number: 'Q-202601-0001',
    status: 'paid',
    total_price: 10_000_000,
    created: '2026-01-12',
    paid_date: '2026-03-05',
  },
  {
    id: 'q-2',
    quotation_number: 'Q-202603-0002',
    status: 'paid',
    total_price: 4_000_000,
    created: '2026-03-20',
  },
  {
    id: 'q-3',
    quotation_number: 'Q-202603-0003',
    status: 'draft',
    total_price: 8_000_000,
    created: '2026-03-21',
  },
]

describe('reportCalculations', () => {
  it('sums only Success invoice terms inside the selected period', () => {
    expect(getInvoiceRevenue(invoices, marchPeriod, 'all')).toBe(25_000_000)
    expect(getInvoiceRevenue(invoices, marchPeriod, 'architecture')).toBe(5_000_000)
  })

  it('uses paid_date for quotation revenue and falls back to created when empty', () => {
    expect(getQuotationRevenue(quotations, marchPeriod)).toBe(14_000_000)
  })

  it('excludes global quotations when filtering by a specific division', () => {
    const allReport = buildRevenueReportData(invoices, quotations, marchPeriod, 'all')
    expect(allReport.statCards.quotationRevenue).toBe(14_000_000)
    expect(allReport.statCards.totalRevenue).toBe(39_000_000)
    expect(allReport.quotationRows).toHaveLength(2)

    const archReport = buildRevenueReportData(
      invoices,
      quotations,
      marchPeriod,
      'architecture'
    )
    expect(archReport.statCards.invoiceRevenue).toBe(5_000_000)
    expect(archReport.statCards.quotationRevenue).toBe(0)
    expect(archReport.statCards.totalRevenue).toBe(5_000_000)
    expect(archReport.quotationRows).toHaveLength(0)
  })
})
