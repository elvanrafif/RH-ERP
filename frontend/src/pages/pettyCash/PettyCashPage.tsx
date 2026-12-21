import { useMemo, useState } from 'react'
import { Plus, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/shared/PageHeader'
import { useAllPettyCashEntries, usePettyCashList } from '@/hooks/usePettyCash'
import { calculatePettyCashBalance } from '@/lib/pettyCash/balance'
import type { PettyCashEntry } from '@/types/pettyCash'
import { CreatePettyCashDialog } from './components/CreatePettyCashDialog'
import { PettyCashTable } from './components/PettyCashTable'

export default function PettyCashPage() {
  const [createOpen, setCreateOpen] = useState(false)
  const { data: periods = [], isLoading } = usePettyCashList()
  const entriesQuery = useAllPettyCashEntries(periods.length > 0)

  const balances = useMemo(() => {
    const grouped = new Map<string, PettyCashEntry[]>()
    for (const entry of entriesQuery.data ?? []) {
      const list = grouped.get(entry.petty_cash_id)
      if (list) list.push(entry)
      else grouped.set(entry.petty_cash_id, [entry])
    }
    return Object.fromEntries(
      periods.map((period) => [
        period.id,
        calculatePettyCashBalance(
          period.initial_balance,
          grouped.get(period.id) ?? []
        ),
      ])
    )
  }, [periods, entriesQuery.data])

  return (
    <div className="flex h-full flex-col p-4 md:p-8">
      <PageHeader
        icon={<Wallet className="h-6 w-6 text-primary" />}
        title="Petty Cash"
        description="Track petty cash periods, expenses, and top-ups."
        action={<Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" />Create Petty Cash</Button>}
      />
      <PettyCashTable
        periods={periods}
        balances={balances}
        isLoading={isLoading || (periods.length > 0 && entriesQuery.isLoading)}
      />
      <CreatePettyCashDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  )
}
