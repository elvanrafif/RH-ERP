import { useQuery } from '@tanstack/react-query'
import { pb } from '@/lib/pocketbase'
import { getInvoiceGrandTotal, parseTermType } from '@/lib/invoicing/termCalculation'
import type { TermItem } from '@/lib/invoicing/termCalculation'

type ProjectType = 'architecture' | 'civil' | 'interior'

export function useProjectInvoiceStats(projectType: ProjectType) {
  const { data, isLoading } = useQuery({
    queryKey: ['project-invoice-stats', projectType],
    queryFn: async () => {
      const records = await pb.collection('projects').getFullList({
        filter: `type = '${projectType}' && invoice_id != '' && status != 'done' && status != 'finish' && status != 'cancelled'`,
        expand: 'invoice_id',
        fields:
          'id,invoice_id,expand.invoice_id.total_amount,expand.invoice_id.discount_percent,expand.invoice_id.items',
      })

      let potentialRevenue = 0
      let realizationRevenue = 0
      const seenInvoiceIds = new Set<string>()

      for (const project of records) {
        const invoice = project.expand?.invoice_id
        if (!invoice) continue

        const invoiceId = project.invoice_id as string | undefined
        if (invoiceId) {
          if (seenInvoiceIds.has(invoiceId)) continue
          seenInvoiceIds.add(invoiceId)
        }

        const items: TermItem[] = invoice.items ?? []
        const extraWorksTotal = items
          .filter(
            (item) => parseTermType(item.percent, item.termType).type === 'extra_works'
          )
          .reduce((sum, item) => sum + (Number(item.amount) || 0), 0)

        potentialRevenue += getInvoiceGrandTotal(invoice) + extraWorksTotal

        for (const item of items) {
          if (
            item.status === 'Success' &&
            item.paymentDate &&
            item.paymentDate !== ''
          ) {
            realizationRevenue += Number(item.amount) || 0
          }
        }
      }

      return { potentialRevenue, realizationRevenue }
    },
  })

  return {
    potentialRevenue: data?.potentialRevenue ?? 0,
    realizationRevenue: data?.realizationRevenue ?? 0,
    isLoading,
  }
}
