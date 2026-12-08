import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { projectSwitchTarget } from '../lib/projectScope'
import { useAppStore } from '../lib/store'

/**
 * Keeps every page inside the ACTIVE project. When the project changes:
 *  - the page is remounted (key), so files, uploads, job results, previews and
 *    unsaved settings from the previous project are gone;
 *  - `?job=` is dropped from the URL (that job belongs to the old project);
 *  - an open document (/tools/<tool>/<id>) goes back to that tool's list,
 *    which now shows the new project's documents;
 *  - files handed over from the Dashboard are cleared.
 * Global things stay: presets (shared by design), the Jobs tray (it follows
 * the project by itself), help, ⌘K.
 */
export function ProjectScope({ children }: { children: ReactNode }) {
  const projectId = useAppStore((s) => s.projectId)
  const navigate = useNavigate()
  const location = useLocation()
  const here = useRef(location)
  useEffect(() => {
    here.current = location
  })

  useEffect(
    () =>
      useAppStore.subscribe((s, prev) => {
        if (s.projectId === prev.projectId) return
        const target = projectSwitchTarget(here.current.pathname, here.current.search)
        if (target !== here.current.pathname + here.current.search) navigate(target, { replace: true })
        if (s.pendingFiles) s.setPendingFiles(null)
      }),
    [navigate],
  )

  return <Fragment key={projectId ?? 'none'}>{children}</Fragment>
}
