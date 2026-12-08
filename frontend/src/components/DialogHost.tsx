import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { useDialogs, type DialogRequest } from '../lib/dialogs'
import { Modal } from './Modal'
import { Button, TextInput } from './ui'

/** Shows confirmDialog() / promptDialog() requests (lib/dialogs.ts), one at a time. */
export function DialogHost() {
  const current = useDialogs((s) => s.queue[0])
  const close = useDialogs((s) => s.close)
  if (!current) return null
  // key: a fresh component per request, so prompt state never leaks between dialogs
  return <Dialog key={current.id} req={current} done={() => close(current.id)} />
}

function Dialog({ req, done }: { req: DialogRequest; done: () => void }) {
  const [value, setValue] = useState(req.kind === 'prompt' ? (req.defaultValue ?? '') : '')
  const [touched, setTouched] = useState(false)

  const cancel = () => {
    if (req.kind === 'confirm') req.resolve(false)
    else req.resolve(null)
    done()
  }

  if (req.kind === 'confirm') {
    const ok = () => {
      req.resolve(true)
      done()
    }
    return (
      <Modal
        title={req.title}
        onClose={cancel}
        layer="top"
        footer={
          <>
            <Button onClick={cancel} autoFocus={req.danger} data-testid="dialog-cancel">
              {req.cancelLabel ?? 'Cancel'}
            </Button>
            <Button variant={req.danger ? 'dangerSolid' : 'primary'} onClick={ok} autoFocus={!req.danger} data-testid="dialog-confirm">
              {req.confirmLabel ?? 'OK'}
            </Button>
          </>
        }
      >
        <div className="flex gap-3">
          {req.danger && (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-red-50 text-red-600" aria-hidden>
              <TriangleAlert className="size-4.5" />
            </span>
          )}
          {req.message && <div className="space-y-2 text-sm whitespace-pre-line text-ink-soft">{req.message}</div>}
        </div>
      </Modal>
    )
  }

  const trimmed = value.trim()
  const problem = req.validate ? req.validate(value) : trimmed ? null : 'Please enter a value.'
  const submit = () => {
    setTouched(true)
    if (problem) return
    req.resolve(trimmed)
    done()
  }
  return (
    <Modal
      title={req.title}
      onClose={cancel}
      layer="top"
      footer={
        <>
          <Button onClick={cancel} data-testid="dialog-cancel">
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="prompt-form" disabled={!trimmed} data-testid="dialog-confirm">
            {req.confirmLabel ?? 'Save'}
          </Button>
        </>
      }
    >
      <form
        id="prompt-form"
        className="space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {req.message && <div className="pb-1 text-sm text-ink-soft">{req.message}</div>}
        <label className="block text-xs font-medium text-ink-soft">
          {req.label}
          <TextInput
            autoFocus
            className="mt-1.5"
            value={value}
            placeholder={req.placeholder}
            maxLength={req.maxLength ?? 200}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={touched && !!problem}
            data-testid="dialog-input"
          />
        </label>
        {touched && problem && (
          <p className="text-xs text-red-600" role="alert">
            {problem}
          </p>
        )}
      </form>
    </Modal>
  )
}
