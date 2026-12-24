import { RefreshCw } from 'lucide-react'
import { cn, formatRelativeTime } from '../../lib/utils'
import * as m from '../../paraglide/messages'
import { getLocale } from '../../paraglide/runtime'
import { Button } from '../ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'

/**
 * Age of the shown status with a button to read it again, for the page description
 */
export const StatusAge = ({
  timestamp,
  isLoading,
  disabled,
  onRefresh,
}: {
  timestamp: string | undefined
  isLoading: boolean
  disabled: boolean
  onRefresh: () => void
}) => (
  <span className="flex items-center gap-1">
    {timestamp && (
      <span title={new Date(timestamp).toLocaleString()}>
        {m.health_updated({
          time: formatRelativeTime(timestamp, getLocale()),
        })}
      </span>
    )}
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          onClick={onRefresh}
          disabled={disabled || isLoading}
          variant="ghost"
          size="icon-sm"
          className="size-7"
          aria-label={m.health_refresh()}
        >
          <RefreshCw className={cn('size-3.5', isLoading && 'animate-spin')} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{m.health_refresh()}</TooltipContent>
    </Tooltip>
  </span>
)
