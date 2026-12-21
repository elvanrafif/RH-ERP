import { describe, expect, it, vi } from 'vitest'
import type { Project } from '@/types'

vi.mock('@/lib/pocketbase', () => ({ pb: {} }))

import { sumUniqueInvoiceAmount } from './useClientTracking'

describe('sumUniqueInvoiceAmount', () => {
  it('deduplicates shared invoice_id and applies discount_percent', () => {
    const projects = [
      {
        id: 'p1',
        expand: {
          invoice_id: {
            id: 'inv-1',
            invoice_number: 'INV-1',
            total_amount: 100_000_000,
            discount_percent: 10,
            items: [],
            type: 'design',
          },
        },
      },
      {
        id: 'p2',
        expand: {
          invoice_id: {
            id: 'inv-1',
            invoice_number: 'INV-1',
            total_amount: 100_000_000,
            discount_percent: 10,
            items: [],
            type: 'design',
          },
        },
      },
      {
        id: 'p3',
        expand: {
          invoice_id: {
            id: 'inv-2',
            invoice_number: 'INV-2',
            total_amount: 40_000_000,
            items: [],
            type: 'sipil',
          },
        },
      },
    ] as unknown as Project[]

    expect(sumUniqueInvoiceAmount(projects)).toBe(130_000_000)
  })
})
