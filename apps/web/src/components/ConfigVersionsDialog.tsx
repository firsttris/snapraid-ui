import { useQuery } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { getConfigVersions } from '../lib/api/filesystem'
import { linesToRestore } from '../lib/config-diff'
import { cn, formatRelativeTime } from '../lib/utils'
import * as m from '../paraglide/messages'
import { getLocale } from '../paraglide/runtime'
import { ErrorAlert } from './ErrorAlert'
import { errorMessage } from './Feedback'
import { LoadingHint } from './Skeleton'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

interface ConfigVersionsDialogProps {
  configPath: string
  current: string
  isRestoring: boolean
  onRestore: (content: string) => void
  onClose: () => void
}

/**
 * Earlier versions of the snapraid.conf with what going back changes
 */
export const ConfigVersionsDialog = ({
  configPath,
  current,
  isRestoring,
  onRestore,
  onClose,
}: ConfigVersionsDialogProps) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['config-versions', configPath],
    queryFn: () => getConfigVersions(configPath),
    staleTime: 0,
  })
  const versions = (data ?? [])
    .map((version) => ({
      ...version,
      changes: linesToRestore(current, version.content),
    }))
    .filter((version) => version.changes.length > 0)

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{m.config_versions_title()}</DialogTitle>
          <DialogDescription>{m.config_versions_intro()}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? (
            <LoadingHint>{m.config_versions_loading()}</LoadingHint>
          ) : error ? (
            <ErrorAlert error={errorMessage(error)} />
          ) : versions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {m.config_versions_none()}
            </p>
          ) : (
            <ul className="divide-y">
              {versions.map((version) => (
                <li
                  key={version.id}
                  data-testid="config-version"
                  className="flex flex-col gap-2 py-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="text-sm font-medium"
                      title={new Date(version.replacedAt).toLocaleString()}
                    >
                      {m.config_versions_until({
                        time: formatRelativeTime(
                          version.replacedAt,
                          getLocale(),
                        ),
                      })}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isRestoring}
                      onClick={() => onRestore(version.content)}
                    >
                      <Undo2 />
                      {m.config_versions_restore()}
                    </Button>
                  </div>
                  <ul className="rounded-md bg-muted px-2.5 py-2 font-mono text-xs">
                    {version.changes.map(({ kind, line }) => (
                      <li
                        key={kind + line}
                        className={cn(
                          'break-all',
                          kind === 'back' ? 'text-green-700' : 'text-red-700',
                        )}
                      >
                        {kind === 'back' ? '+' : '−'} {line}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
