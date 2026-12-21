import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { pb } from '@/lib/pocketbase'
import { buildInvoiceRevenueData } from '@/lib/invoicing/revenueStats'
import type { InvoiceRevenueData } from '@/lib/invoicing/revenueStats'

export function useInvoiceRevenue(
  filter: string,
  appliedStart: string,
  appliedEnd: string
) {
  const query = useQuery({
    queryKey: ['document-invoices'],
    queryFn: () =>
      pb.collection('invoices').getFullList({
        sort: '-updated',
        expand: 'client_id',
      }),
    staleTime: 1000 * 60 * 5,
  })

  const data = useMemo<InvoiceRevenueData | undefined>(() => {
    if (!query.data) return undefined
    return buildInvoiceRevenueData(query.data, filter, appliedStart, appliedEnd)
  }, [query.data, filter, appliedStart, appliedEnd])

  return { ...query, data }
}
