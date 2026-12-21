import { useQuery } from '@tanstack/react-query'
import { pb } from '@/lib/pocketbase'
import { getInvoiceGrandTotal } from '@/lib/invoicing/termCalculation'
import type { Project } from '@/types'

export type ServiceFilter = 'all' | Project['type']
export type YearFilter = 'all' | number

function getDateValue(project: Project): string | undefined {
  return project.start_date || project.created || undefined
}

function getParsedDate(project: Project): Date | null {
  const dateStr = getDateValue(project)
  if (!dateStr) return null
  const date = new Date(dateStr)
  return Number.isNaN(date.getTime()) ? null : date
}

function getProjectYear(project: Project): number | null {
  const date = getParsedDate(project)
  return date ? date.getFullYear() : null
}

function getProjectSemester(project: Project): 1 | 2 | null {
  const date = getParsedDate(project)
  if (!date) return null
  const month = date.getMonth() + 1
  return month <= 6 ? 1 : 2
}

/**
 * Sum invoice amounts without double-counting when multiple projects share the same invoice_id.
 */
export function sumUniqueInvoiceAmount(projects: Project[]): number {
  const seenInvoiceIds = new Set<string>()
  let total = 0
  for (const p of projects) {
    const invoice = p.expand?.invoice_id
    if (!invoice?.id) continue
    if (seenInvoiceIds.has(invoice.id)) continue
    seenInvoiceIds.add(invoice.id)
    total += getInvoiceGrandTotal(invoice)
  }
  return total
}

function getClientSearchText(project: Project): string {
  const client = project.expand?.client
  if (!client) return ''
  return [client.company_name, client.contact_person, client.salutation]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

interface ClientTrackingRawData {
  projects: Project[]
  clientIdsWithInvoice: string[]
}

async function fetchClientTrackingData(): Promise<ClientTrackingRawData> {
  const [projects, invoices] = await Promise.all([
    pb.collection('projects').getFullList<Project>({
      expand: 'client,invoice_id',
      sort: '-created',
    }),
    pb.collection('invoices').getFullList<{ id: string; client_id?: string }>({
      fields: 'id,client_id',
    }),
  ])

  const clientIdsWithInvoice = Array.from(
    new Set(
      invoices
        .map((inv) => inv.client_id)
        .filter((id): id is string => Boolean(id)),
    ),
  )

  return { projects, clientIdsWithInvoice }
}

export function useClientTracking(
  yearFilter: YearFilter,
  serviceFilter: ServiceFilter = 'all',
  searchQuery = '',
) {
  // queryKey is intentionally filter-agnostic: data is fetched once and
  // filtered client-side so switching filters does not trigger extra requests.
  const { data, isLoading } = useQuery({
    queryKey: ['client-tracking'],
    queryFn: fetchClientTrackingData,
    staleTime: 1000 * 60 * 5,
  })

  const projects = data?.projects ?? []
  const invoicedClientSet = new Set(data?.clientIdsWithInvoice ?? [])

  // Only include projects whose client also exists in the invoices collection.
  const eligibleProjects = projects.filter(
    (p) => Boolean(p.client) && invoicedClientSet.has(p.client),
  )

  const availableYears = Array.from(
    new Set(
      eligibleProjects
        .map(getProjectYear)
        .filter((y): y is number => y !== null),
    ),
  ).sort((a, b) => b - a)

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const filteredProjects = eligibleProjects.filter((p) => {
    if (yearFilter !== 'all' && getProjectYear(p) !== yearFilter) return false
    if (serviceFilter !== 'all' && p.type !== serviceFilter) return false
    if (normalizedQuery && !getClientSearchText(p).includes(normalizedQuery)) {
      return false
    }
    return true
  })

  const s1 = filteredProjects.filter((p) => getProjectSemester(p) === 1)
  const s2 = filteredProjects.filter((p) => getProjectSemester(p) === 2)

  return { s1, s2, availableYears, isLoading }
}
