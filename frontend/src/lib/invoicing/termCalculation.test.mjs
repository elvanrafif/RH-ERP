import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  parseTermType,
  recalculateTermItems,
  serializeTermType,
  updateTermItemType,
  formatTermPercent,
  isInvoiceFullyPaid,
  calculatePaidSummary,
  getInvoiceGrandTotal,
} from './termCalculation.ts'

describe('payment term types', () => {
  it('shows a dash in the invoice percent column for custom amount terms', () => {
    assert.equal(formatTermPercent('', 'custom_amount'), '-')
  })

  it('round-trips Custom Amount so the selection does not reset', () => {
    const storedValue = serializeTermType('custom_amount')

    assert.deepEqual(parseTermType(storedValue.percent, storedValue.termType), {
      type: 'custom_amount',
      value: '',
    })
    assert.equal(storedValue.percent, '')
  })

  it('recognizes existing DP, settlement, percentage, and empty values', () => {
    assert.equal(parseTermType('DP').type, 'fixed_dp')
    assert.equal(parseTermType('Pelunasan').type, 'settlement')
    assert.deepEqual(parseTermType('50%'), { type: 'percentage', value: '50' })
    assert.equal(parseTermType('').type, 'percentage')
  })

  it('clears a custom amount when changing to an empty percentage term', () => {
    const updated = updateTermItemType(
      {
        ...serializeTermType('custom_amount'),
        amount: 300_000,
      },
      'percentage'
    )

    assert.deepEqual(updated, { percent: '', amount: 0 })
  })
})

describe('recalculateTermItems', () => {
  it('preserves a custom amount and deducts it from a following settlement', () => {
    const result = recalculateTermItems(
      [
        { name: 'Custom', ...serializeTermType('custom_amount'), amount: 300_000 },
        { name: 'Settlement', percent: 'Pelunasan', amount: 0 },
      ],
      1_000_000,
      'sipil'
    )

    assert.deepEqual(result.map((item) => item.amount), [300_000, 700_000])
  })

  it('updates a following settlement after a custom amount is edited', () => {
    const items = [
      { ...serializeTermType('custom_amount'), amount: 300_000 },
      { percent: 'Settlement', amount: 700_000 },
    ]
    const editedItems = items.map((item, index) =>
      index === 0 ? { ...item, amount: 450_000 } : item
    )

    const result = recalculateTermItems(editedItems, 1_000_000, 'sipil')

    assert.deepEqual(result.map((item) => item.amount), [450_000, 550_000])
  })

  it('keeps a saved custom amount unchanged when the invoice total changes', () => {
    const savedItems = JSON.parse(
      JSON.stringify([
        {
          name: 'Custom',
          ...serializeTermType('custom_amount'),
          amount: 300_000,
        },
      ])
    )

    assert.equal(
      recalculateTermItems(savedItems, 2_000_000, 'interior')[0].amount,
      300_000
    )
  })

  it('does not allow a negative settlement when prior custom terms exceed the total', () => {
    const result = recalculateTermItems(
      [
        { ...serializeTermType('custom_amount'), amount: 1_200_000 },
        { percent: 'Settlement', amount: 0 },
      ],
      1_000_000,
      'sipil'
    )

    assert.deepEqual(result.map((item) => item.amount), [1_200_000, 0])
  })

  it('recalculates existing percentage, design DP, and settlement terms as before', () => {
    const result = recalculateTermItems(
      [
        { percent: 'DP', amount: 0 },
        { percent: '50%', amount: 0 },
        { percent: 'Pelunasan', amount: 0 },
      ],
      10_000_000,
      'design'
    )

    assert.deepEqual(result.map((item) => item.amount), [
      2_500_000,
      5_000_000,
      2_500_000,
    ])
  })

  it('continues to preserve an existing DP amount for non-design invoices', () => {
    const result = recalculateTermItems(
      [{ percent: 'DP', amount: 1_500_000 }],
      10_000_000,
      'sipil'
    )

    assert.equal(result[0].amount, 1_500_000)
  })
})


describe('isInvoiceFullyPaid', () => {
  // Laporan: invoice interior 3 termin, T1 & T2 paid, T3 custom amount diisi
  // lebih kecil dari sisa lalu di-set Paid. Dulu langsung FULLY PAID padahal
  // remaining payment masih ada.
  const underpaidInterior = () =>
    recalculateTermItems(
      [
        { name: 'Termin 1', percent: '40%', amount: 0, status: 'Success' },
        { name: 'Termin 2', percent: '30%', amount: 0, status: 'Success' },
        {
          name: 'Termin 3',
          ...serializeTermType('custom_amount'),
          amount: 1_000_000,
          status: 'Success',
        },
      ],
      10_000_000,
      'interior'
    )

  it('stays not fully paid while remaining payment is not 0', () => {
    const items = underpaidInterior()

    assert.ok(items.every((item) => item.status === 'Success'))
    assert.equal(isInvoiceFullyPaid(items, 10_000_000), false)
  })

  it('becomes fully paid when the term covers the remaining balance', () => {
    const items = recalculateTermItems(
      [
        { name: 'Termin 1', percent: '40%', amount: 0, status: 'Success' },
        { name: 'Termin 2', percent: '30%', amount: 0, status: 'Success' },
        {
          name: 'Termin 3',
          ...serializeTermType('custom_amount'),
          amount: 3_000_000,
          status: 'Success',
        },
      ],
      10_000_000,
      'interior'
    )

    assert.equal(isInvoiceFullyPaid(items, 10_000_000), true)
  })

  it('is not fully paid while any term is still unpaid', () => {
    const items = [
      { percent: '40%', amount: 4_000_000, status: 'Success' },
      { percent: '60%', amount: 6_000_000 },
    ]

    assert.equal(isInvoiceFullyPaid(items, 10_000_000), false)
  })

  it('is not fully paid for an empty term list', () => {
    assert.equal(isInvoiceFullyPaid([], 10_000_000), false)
  })

  it('falls back to term status when the grand total is not set', () => {
    const items = [{ percent: '100%', amount: 0, status: 'Success' }]

    assert.equal(isInvoiceFullyPaid(items, 0), true)
    assert.equal(isInvoiceFullyPaid([{ percent: '100%', amount: 0 }], 0), false)
  })
})

describe('overpayment', () => {
  // Client bisa transfer lebih dari kewajiban (mis. custom amount dibulatkan ke
  // atas). Invoice tetap lunas, tapi kelebihannya harus bisa dihitung supaya
  // bisa ditampilkan di paper dan tidak hilang dari catatan.
  const overpaid = () =>
    recalculateTermItems(
      [
        { percent: '40%', amount: 0, status: 'Success' },
        { percent: '30%', amount: 0, status: 'Success' },
        {
          ...serializeTermType('custom_amount'),
          amount: 3_500_000,
          status: 'Success',
        },
      ],
      10_000_000,
      'interior'
    )

  it('reports a negative remaining payment when the client overpaid', () => {
    const items = overpaid()
    const { remainingPayment } = calculatePaidSummary(items, 10_000_000)

    assert.equal(remainingPayment, -500_000)
  })

  it('still treats an overpaid invoice as fully paid', () => {
    assert.equal(isInvoiceFullyPaid(overpaid(), 10_000_000), true)
  })

  it('has no overpayment when the amount matches exactly', () => {
    const items = recalculateTermItems(
      [
        { percent: '40%', amount: 0, status: 'Success' },
        { percent: '60%', amount: 0, status: 'Success' },
      ],
      10_000_000,
      'interior'
    )

    assert.equal(calculatePaidSummary(items, 10_000_000).remainingPayment, 0)
  })

  it('has no overpayment while the invoice is still underpaid', () => {
    const items = recalculateTermItems(
      [
        { percent: '40%', amount: 0, status: 'Success' },
        { percent: '60%', amount: 0 },
      ],
      10_000_000,
      'interior'
    )

    assert.equal(
      calculatePaidSummary(items, 10_000_000).remainingPayment,
      6_000_000
    )
  })
})

describe('getInvoiceGrandTotal', () => {
  it('returns base total_amount when there is no discount', () => {
    assert.equal(getInvoiceGrandTotal({ total_amount: 100_000_000 }), 100_000_000)
    assert.equal(
      getInvoiceGrandTotal({ total_amount: 100_000_000, discount_percent: 0 }),
      100_000_000
    )
  })

  it('applies discount_percent when greater than 0', () => {
    assert.equal(
      getInvoiceGrandTotal({ total_amount: 100_000_000, discount_percent: 10 }),
      90_000_000
    )
  })

  it('handles missing or null invoice safely and falls back to amount', () => {
    assert.equal(getInvoiceGrandTotal(null), 0)
    assert.equal(getInvoiceGrandTotal(undefined), 0)
    assert.equal(
      getInvoiceGrandTotal({ amount: 50_000_000, discount_percent: 20 }),
      40_000_000
    )
  })
})

describe('extra_works handling', () => {
  it('does not reduce a following settlement when extra_works appears before it', () => {
    const result = recalculateTermItems(
      [
        { percent: '40%', amount: 0 },
        { percent: '', termType: 'extra_works', amount: 15_000_000 },
        { percent: 'Settlement', amount: 0 },
      ],
      100_000_000,
      'interior'
    )

    assert.equal(result[0].amount, 40_000_000)
    assert.equal(result[1].amount, 15_000_000)
    assert.equal(result[2].amount, 60_000_000)
  })
})
