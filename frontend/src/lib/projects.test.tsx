import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProjectManager } from '../app/ProjectManager'
import { ProjectSwitcher } from '../app/ProjectSwitcher'
import { DialogHost } from '../components/DialogHost'
import { mockApi, renderWithProviders } from '../test/utils'
import { deleteWarning, projectUsage } from './projects'
import { useAppStore } from './store'
import { useToasts } from './toast'
import type { Project } from './types'

const project = (over: Partial<Project> = {}): Project => ({
  id: 1,
  name: 'Acme',
  created_at: '2026-12-01T00:00:00',
  archived: false,
  archived_at: null,
  documents: 0,
  jobs: 0,
  presets: 0,
  ...over,
})

describe('projectUsage', () => {
  it('summarizes documents and jobs, with correct plurals', () => {
    expect(projectUsage(project())).toBe('Empty')
    expect(projectUsage(project({ documents: 1 }))).toBe('1 document')
    expect(projectUsage(project({ documents: 3, jobs: 1 }))).toBe('3 documents · 1 job')
    expect(projectUsage(project({ jobs: 12 }))).toBe('12 jobs')
  })
})

describe('deleteWarning', () => {
  it('names everything that will be deleted and what is kept', () => {
    const text = deleteWarning(project({ documents: 2, jobs: 5, presets: 1 }))
    expect(text).toContain('2 documents (style guides, sitemaps, wireframes) and 5 jobs in its history')
    expect(text).toContain('1 preset will be kept')
    expect(text).toContain("can't be undone")
    expect(text).toContain('use Archive instead')
  })
  it('says so when the project is empty, and skips the archive tip for archived projects', () => {
    const text = deleteWarning(project({ archived: true }))
    expect(text).toContain('It has no documents or jobs.')
    expect(text).not.toContain('preset')
    expect(text).not.toContain('Archive instead')
  })
})

describe('Manage projects', () => {
  let calls: { url: string; method: string; body: unknown }[]
  let projects: Project[]

  beforeEach(() => {
    calls = []
    projects = [project({ id: 1, name: 'Acme', documents: 2, jobs: 3 }), project({ id: 2, name: 'Typo' }), project({ id: 3, name: 'Old Co', archived: true, archived_at: '2026-11-01' })]
    mockApi({
      '/api/projects': (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        const body = init?.body ? JSON.parse(String(init.body)) : undefined
        calls.push({ url, method, body })
        if (method === 'GET') return url.includes('archived=all') ? projects : projects.filter((p) => !p.archived)
        if (method === 'POST') {
          const p = project({ id: 99, name: body.name })
          projects = [...projects, p]
          return p
        }
        const id = Number(url.split('/').pop())
        if (method === 'DELETE') {
          projects = projects.filter((p) => p.id !== id)
          return null
        }
        projects = projects.map((p) => (p.id === id ? { ...p, ...body, archived: body.archived ?? p.archived } : p))
        return projects.find((p) => p.id === id)
      },
    })
    useAppStore.setState({ projectId: 1, projectsOpen: true })
    useToasts.getState().clear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('lists active and archived projects with their usage', async () => {
    renderWithProviders(<ProjectManager />)
    const activeList = await screen.findByTestId('active-projects')
    expect(within(activeList).getByText('Acme')).toBeInTheDocument()
    expect(within(activeList).getByText('2 documents · 3 jobs')).toBeInTheDocument()
    expect(within(activeList).getByText('Current')).toBeInTheDocument()
    expect(within(screen.getByTestId('archived-projects')).getByText('Old Co')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore Old Co' })).toBeInTheDocument()
  })

  it('archiving the current project switches to "No project"', async () => {
    renderWithProviders(<ProjectManager />)
    await userEvent.click(await screen.findByRole('button', { name: 'Archive Acme' }))
    await waitFor(() => expect(useAppStore.getState().projectId).toBeNull())
    expect(calls).toContainEqual({ url: '/api/projects/1', method: 'PATCH', body: { archived: true } })
    expect(await within(await screen.findByTestId('archived-projects')).findByText('Acme')).toBeInTheDocument()
  })

  it('restores an archived project', async () => {
    renderWithProviders(<ProjectManager />)
    await userEvent.click(await screen.findByRole('button', { name: 'Restore Old Co' }))
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/projects/3', method: 'PATCH', body: { archived: false } }))
    await waitFor(() => expect(screen.queryByTestId('archived-projects')).not.toBeInTheDocument())
  })

  it('deletes only after confirming in an in-app dialog that lists what is lost', async () => {
    renderWithProviders(
      <>
        <ProjectManager />
        <DialogHost />
      </>,
    )
    const del = await screen.findByRole('button', { name: 'Delete Acme' })

    await userEvent.click(del) // cancelled
    let confirm = await screen.findByRole('dialog', { name: 'Delete “Acme”?' })
    expect(confirm).toHaveTextContent('2 documents')
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete “Acme”?' })).not.toBeInTheDocument())
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    expect(screen.getByRole('dialog', { name: 'Manage projects' })).toBeInTheDocument() // the manager stays open

    await userEvent.click(del) // confirmed
    confirm = await screen.findByRole('dialog', { name: 'Delete “Acme”?' })
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete project' }))
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/projects/1', method: 'DELETE', body: undefined }))
    await waitFor(() => expect(useAppStore.getState().projectId).toBeNull())
    await waitFor(() => expect(within(screen.getByTestId('active-projects')).queryByText('Acme')).not.toBeInTheDocument())
    expect(useToasts.getState().toasts.map((t) => t.title)).toContain('Deleted “Acme”')
  })

  it('archiving shows a toast with Undo that restores the project', async () => {
    renderWithProviders(<ProjectManager />)
    await userEvent.click(await screen.findByRole('button', { name: 'Archive Typo' }))
    await waitFor(() => expect(useToasts.getState().toasts.some((t) => t.title === 'Archived “Typo”')).toBe(true))
    useToasts.getState().toasts.find((t) => t.title === 'Archived “Typo”')!.action!.onClick()
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/projects/2', method: 'PATCH', body: { archived: false } }))
  })

  it('"+ New project…" asks for the name in an in-app dialog, then switches to it', async () => {
    useAppStore.setState({ projectsOpen: false })
    renderWithProviders(
      <>
        <ProjectSwitcher />
        <DialogHost />
      </>,
    )
    const select = screen.getByLabelText('Project')
    await within(select).findByRole('option', { name: 'Acme' })
    await userEvent.selectOptions(select, '+ New project…')
    const dialog = await screen.findByRole('dialog', { name: 'New project' })
    const create = within(dialog).getByRole('button', { name: 'Create project' })
    expect(create).toBeDisabled() // empty name
    await userEvent.type(within(dialog).getByLabelText('Client or project name'), '  Bakery Co  {Enter}')
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/projects', method: 'POST', body: { name: 'Bakery Co' } }))
  })

  it('renames inline with Enter', async () => {
    renderWithProviders(<ProjectManager />)
    await userEvent.click(await screen.findByRole('button', { name: 'Rename Typo' }))
    const input = screen.getByLabelText('New name for Typo')
    await userEvent.clear(input)
    await userEvent.type(input, 'Typo Client{Enter}')
    await waitFor(() => expect(calls).toContainEqual({ url: '/api/projects/2', method: 'PATCH', body: { name: 'Typo Client' } }))
  })

  it('the picker hides archived projects and opens the manager', async () => {
    useAppStore.setState({ projectsOpen: false })
    renderWithProviders(<ProjectSwitcher />)
    const select = screen.getByLabelText('Project')
    await within(select).findByRole('option', { name: 'Acme' })
    expect(within(select).queryByRole('option', { name: 'Old Co' })).not.toBeInTheDocument()
    await userEvent.selectOptions(select, 'Manage projects…')
    expect(useAppStore.getState().projectsOpen).toBe(true)
    expect(useAppStore.getState().projectId).toBe(1) // choosing "Manage" doesn't change the project
  })

  it('the picker falls back to "No project" if the remembered project was archived elsewhere', async () => {
    useAppStore.setState({ projectId: 3, projectsOpen: false })
    renderWithProviders(<ProjectSwitcher />)
    await waitFor(() => expect(useAppStore.getState().projectId).toBeNull())
    expect(screen.getByLabelText('Project')).toHaveValue('')
  })
})
