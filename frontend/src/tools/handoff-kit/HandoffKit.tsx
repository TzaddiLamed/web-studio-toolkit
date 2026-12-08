import { Download, Package } from 'lucide-react'
import { useState } from 'react'
import { DropZone } from '../../components/DropZone'
import { FileList } from '../../components/FileList'
import { ToolPage } from '../../components/ToolPage'
import { Button, Notice, Panel, TextInput } from '../../components/ui'
import { api, downloadFile, errorMessage } from '../../lib/api'
import { useDocumentList, type Doc, type DocKind, type DocSummary } from '../../lib/documents'
import { mergeFiles, type PickedFile } from '../../lib/files'
import { useProjects } from '../../lib/hooks'
import { useAppStore } from '../../lib/store'
import { toast, toastError } from '../../lib/toast'
import { getTool } from '../registry'
import { ancestors, type TreeKind } from '../wireframes/tree'
import { buildKit, safeName } from './model'
import { logActivity } from '../../lib/activity'

const tool = getTool('handoff-kit')!

function readBase64(f: File): Promise<string> {
  return new Promise((ok, err) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result))
    r.onerror = err
    r.readAsDataURL(f)
  })
}

export default function HandoffKit() {
  const projectId = useAppStore((s) => s.projectId)
  const { data: projects = [] } = useProjects()
  const projectName = projects.find((p) => p.id === projectId)?.name ?? 'No project'
  const guides = useDocumentList('style-guide').data ?? []
  const sitemaps = useDocumentList('sitemap').data ?? []
  const wireframes = useDocumentList('wireframe').data ?? []
  const folders = useDocumentList('wireframe-folder').data ?? []
  // Folder / parent-page names above each wireframe, so the ZIP mirrors the Wireframes tree
  const treeItems = [...wireframes, ...folders].map((d) => ({ ...d, kind: d.kind as TreeKind }))
  const wireframeFolders = new Map(wireframes.map((w) => [w.id, ancestors(treeItems, w.id).map((a) => a.name)]))
  const [excluded, setExcluded] = useState<Set<number>>(new Set())
  const [assets, setAssets] = useState<PickedFile[]>([])
  const [notes, setNotes] = useState('')
  const [kitName, setKitName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = kitName.trim() || `${projectName} handoff`
  const all = [...guides, ...sitemaps, ...wireframes]
  const chosen = all.filter((d) => !excluded.has(d.id))

  const toggle = (id: number) =>
    setExcluded((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  async function build() {
    setBusy(true)
    setError(null)
    try {
      const docs = await Promise.all(chosen.map((d) => api<Doc<unknown>>(`/api/documents/${d.id}`)))
      const kitAssets = await Promise.all(assets.map(async (a) => ({ path: a.path, data: await readBase64(a.file) })))
      const { files, binary } = buildKit({ name, projectName, docs, assets: kitAssets, notes, generatedAt: new Date(), wireframeFolders })
      const res = await fetch('/api/export/zip', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, files, binary }) })
      if (!res.ok) throw new Error(await errorMessage(res))
      downloadFile(await res.blob(), `${safeName(name)}.zip`)
      logActivity(`Downloaded the handoff kit “${safeName(name)}.zip” (${chosen.length} document(s), ${assets.length} asset(s))`, { ref_kind: 'handoff-kit' })
      toast.success('Handoff kit downloaded', { description: `${safeName(name)}.zip: ${chosen.length} document(s), ${assets.length} asset(s) and a README.` })
    } catch (e) {
      setError((e as Error).message)
      toastError("Couldn't build the handoff kit", e)
    } finally {
      setBusy(false)
    }
  }

  const group = (title: string, kind: DocKind, docs: DocSummary[]) => (
    <div key={kind}>
      <p className="mb-1.5 text-xs font-medium text-ink-soft">{title}</p>
      {docs.length === 0 ? (
        <p className="text-xs text-ink-faint">None in this project.</p>
      ) : (
        <ul className="space-y-1">
          {docs.map((d) => (
            <li key={d.id}>
              <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-paper">
                <input type="checkbox" className="accent-[var(--color-accent)]" checked={!excluded.has(d.id)} onChange={() => toggle(d.id)} />
                {d.kind === 'wireframe' && wireframeFolders.get(d.id)?.length ? <span className="text-ink-faint">{wireframeFolders.get(d.id)!.join(' / ')} /</span> : null}
                {d.name}
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  )

  return (
    <ToolPage
      tool={tool}
      main={
        <>
          <Panel title={`1. What to include from “${projectName}”`}>
            <div className="space-y-4">
              <p className="text-xs text-ink-faint">Switch projects at the top left. Everything is included by default; untick what you don't need.</p>
              {group('Style guides', 'style-guide', guides)}
              {group('Sitemaps', 'sitemap', sitemaps)}
              {group('Wireframes', 'wireframe', wireframes)}
            </div>
          </Panel>
          <Panel title="2. Add assets (optional)">
            <div className="space-y-3">
              <DropZone accept="" onFiles={(f) => setAssets((a) => mergeFiles(a, f))} title="Drop logos, optimized images, fonts, icons…" testId="handoff-drop" />
              <FileList files={assets} onRemove={(p) => setAssets((a) => a.filter((x) => x.path !== p))} onClear={() => setAssets([])} />
            </div>
          </Panel>
        </>
      }
      settings={
        <Panel title="3. Build the kit">
          <div className="space-y-4">
            <label className="block text-xs font-medium text-ink-soft">
              Kit name
              <TextInput className="mt-1.5" placeholder={`${projectName} handoff`} value={kitName} onChange={(e) => setKitName(e.target.value)} />
            </label>
            <label className="block text-xs font-medium text-ink-soft">
              Notes for the developer (optional)
              <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1.5 w-full rounded-lg border border-line px-2.5 py-2 text-sm focus:border-accent focus:outline-none" placeholder="Hosting, deadlines, contacts…" />
            </label>
            <p className="text-xs text-ink-soft">
              <Package className="mr-1 inline size-3.5" aria-hidden />
              {chosen.length} document(s) + {assets.length} asset(s), with a README index.
            </p>
            {error && <Notice tone="error">{error}</Notice>}
            <Button variant="primary" size="lg" className="w-full" disabled={!chosen.length && !assets.length} loading={busy} onClick={build} data-testid="build-kit">
              <Download className="size-4" aria-hidden /> Download handoff kit (ZIP)
            </Button>
          </div>
        </Panel>
      }
    />
  )
}
