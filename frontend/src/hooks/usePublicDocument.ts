import { useQuery } from '@tanstack/react-query'
import { pb } from '@/lib/pocketbase'

const ALLOWED_DOC_TYPES = ['invoices', 'quotations'] as const
type AllowedDocType = (typeof ALLOWED_DOC_TYPES)[number]

const PUBLIC_FIELDS: Record<AllowedDocType, string> = {
  invoices: [
    'id',
    'type',
    'active_termin',
    'invoice_number',
    'date',
    'project_area',
    'price_per_meter',
    'total_amount',
    'discount_percent',
    'items',
    'bank_details',
    'expand.client_id.company_name',
    'expand.client_id.salutation',
    'expand.client_id.address',
    'expand.client_id.phone',
  ].join(','),
  quotations: [
    'id',
    'quotation_number',
    'project_area',
    'price_per_meter',
    'discount_percent',
    'bank_details',
    'expand.client_id.company_name',
    'expand.client_id.salutation',
    'expand.client_id.address',
  ].join(','),
}

export function usePublicDocument(
  docType: string | undefined,
  id: string | undefined
) {
  const isValidDocType = ALLOWED_DOC_TYPES.includes(docType as AllowedDocType)

  return useQuery({
    queryKey: ['public-doc', docType, id],
    queryFn: async () => {
      if (!isValidDocType) throw new Error('Invalid document type')
      const validType = docType as AllowedDocType
      return await pb.collection(validType).getOne(id as string, {
        expand: 'client_id',
        fields: PUBLIC_FIELDS[validType],
      })
    },
    retry: false,
    enabled: !!docType && !!id && isValidDocType,
  })
}
