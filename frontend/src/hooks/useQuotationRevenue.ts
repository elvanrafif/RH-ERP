import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { pb } from '@/lib/pocketbase'
import { buildQuotationRevenueData } from '@/lib/invoicing/quotationStats'
import type { QuotationRevenueData } from '@/lib/invoicing/quotationStats'

export function useQuotationRevenue(
  filter: string,
  appliedStart: string,
  appliedEnd: string
) {
  const query = useQuery({
    queryKey: ['document-quotations'],
    queryFn: () =>
      pb.collection('quotations').getFullList({
        sort: '-created',
        expand: 'client_id',
      }),
    staleTime: 1000 * 60 * 5,
  })

  const data = useMemo<QuotationRevenueData | undefined>(() => {
    if (!query.data) return undefined
    return buildQuotationRevenueData(
      query.data,
      filter,
      appliedStart,
      appliedEnd
    )
  }, [query.data, filter, appliedStart, appliedEnd])

  return { ...query, data }
}
