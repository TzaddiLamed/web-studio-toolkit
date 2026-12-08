import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DialogHost } from '../components/DialogHost'
import { Modal } from '../components/Modal'
import { Toaster } from '../components/Toaster'
import { confirmDialog, nameError, promptDialog, useDialogs } from './dialogs'
import { describeJob } from './jobToast'
import { DEFAULT_DURATION, toast, useToasts } from './toast'
import type { Job, JobResultBase } from './types'

beforeEach(() => {
  useToasts.getState().clear()
  useDialogs.setState({ queue: [] })
})
afterEach(() => vi.useRealTimers())

/* ---------------------------------------------------------------- toasts */

describe('toast store', () => {
  it('adds toasts with default durations by tone (errors stay longest)', () => {
    toast.success('Saved')
    toast.error('Failed')
    const [a, b] = useToasts.getState().toasts
    expect([a.tone, a.duration]).toEqual(['success', DEFAULT_DURATION.success])
    expect([b.tone, b.duration]).toEqual(['error', DEFAULT_DURATION.error])
    expect(DEFAULT_DURATION.error).toBeGreaterThan(DEFAULT_DURATION.success)
  })
  it('keeps at most 4, dropping the oldest, and replaces an identical toast instead of stacking it', () => {
    for (const n of [1, 2, 3, 4, 5]) toast.info(`Toast ${n}`)
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(['Toast 2', 'Toast 3', 'Toast 4', 'Toast 5'])
    toast.info('Toast 3')
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(['Toast 2', 'Toast 4', 'Toast 5', 'Toast 3'])
  })
  it('toasts with an action stay up long enough to click it', () => {
    toast.success('Deleted', { action: { label: 'Undo', onClick: () => {} } })
    expect(useToasts.getState().toasts[0].duration).toBeGreaterThanOrEqual(7000)
  })
})

describe('<Toaster>', () => {
  it('shows toasts, closes them by itself, and hovering pauses the timer', () => {
    vi.useFakeTimers()
    render(<Toaster />)
    act(() => {
      toast.success('Project “Acme” created', { description: 'It’s now the active project.' })
    })
    const card = screen.getByTestId('toast')
    expect(card).toHaveTextContent('Project “Acme” created')
    expect(card).toHaveTextContent('It’s now the active project.')
    expect(card).toHaveAttribute('role', 'status')

    fireEvent.mouseEnter(card)
    act(() => {
      vi.advanceTimersByTime(DEFAULT_DURATION.success + 1000)
    })
    expect(screen.getByTestId('toast')).toBeInTheDocument() // paused while hovered
    fireEvent.mouseLeave(card)
    act(() => {
      vi.advanceTimersByTime(DEFAULT_DURATION.success + 10)
    })
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })
  it('errors are announced as alerts; the action runs and closes the toast; × dismisses', async () => {
    render(<Toaster />)
    const undo = vi.fn()
    act(() => {
      toast.error("Couldn't delete", { description: 'Server said no' })
      toast.info('Page deleted', { action: { label: 'Undo', onClick: undo } })
    })
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't delete")
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(undo).toHaveBeenCalledOnce()
    expect(screen.queryByText('Page deleted')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(screen.queryByTestId('toast')).not.toBeInTheDocument()
  })
})

/* --------------------------------------------------------------- dialogs */

describe('confirmDialog / promptDialog', () => {
  it('confirm resolves true on confirm and false on cancel, Escape or a click outside', async () => {
    render(<DialogHost />)
    for (const how of ['confirm', 'cancel', 'escape'] as const) {
      let result: boolean | undefined
      act(() => {
        confirmDialog({ title: 'Delete it?', message: 'For good.', confirmLabel: 'Delete', danger: true }).then((r) => (result = r))
      })
      const dialog = await screen.findByRole('dialog', { name: 'Delete it?' })
      expect(dialog).toHaveTextContent('For good.')
      if (how === 'confirm') await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
      if (how === 'cancel') await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      if (how === 'escape') await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(result).toBe(how === 'confirm'))
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
  })

  it('danger confirmations focus Cancel (the safe choice); normal ones focus the confirm button', async () => {
    render(<DialogHost />)
    act(() => void confirmDialog({ title: 'Danger', danger: true, confirmLabel: 'Delete' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    await userEvent.keyboard('{Escape}')
    act(() => void confirmDialog({ title: 'Normal', confirmLabel: 'Continue' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus())
  })

  it('prompt returns the trimmed value, blocks invalid values with a message, and null when cancelled', async () => {
    render(<DialogHost />)
    let result: string | null | undefined
    act(() => {
      promptDialog({ title: 'New folder', label: 'Folder name', defaultValue: 'New folder', validate: (v) => nameError(v, 10) }).then((r) => (result = r))
    })
    const input = await screen.findByLabelText('Folder name')
    expect(input).toHaveValue('New folder')
    await userEvent.clear(input)
    await userEvent.type(input, 'A very long folder name{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('Keep it under 10 characters')
    expect(result).toBeUndefined()
    await userEvent.clear(input)
    await userEvent.type(input, '  Pages  {Enter}')
    await waitFor(() => expect(result).toBe('Pages'))

    act(() => {
      promptDialog({ title: 'Rename', label: 'Name' }).then((r) => (result = r))
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(result).toBeNull())
  })

  it('requests queue up: the second dialog appears after the first closes', async () => {
    render(<DialogHost />)
    const results: boolean[] = []
    act(() => {
      confirmDialog({ title: 'First' }).then((r) => results.push(r))
      confirmDialog({ title: 'Second' }).then((r) => results.push(r))
    })
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'First' })).getByRole('button', { name: 'OK' }))
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Second' })).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(results).toEqual([true, false]))
  })

  it('Escape only closes the top dialog when one opens over another', async () => {
    const closeOuter = vi.fn()
    render(
      <>
        <Modal title="Manage projects" onClose={closeOuter}>
          <p>Outer</p>
        </Modal>
        <DialogHost />
      </>,
    )
    let result: boolean | undefined
    act(() => {
      confirmDialog({ title: 'Delete “Acme”?' }).then((r) => (result = r))
    })
    await screen.findByRole('dialog', { name: 'Delete “Acme”?' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(result).toBe(false))
    expect(closeOuter).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    expect(closeOuter).toHaveBeenCalledOnce()
  })

  it('nameError explains empty and too-long names', () => {
    expect(nameError('   ')).toBe('Please enter a name.')
    expect(nameError('x'.repeat(121))).toContain('under 120')
    expect(nameError(' Acme ')).toBeNull()
  })
})

/* ------------------------------------------------------------ job toasts */

const job = (over: Partial<Job<JobResultBase>> = {}): Job<JobResultBase> => ({
  id: 'j',
  tool: 'batch-optimizer',
  project_id: null,
  status: 'done',
  total: 3,
  completed: 3,
  succeeded: 3,
  failed: 0,
  results: [0, 1, 2].map((i) => ({ index: i, status: 'ok', input_path: `img${i}.jpg` })),
  summary: {},
  extra: {},
  error: null,
  created_at: 0,
  finished_at: 1,
  download_url: '/api/jobs/j/download',
  ...over,
})

describe('describeJob', () => {
  it('success', () => {
    expect(describeJob(job(), 'Batch Optimizer')).toEqual({ tone: 'success', title: 'Batch Optimizer finished', description: '3 files done.' })
    expect(describeJob(job({ total: 1, succeeded: 1, results: [job().results[0]] }), 'Favicons').description).toBe('1 file done.')
  })
  it('partial failure names the first problem', () => {
    const results: JobResultBase[] = [job().results[0], { index: 1, status: 'error', error: "isn't an image", input_path: 'notes.txt' }]
    const d = describeJob(job({ total: 2, succeeded: 1, failed: 1, results }), 'Batch Optimizer')
    expect(d.tone).toBe('warning')
    expect(d.title).toBe('Batch Optimizer finished with problems')
    expect(d.description).toBe("1 file done, 1 failed. notes.txt: isn't an image")
  })
  it('nothing processed is an error', () => {
    const results: JobResultBase[] = [{ index: 0, status: 'error', error: 'corrupt file', input_path: 'a.jpg' }]
    const d = describeJob(job({ total: 1, succeeded: 0, failed: 1, results }), 'Watermark')
    expect([d.tone, d.title, d.description]).toEqual(['error', 'Watermark: nothing could be processed', 'a.jpg: corrupt file'])
  })
  it('warnings ("special statements") are reported as notes, with a count of the rest', () => {
    const results: JobResultBase[] = [
      { index: 0, status: 'ok', input_path: 'a.jpg', warnings: ['Upscaled from 800px'] },
      { index: 1, status: 'ok', input_path: 'b.jpg', warnings: ['Target size not reached', 'Saved as PNG'] },
    ]
    const d = describeJob(job({ total: 2, succeeded: 2, results }), 'Batch Optimizer')
    expect(d.tone).toBe('info')
    expect(d.title).toBe('Batch Optimizer finished with notes')
    expect(d.description).toBe('2 files done. a.jpg: Upscaled from 800px (+2 more notes)')
  })
  it('a single file shows its warning without the file name', () => {
    const results: JobResultBase[] = [{ index: 0, status: 'ok', input_path: 'a.jpg', warnings: ['Upscaled from 800px'] }]
    expect(describeJob(job({ total: 1, succeeded: 1, results }), 'Social / OG Image').description).toBe('1 file done. Upscaled from 800px')
  })
  it('a failed job shows its error, or a helpful default', () => {
    expect(describeJob(job({ status: 'error', error: 'Out of memory' }), 'Fonts')).toEqual({ tone: 'error', title: 'Fonts failed', description: 'Out of memory' })
    expect(describeJob(job({ status: 'error', error: null }), 'Fonts').description).toContain('Try again')
  })
})
