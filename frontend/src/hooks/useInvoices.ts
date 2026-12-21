import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { pb } from '@/lib/pocketbase'
import { escapePbFilter } from '@/lib/helpers'
import { getTemplateByType } from '@/pages/invoices/template'
import type { InvoiceFilters } from './useInvoiceFilters'
import { INVOICE_SORT_OPTIONS } from '@/pages/invoices/invoiceSortOptions'
import { INVOICE_DEFAULT_BANK } from '@/lib/constant'
import type { Invoice } from '@/types'

export type InvoiceType = 'design' | 'sipil' | 'interior'

export interface CreateInvoicePayload {
  type: InvoiceType
  clientId: string
}

interface UseInvoicesOptions {
  filters: InvoiceFilters
  page: number
}

/**
 * Single resource hook for invoices — handles data fetching and mutations.
 * Navigation after create is intentionally NOT handled here — pass onSuccess
 * to createInvoice() from the calling page to keep routing concerns out of data hooks.
 */
export function useInvoices({ filters, page }: UseInvoicesOptions) {
  const queryClient = useQueryClient()

  const { data: invoiceData, isLoading } = useQuery({
    queryKey: [
      'invoices',
      page,
      filters.debouncedSearch,
      filters.activeTab,
      filters.filterTermin,
      filters.filterPaymentMonth,
      filters.filterSettled,
      filters.sortBy,
    ],
    queryFn: () => {
      const filterParts: string[] = []

      if (filters.debouncedSearch) {
        const q = escapePbFilter(filters.debouncedSearch)
        filterParts.push(
          `(title ~ "${q}" || invoice_number ~ "${q}" || client_id.company_name ~ "${q}")`
        )
      }
      if (filters.activeTab !== 'all') {
        filterParts.push(`type = "${filters.activeTab}"`)
      }
      if (filters.filterTermin !== 'all') {
        filterParts.push(`active_termin = "${filters.filterTermin}"`)
      }
      if (filters.filterPaymentMonth) {
        filterParts.push(`payment_dates ?~ "${filters.filterPaymentMonth}"`)
      }
      if (filters.filterSettled !== 'all') {
        filterParts.push(`is_fully_paid = ${filters.filterSettled === 'settled'}`)
      }

      const sortOption = INVOICE_SORT_OPTIONS.find((o) => o.value === filters.sortBy)
      const sortParam = sortOption?.sortParam ?? '-created'

      return pb.collection('invoices').getList(page, 50, {
        sort: sortParam,
        expand: 'client_id',
        filter: filterParts.join(' && '),
      })
    },
    placeholderData: (prev) => prev,
  })

  const createMutation = useMutation({
    mutationFn: async ({ type, clientId }: CreateInvoicePayload) => {
      const prefix = type.toUpperCase().substring(0, 3)
      const period = new Date().toISOString().slice(0, 7).replace('-', '')
      const suffix = Math.random().toString(36).substring(2, 7).toUpperCase()

      return await pb.collection('invoices').create({
        invoice_number: `INV-${prefix}-${period}-${suffix}`,
        client_id: clientId,
        type,
        date: new Date(),
        status: 'unpaid',
        active_termin: '1',
        price_per_meter: 200000,
        project_area: 0,
        total_amount: 0,
        bank_details: INVOICE_DEFAULT_BANK[type],
        items: getTemplateByType(type),
      })
    },
    onSuccess: () => {
      toast.success('Invoice created!')
      queryClient.invalidateQueries({ queryKey: ['invoices'] })
    },
    onError: () => toast.error('Failed to create invoice'),
  })

  return {
    invoices: invoiceData?.items ?? [],
    isLoading,
    totalPages: invoiceData?.totalPages ?? 1,
    totalItems: invoiceData?.totalItems ?? 0,
    createInvoice: createMutation.mutate,
    isCreating: createMutation.isPending,
  }
}

export function useLinkedInvoices(
  type: InvoiceType,
  clientId: string,
  enabled: boolean
) {
  const { data: linkedInvoices = [] } = useQuery({
    queryKey: ['invoices-for-project', type, clientId],
    queryFn: () =>
      pb.collection('invoices').getFullList<Invoice>({
        filter: `type = "${type}" && client_id = "${clientId}"`,
        expand: 'client_id',
        fields: 'id,invoice_number,expand.client_id.company_name',
        sort: '-created',
      }),
    enabled,
  })
  return { linkedInvoices }
}
