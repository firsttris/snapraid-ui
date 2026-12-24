import type { SnapRaidCommand } from '@shared/types'
import { RefreshCw } from 'lucide-react'
import { getCommandDescription, getCommandLabel } from '../../lib/commands'
import { CommandMenu } from '../CommandMenu'
import { Button } from '../ui/button'

/**
 * Status, scrub, sync and the menu of the other commands, for the page header
 */
export const DashboardActions = ({
  onExecute,
  disabled,
  syncDue,
  hasPool,
}: {
  onExecute: (command: SnapRaidCommand) => void
  disabled: boolean
  syncDue: boolean
  hasPool: boolean
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <Button
      onClick={() => onExecute('scrub')}
      disabled={disabled}
      variant="outline"
      title={getCommandDescription('scrub')}
    >
      {getCommandLabel('scrub')}
    </Button>
    <Button
      onClick={() => onExecute('sync')}
      disabled={disabled}
      variant={syncDue ? 'success' : 'default'}
      title={getCommandDescription('sync')}
    >
      <RefreshCw />
      {getCommandLabel('sync')}
    </Button>
    <CommandMenu onSelect={onExecute} disabled={disabled} hasPool={hasPool} />
  </div>
)
