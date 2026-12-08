import { ArrowLeft, Briefcase } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { useProjects } from '../lib/hooks'
import { useAppStore } from '../lib/store'
import { Button } from './ui'

/**
 * Shown instead of an editor when the document belongs to another project
 * (e.g. reached with Back or an old link), so work never shows up in the
 * wrong project. Offers to switch to its project.
 */
export function OtherProjectNotice({ doc, listPath, noun }: { doc: { name: string; project_id: number | null }; listPath: string; noun: string }) {
  const { data: projects = [] } = useProjects()
  const setProjectId = useAppStore((s) => s.setProjectId)
  const navigate = useNavigate()
  const location = useLocation()
  const owner = doc.project_id === null ? null : projects.find((p) => p.id === doc.project_id)
  const ownerName = doc.project_id === null ? 'No project' : (owner?.name ?? 'an archived or deleted project')
  return (
    <div className="mx-auto max-w-lg p-10" data-testid="other-project">
      <div className="rounded-xl border border-line bg-white p-6 text-center shadow-xs">
        <Briefcase className="mx-auto size-8 text-ink-faint" aria-hidden />
        <p className="mt-3 text-base font-semibold text-ink">This {noun} is in another project</p>
        <p className="mt-1 text-sm text-ink-soft">
          “{doc.name}” belongs to <strong className="text-ink">{ownerName}</strong>. Switch to that project to open it.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button onClick={() => navigate(listPath)}>
            <ArrowLeft className="size-4" aria-hidden /> Back to this project’s {noun}s
          </Button>
          {(doc.project_id === null || owner) && (
            <Button
              variant="primary"
              onClick={() => {
                const path = location.pathname
                setProjectId(doc.project_id) // switching sends you to the list…
                navigate(path, { replace: true }) // …so come straight back to this document, now in its own project
              }}
            >
              Switch to {ownerName}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
