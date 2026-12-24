import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { queryKeys } from '../hooks/queries'
import { saveLogRetention } from '../lib/api/logs'
import * as m from '../paraglide/messages'
import { errorMessage, useFeedback } from './Feedback'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'

interface LogRetentionDialogProps {
  retention: { maxFiles: number; maxAge: number }
  onClose: () => void
}

// An empty field means no limit, like 0 in the config
const toField = (limit: number) => (limit > 0 ? String(limit) : '')
const isValid = (field: string) => /^\d{0,5}$/.test(field)

/**
 * How many logs are kept and for how long
 */
export const LogRetentionDialog = ({
  retention,
  onClose,
}: LogRetentionDialogProps) => {
  const { toast } = useFeedback()
  const queryClient = useQueryClient()
  const [maxFiles, setMaxFiles] = useState(toField(retention.maxFiles))
  const [maxAge, setMaxAge] = useState(toField(retention.maxAge))
  const save = useMutation({
    mutationFn: () =>
      saveLogRetention({ maxFiles: Number(maxFiles), maxAge: Number(maxAge) }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.config })
      onClose()
    },
    onError: (error) => toast.error(errorMessage(error)),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{m.logs_retention_edit()}</DialogTitle>
            <DialogDescription>{m.logs_retention_intro()}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="log-max-files">
                {m.logs_retention_max_files()}
              </Label>
              <Input
                id="log-max-files"
                inputMode="numeric"
                value={maxFiles}
                onChange={(event) => setMaxFiles(event.target.value.trim())}
                placeholder={m.logs_retention_no_limit()}
                aria-invalid={!isValid(maxFiles)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="log-max-age">{m.logs_retention_max_age()}</Label>
              <Input
                id="log-max-age"
                inputMode="numeric"
                value={maxAge}
                onChange={(event) => setMaxAge(event.target.value.trim())}
                placeholder={m.logs_retention_no_limit()}
                aria-invalid={!isValid(maxAge)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {m.common_cancel()}
            </Button>
            <Button
              type="submit"
              disabled={
                !isValid(maxFiles) || !isValid(maxAge) || save.isPending
              }
            >
              {save.isPending && <Loader2 className="animate-spin" />}
              {m.common_save()}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
