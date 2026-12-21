import { describe, expect, it } from 'vitest'
import { buildWorkloadData } from './statistics'

describe('buildWorkloadData', () => {
  it('buckets unassigned civil and architecture projects and applies invoice discounts', () => {
    const result = buildWorkloadData(
      [{ id: 'u1', name: 'Andi', division: 'architecture' }],
      [
        {
          type: 'architecture',
          assignee: 'u1',
          expand: {
            client: { company_name: 'Client A' },
            invoice_id: { total_amount: 100_000_000, discount_percent: 10 },
          },
        },
        {
          type: 'architecture',
          assignee: 'unknown-user',
          expand: {
            client: { company_name: 'Client B' },
            invoice_id: { total_amount: 20_000_000 },
          },
        },
        {
          type: 'civil',
          expand: {
            client: { company_name: 'Client C' },
            invoice_id: { total_amount: 50_000_000 },
          },
        },
      ]
    )

    expect(result.architecture.totalCount).toBe(2)
    expect(result.architecture.totalValue).toBe(110_000_000)
    expect(result.architecture.data.find((d) => d.name === 'Andi')?.value).toBe(90_000_000)
    expect(result.architecture.data.find((d) => d.name === 'Unassigned')?.count).toBe(1)

    expect(result.civil.totalCount).toBe(1)
    expect(result.civil.data.find((d) => d.name === 'Unassigned')?.value).toBe(50_000_000)
  })
})
