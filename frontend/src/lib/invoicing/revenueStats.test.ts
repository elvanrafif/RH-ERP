import { describe, expect, it } from 'vitest'
import { buildInvoiceRevenueData } from './revenueStats'

describe('buildInvoiceRevenueData', () => {
  it('counts only Success terms paid inside the date range, not full total_amount', () => {
    const result = buildInvoiceRevenueData(
      [
        {
          id: 'inv-1',
          type: 'design',
          total_amount: 100_000_000,
          items: [
            { percent: 'DP', amount: 10_000_000, status: 'Success', paymentDate: '2026-03-05' },
            { percent: 'Settlement', amount: 90_000_000, status: 'Pending' },
          ],
        },
        {
          id: 'inv-2',
          type: 'sipil',
          total_amount: 50_000_000,
          items: [
            { percent: '100%', amount: 50_000_000, status: 'Success', paymentDate: '2026-01-10' },
          ],
        },
      ],
      'custom',
      '2026-03-01',
      '2026-03-31'
    )

    expect(result.totalActual).toBe(10_000_000)
    expect(result.chartData).toEqual([
      { name: 'Design', value: 10_000_000, color: '#2b6cb0' },
    ])
    expect(result.topInvoices).toHaveLength(1)
    expect(result.topInvoices[0].paidAmount).toBe(10_000_000)
  })
})
