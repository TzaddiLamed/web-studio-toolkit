import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { DropZone } from '../components/DropZone'
import { FileList } from '../components/FileList'
import { useAppStore } from '../lib/store'
import { makeFile, mockApi, renderWithProviders } from '../test/utils'
import { TOOLS } from '../tools/registry'

beforeEach(() => {
  mockApi({ '/api/health': { status: 'ok', version: 't', features: { webp: true, avif: true, heic: true } } })
  useAppStore.setState({ paletteOpen: false, helpOpen: false, pendingFiles: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('app shell', () => {
  it('lists every tool in the sidebar, grouped by category', () => {
    renderWithProviders(<App />)
    const nav = screen.getByRole('navigation', { name: 'Tools' })
    for (const t of TOOLS) expect(within(nav).getByText(t.name)).toBeInTheDocument()
    for (const label of ['Images', 'Brand', 'Design', 'Handoff']) expect(within(nav).getByText(label)).toBeInTheDocument()
  })

  it('opens the command palette with Ctrl+K and filters tools', async () => {
    renderWithProviders(<App />)
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    const input = await screen.findByPlaceholderText(/Type a tool/)
    await userEvent.type(input, 'srcset')
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByText('Responsive Set')).toBeInTheDocument()
    expect(within(dialog).queryByText('Watermark')).not.toBeInTheDocument()
  })

  it('opens the how-to drawer with the tool guide', async () => {
    renderWithProviders(<App />, { route: '/tools/batch-optimizer' })
    await userEvent.click(await screen.findByRole('button', { name: /How to use/ }))
    const drawer = screen.getByRole('dialog', { name: 'How to use' })
    expect(within(drawer).getAllByText(/Batch Optimizer/).length).toBeGreaterThan(0)
  })


  it('shows a clear message when the backend is offline', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })))
    renderWithProviders(<App />)
    expect(await screen.findByText(/Backend offline/, {}, { timeout: 4000 })).toBeInTheDocument()
  })
})

describe('DropZone + FileList', () => {
  it('passes chosen files to onFiles', async () => {
    const onFiles = vi.fn()
    renderWithProviders(<DropZone onFiles={onFiles} testId="dz" />)
    await userEvent.upload(screen.getByTestId('dz-input'), [makeFile('a.jpg'), makeFile('b.png')])
    expect(onFiles).toHaveBeenCalledWith([expect.objectContaining({ path: 'a.jpg' }), expect.objectContaining({ path: 'b.png' })])
  })

  it('shows count, size and lets you remove files', async () => {
    const onRemove = vi.fn()
    renderWithProviders(<FileList files={[{ file: makeFile('a.jpg', 2048), path: 'a.jpg' }]} onRemove={onRemove} onClear={() => {}} rejected={2} />)
    expect(screen.getByTestId('file-count')).toHaveTextContent('1 file · 2.0 KB')
    expect(screen.getByText(/2 file\(s\) skipped/)).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Remove a.jpg'))
    expect(onRemove).toHaveBeenCalledWith('a.jpg')
  })
})

describe('dashboard', () => {
  it('suggests image tools for dropped images and hands the files over', async () => {
    renderWithProviders(<App />)
    await userEvent.upload(screen.getByTestId('dashboard-drop-input'), [makeFile('a.jpg')])
    const suggestions = await screen.findByTestId('suggestions')
    expect(within(suggestions).getByText('Batch Optimizer')).toBeInTheDocument()
    await userEvent.click(within(suggestions).getByText('Batch Optimizer'))
    // The tool opens with the file already added.
    await waitFor(() => expect(screen.getByTestId('file-count')).toHaveTextContent('1 file'))
  })
})

describe('batch optimizer page', () => {
  it('enables Optimize after adding files and starts a job', async () => {
    const fetchMock = mockApi({
      '/api/uploads': { upload_id: 'aaaaaaaaaaaa', files: [{ index: 0, path: 'a.jpg', size: 10 }] },
      '/api/tools/batch-optimizer': { id: 'job123', status: 'queued', results: [], total: 1, completed: 0, succeeded: 0, failed: 0, summary: {}, download_url: null },
      '/api/jobs/job123': {
        id: 'job123',
        tool: 'batch-optimizer',
        project_id: null,
        status: 'done',
        total: 1,
        completed: 1,
        succeeded: 1,
        failed: 0,
        summary: {},
        download_url: '/api/jobs/job123/download',
        results: [{ index: 0, status: 'ok', input_path: 'a.jpg', input_bytes: 1000, output_path: 'a.webp', output_bytes: 400, width: 10, height: 10, format: 'webp', warnings: [] }],
      },
    })
    useAppStore.setState({ projectId: null })
    renderWithProviders(<App />, { route: '/tools/batch-optimizer' })
    const run = await screen.findByTestId('run')
    expect(run).toBeDisabled()
    await userEvent.upload(screen.getByTestId('batch-drop-input'), [makeFile('a.jpg')])
    expect(run).toBeEnabled()
    await userEvent.click(run)
    expect(await screen.findByTestId('job-summary')).toHaveTextContent('60%')
    expect(screen.getByTestId('download-zip')).toBeInTheDocument()
    const startCall = fetchMock.mock.calls.find(([u]) => u === '/api/tools/batch-optimizer')!
    const body = JSON.parse(startCall[1]!.body as string)
    expect(body).toMatchObject({ upload_id: 'aaaaaaaaaaaa', settings: { format: 'webp' } })
  })

  it('warns when a sized resize mode is missing dimensions', async () => {
    renderWithProviders(<App />, { route: '/tools/batch-optimizer' })
    await userEvent.upload(await screen.findByTestId('batch-drop-input'), [makeFile('a.jpg')])
    await userEvent.selectOptions(screen.getByLabelText('Resize'), 'cover')
    expect(screen.getByText('Enter both a width and a height.')).toBeInTheDocument()
    expect(screen.getByTestId('run')).toBeDisabled()
  })
})
