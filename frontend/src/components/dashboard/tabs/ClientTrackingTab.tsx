// frontend/src/components/dashboard/tabs/ClientTrackingTab.tsx
import { useState } from 'react'
import { Download, Loader2, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useClientTracking } from '@/hooks/useClientTracking'
import type { ServiceFilter, YearFilter } from '@/hooks/useClientTracking'
import { exportClientTrackingExcel } from '@/pages/clientTracking/exportClientTrackingExcel'
import { logger } from '@/lib/logger'
import { SemesterCard } from './SemesterCard'

const SERVICE_FILTER_OPTIONS: Array<{ value: ServiceFilter; label: string }> = [
  { value: 'all', label: 'All Projects' },
  { value: 'architecture', label: 'Design' },
  { value: 'civil', label: 'Build' },
  { value: 'interior', label: 'Interior' },
]

export function ClientTrackingTab() {
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState<YearFilter>(currentYear)
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const { s1, s2, availableYears, isLoading } = useClientTracking(
    year,
    serviceFilter,
    searchQuery,
  )

  const yearOptions = availableYears.length > 0 ? availableYears : [currentYear]
  const totalProjects = s1.length + s2.length
  const periodSuffix = year === 'all' ? '(All Years)' : String(year)

  const handleExport = async () => {
    setIsExporting(true)
    try {
      await exportClientTrackingExcel({ year, serviceFilter, s1, s2 })
      toast.success('Excel berhasil di-export.')
    } catch (error) {
      logger.error('Failed to export client tracking Excel:', error)
      toast.error('Gagal export Excel. Silakan coba lagi.')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 bg-white p-4 rounded-xl border border-slate-200/60 shadow-sm">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 pointer-events-none" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client name..."
            className="pl-9"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={serviceFilter}
            onValueChange={(val) => setServiceFilter(val as ServiceFilter)}
          >
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SERVICE_FILTER_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={String(year)}
            onValueChange={(val) =>
              setYear(val === 'all' ? 'all' : Number(val))
            }
          >
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Years</SelectItem>
              {yearOptions.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            onClick={handleExport}
            disabled={isLoading || isExporting || totalProjects === 0}
          >
            {isExporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Download className="mr-2 h-4 w-4" />
            )}
            {isExporting ? 'Exporting...' : 'Export Excel'}
          </Button>
        </div>
      </div>

      {/* Two-column semester cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SemesterCard
          title="Semester 1"
          dateRange={`Jan – Jun ${periodSuffix}`}
          projects={s1}
          isLoading={isLoading}
        />
        <SemesterCard
          title="Semester 2"
          dateRange={`Jul – Des ${periodSuffix}`}
          projects={s2}
          isLoading={isLoading}
        />
      </div>
    </div>
  )
}
