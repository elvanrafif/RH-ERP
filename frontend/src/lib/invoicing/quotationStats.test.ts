import { describe, expect, it } from 'vitest'
import { buildQuotationRevenueData } from './quotationStats'

describe('buildQuotationRevenueData', () => {
  it('uses paid_date when available and falls back to created', () => {
    const result = buildQuotationRevenueData(
      [
        { id: '1', status: 'paid', total_price: 10_000_000, created: '2026-01-05', paid_date: '2026-03-10' },
        { id: '2', status: 'paid', total_price: 5_000_000, created: '2026-03-12' },
        { id: '3', status: 'draft', total_price: 99_000_000, created: '2026-03-15' },
      ],
      'custom',
      '2026-03-01',
      '2026-03-31'
    )

    expect(result.totalRealized).toBe(15_000_000)
    expect(result.topQuotations.map((q) => q.id)).toEqual(['1', '2'])
  })
})
