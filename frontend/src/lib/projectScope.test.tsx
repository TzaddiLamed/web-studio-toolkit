import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectScope } from '../app/ProjectScope'
import { mockApi } from '../test/utils'
import { useJob } from './hooks'
import { projectSwitchTarget } from './projectScope'
import { useAppStore } from './store'

describe('projectSwitchTarget', () => {
  it('drops the job from the URL and keeps the tool and other params', () => {
    expect(projectSwitchTarget('/tools/batch-optimizer', '?job=abc')).toBe('/tools/batch-optimizer')
    expect(projectSwitchTarget('/tools/social-image', '?job=abc&mode=template')).toBe('/tools/social-image?mode=template')
    expect(projectSwitchTarget('/tools/watermark', '')).toBe('/tools/watermark')
  })
  it('leaves an open document for the tool’s list', () => {
    expect(projectSwitchTarget('/tools/wireframes/12', '')).toBe('/tools/wireframes')
    expect(projectSwitchTarget('/tools/sitemap/3/', '?job=x')).toBe('/tools/sitemap')
  })
  it('leaves the Dashboard alone', () => {
    expect(projectSwitchTarget('/', '')).toBe('/')
  })
})

/** A stand-in tool page with local state (like a file list) and the current URL. */
function FakeTool() {
  const [files, setFiles] = useState<string[]>([])
  const loc = useLocation()
  return (
    <div>
      <button onClick={() => setFiles(['photo.jpg', 'photo2.png'])}>Add files</button>
      <p data-testid="files">{files.length} files</p>
      <p data-testid="url">{loc.pathname + loc.search}</p>
    </div>
  )
}

function renderScoped(url: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <ProjectScope>
          <Routes>
            <Route path="/tools/:toolId" element={<FakeTool />} />
            <Route path="/tools/:toolId/:docId" element={<FakeTool />} />
          </Routes>
        </ProjectScope>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('<ProjectScope>', () => {
  beforeEach(() => useAppStore.setState({ projectId: 1, pendingFiles: null }))

  it('switching projects clears the page (files, job) instead of carrying it over', async () => {
    renderScoped('/tools/batch-optimizer?job=abc')
    await userEvent.click(screen.getByRole('button', { name: 'Add files' }))
    expect(screen.getByTestId('files')).toHaveTextContent('2 files')

    act(() => useAppStore.getState().setProjectId(2))
    expect(screen.getByTestId('files')).toHaveTextContent('0 files')
    expect(screen.getByTestId('url')).toHaveTextContent(/^\/tools\/batch-optimizer$/)
  })

  it('an open document goes back to the list of the new project', () => {
    renderScoped('/tools/wireframes/12')
    act(() => useAppStore.getState().setProjectId(null))
    expect(screen.getByTestId('url')).toHaveTextContent(/^\/tools\/wireframes$/)
  })

  it('clears files handed over from the Dashboard', () => {
    renderScoped('/tools/batch-optimizer')
    act(() => useAppStore.setState({ pendingFiles: [{ path: 'a.jpg', file: new File([], 'a.jpg') }] }))
    act(() => useAppStore.getState().setProjectId(3))
    expect(useAppStore.getState().pendingFiles).toBeNull()
  })

  it('re-selecting the same project changes nothing', async () => {
    renderScoped('/tools/batch-optimizer?job=abc')
    await userEvent.click(screen.getByRole('button', { name: 'Add files' }))
    act(() => useAppStore.getState().setProjectId(1))
    expect(screen.getByTestId('files')).toHaveTextContent('2 files')
    expect(screen.getByTestId('url')).toHaveTextContent('?job=abc')
  })
})

describe('useJob', () => {
  afterEach(() => vi.unstubAllGlobals())

  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
  const job = (project_id: number | null) => ({ id: 'j1', tool: 'batch-optimizer', project_id, status: 'done', total: 1, completed: 1, succeeded: 1, failed: 0, results: [], summary: {}, extra: {}, error: null, created_at: 0, finished_at: 1, download_url: null })

  it('shows a job of the active project', async () => {
    useAppStore.setState({ projectId: 5 })
    mockApi({ '/api/jobs/j1': job(5) })
    const { result } = renderHook(() => useJob('j1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.id).toBe('j1')
  })

  it('never shows a job from another project (old link, Back button)', async () => {
    useAppStore.setState({ projectId: 5 })
    mockApi({ '/api/jobs/j1': job(7) })
    const { result } = renderHook(() => useJob('j1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeUndefined()
  })

  it('"No project" only shows jobs without a project', async () => {
    useAppStore.setState({ projectId: null })
    mockApi({ '/api/jobs/j1': job(2) })
    const { result } = renderHook(() => useJob('j1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeUndefined()
  })
})
