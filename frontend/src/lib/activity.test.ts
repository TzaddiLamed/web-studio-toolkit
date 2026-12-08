import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockApi } from '../test/utils'
import { activityLink, dayLabel, describeActivity, groupByDay, type ActionActivity, type JobActivity } from './activity'
import { api, withProject } from './api'
import { APP_NAME } from './brand'
import { useAppStore } from './store'

const job = (over: Partial<JobActivity> = {}): JobActivity => ({
  id: 'job-j1', kind: 'job', action: 'done', at: '2026-12-07T10:00:00Z', tool: 'batch-optimizer', job_id: 'j1', total: 12, succeeded: 12, failed: 0, files_available: true, ...over,
})
const act = (over: Partial<ActionActivity> = {}): ActionActivity => ({
  id: 'act-1', kind: 'document', action: 'created', at: '2026-12-07T10:00:00Z', title: 'Created the sitemap “Main site”', ref_kind: 'sitemap', ref_id: '7', detail: {}, count: 1, ...over,
})

describe('describeActivity', () => {
  it('jobs read as tool + outcome', () => {
    expect(describeActivity(job()).title).toBe('Batch Optimizer: 12 files done')
    expect(describeActivity(job({ total: 1, succeeded: 1 })).title).toBe('Batch Optimizer: 1 file done')
    expect(describeActivity(job({ succeeded: 10, failed: 2 })).title).toBe('Batch Optimizer: 10 files done, 2 failed')
    expect(describeActivity(job({ succeeded: 0, failed: 12 })).title).toBe('Batch Optimizer: nothing could be processed')
    expect(describeActivity(job({ action: 'error' })).title).toBe('Batch Optimizer failed')
    expect(describeActivity(job({ tool: 'social-image', total: 1, succeeded: 1 })).title).toBe('Social / OG Image: 1 file done')
  })
  it('actions use their title; merged repeats get a count', () => {
    expect(describeActivity(act())).toEqual({ title: 'Created the sitemap “Main site”', note: undefined })
    expect(describeActivity(act({ action: 'edited', count: 12 })).note).toBe('12 saves')
    expect(describeActivity(act({ action: 'exported', count: 3 })).note).toBe('3 times')
  })
})

describe('activityLink', () => {
  it('opens job results while the files are kept, then not', () => {
    expect(activityLink(job())).toBe('/tools/batch-optimizer?job=j1')
    expect(activityLink(job({ files_available: false }))).toBeNull()
    expect(activityLink(job({ action: 'error' }))).toBeNull()
  })
  it('opens documents in their editor (wireframes and folders in Wireframes), but not deleted ones', () => {
    expect(activityLink(act())).toBe('/tools/sitemap/7')
    expect(activityLink(act({ ref_kind: 'wireframe', ref_id: '9' }))).toBe('/tools/wireframes/9')
    expect(activityLink(act({ ref_kind: 'wireframe-folder', ref_id: '3' }))).toBe('/tools/wireframes')
    expect(activityLink(act({ ref_kind: 'style-guide', ref_id: '2' }))).toBe('/tools/style-guide/2')
    expect(activityLink(act({ action: 'deleted', ref_id: null }))).toBeNull()
  })
  it('opens presets in their tool, and nothing for exports or the project', () => {
    expect(activityLink(act({ kind: 'preset', action: 'saved', ref_kind: 'watermark', ref_id: '4' }))).toBe('/tools/watermark?preset=4')
    expect(activityLink(act({ kind: 'preset', action: 'deleted', ref_kind: 'watermark', ref_id: null }))).toBeNull()
    expect(activityLink(act({ kind: 'export', action: 'exported', ref_kind: 'handoff-kit', ref_id: null }))).toBeNull()
    expect(activityLink(act({ kind: 'project', action: 'renamed', ref_kind: null, ref_id: null }))).toBeNull()
  })
})

describe('days', () => {
  const now = new Date(2026, 11, 7, 15, 0)
  it('labels Today / Yesterday / dates', () => {
    expect(dayLabel(new Date(2026, 11, 7, 0, 5), now)).toBe('Today')
    expect(dayLabel(new Date(2026, 11, 6, 23, 59), now)).toBe('Yesterday')
    expect(dayLabel(new Date(2026, 11, 1, 9), now)).toBe(new Date(2026, 11, 1).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }))
    expect(dayLabel(new Date(2025, 5, 1), now)).toContain('2025')
  })
  it('groups consecutive items by day, keeping order', () => {
    const at = (d: number, h: number) => ({ at: new Date(2026, 11, d, h).toISOString() })
    const groups = groupByDay([at(7, 14), at(7, 9), at(6, 20), at(5, 8), at(5, 7)], now)
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      [dayLabel(new Date(2026, 11, 5), now), 2],
    ])
    expect(groupByDay([], now)).toEqual([])
  })
})

describe('API calls say which project you are in', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('adds X-Studio-Project (id or "none") and keeps other headers', () => {
    useAppStore.setState({ projectId: 12 })
    const h = new Headers(withProject({ headers: { 'Content-Type': 'application/json' } }).headers)
    expect(h.get('X-Studio-Project')).toBe('12')
    expect(h.get('Content-Type')).toBe('application/json')
    useAppStore.setState({ projectId: null })
    expect(new Headers(withProject().headers).get('X-Studio-Project')).toBe('none')
  })
  it('api() sends it', async () => {
    useAppStore.setState({ projectId: 3 })
    const fetchMock = mockApi({ '/api/presets': [] })
    await api('/api/presets')
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('X-Studio-Project')).toBe('3')
  })
})

it('the app is called Web Studio Toolkit', () => {
  expect(APP_NAME).toBe('Web Studio Toolkit')
})
