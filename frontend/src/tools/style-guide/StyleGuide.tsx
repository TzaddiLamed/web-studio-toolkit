import { Download, Loader2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useParams } from 'react-router'
import { DocumentList } from '../../components/DocumentList'
import { EditorShell } from '../../components/EditorShell'
import { Button, Notice } from '../../components/ui'
import { cn } from '../../lib/cn'
import { useAutosave, useDocument, useDocumentActions, type Doc } from '../../lib/documents'
import { OtherProjectNotice } from '../../components/OtherProjectNotice'
import { useAppStore } from '../../lib/store'
import { getTool } from '../registry'
import { ExportPanel } from './ExportPanel'
import { contrastAudit, defaultStyleGuide, normalizeStyleGuide, previewOf, type StyleGuideData } from './model'
import { Preview } from './Preview'
import { SectionForm } from './Sections'
import { SECTIONS, type SectionId } from './sections-meta'

const tool = getTool('style-guide')!

export default function StyleGuide() {
  const { docId } = useParams()
  if (docId) return <StyleGuideLoader id={Number(docId)} />
  return (
    <DocumentList
      tool={tool}
      kind="style-guide"
      noun="style guide"
      newName="Untitled style guide"
      newData={() => defaultStyleGuide('My Brand')}
      emptyHint="A style guide collects a brand's colors, type, spacing and component rules, and exports them as tokens, CSS, Tailwind and a STYLE_GUIDE.md for developers and AI agents."
      renderPreview={(d) => {
        const sw = (d.preview?.swatches as string[] | undefined) ?? []
        return (
          <div className="flex h-full flex-col justify-between p-4">
            <p className="truncate text-2xl font-bold text-ink" style={{ fontFamily: String(d.preview?.headingFont ?? '') }}>
              Aa
            </p>
            <div className="flex gap-1">
              {sw.map((c, i) => (
                <span key={i} className="h-8 flex-1 rounded-md ring-1 ring-black/5" style={{ background: c }} />
              ))}
            </div>
          </div>
        )
      }}
    />
  )
}

function StyleGuideLoader({ id }: { id: number }) {
  const doc = useDocument<StyleGuideData>(id)
  const projectId = useAppStore((s) => s.projectId)
  if (doc.isLoading) return <Centered><Loader2 className="size-6 animate-spin text-ink-faint" aria-label="Loading" /></Centered>
  if (doc.error || !doc.data) return <Centered><Notice tone="error">{(doc.error as Error)?.message ?? 'Not found'}</Notice></Centered>
  if (doc.data.project_id !== projectId) return <OtherProjectNotice doc={doc.data} listPath="/tools/style-guide" noun="style guide" />
  return <StyleGuideEditor key={id} doc={doc.data} />
}

function StyleGuideEditor({ doc }: { doc: Doc<StyleGuideData> }) {
  const [data, setData] = useState(() => normalizeStyleGuide(doc.data))
  const [name, setName] = useState(doc.name)
  const [section, setSection] = useState<SectionId>('brand')
  const [exporting, setExporting] = useState(false)
  const { rename } = useDocumentActions('style-guide')
  const status = useAutosave(doc.id, data, { preview: previewOf })
  const set = useCallback((fn: (d: StyleGuideData) => StyleGuideData) => setData(fn), [])
  const issues = contrastAudit(data).filter((a) => !a.pass).length

  return (
    <EditorShell
      tool={tool}
      name={name}
      onRename={(n) => {
        setName(n)
        rename.mutate({ id: doc.id, name: n })
      }}
      status={status}
      actions={
        <Button variant="primary" size="sm" onClick={() => setExporting(true)} data-testid="open-export">
          <Download className="size-3.5" aria-hidden /> Export
        </Button>
      }
    >
      <div className="grid h-full grid-cols-[190px_400px_minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
        <nav aria-label="Style guide sections" className="space-y-0.5 overflow-y-auto border-r border-line bg-paper p-2">
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              onClick={() => setSection(s.id)}
              aria-current={section === s.id ? 'true' : undefined}
              className={cn('w-full rounded-lg px-3 py-2 text-left', section === s.id ? 'bg-white shadow-xs ring-1 ring-line' : 'hover:bg-white/60')}
            >
              <span className="flex items-center justify-between text-sm font-medium text-ink">
                {s.label}
                {s.id === 'guidelines' && issues > 0 && (
                  <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-semibold text-red-700" title="Contrast issues">
                    {issues}
                  </span>
                )}
              </span>
              <span className="block text-[11px] text-ink-faint">{s.hint}</span>
            </button>
          ))}
        </nav>
        <div className="overflow-y-auto border-r border-line bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold">{SECTIONS.find((s) => s.id === section)!.label}</h2>
          <SectionForm section={section} data={data} set={set} />
        </div>
        <div className="min-w-0 bg-white">
          <Preview data={data} active={section} />
        </div>
      </div>
      {exporting && <ExportPanel data={data} name={name} onClose={() => setExporting(false)} />}
    </EditorShell>
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid h-64 place-items-center">{children}</div>
}
