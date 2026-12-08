import { Loader2 } from 'lucide-react'
import { Suspense } from 'react'
import { Route, Routes, useParams } from 'react-router'
import { AppShell } from './app/AppShell'
import { ComingSoon } from './app/ComingSoon'
import { Dashboard } from './app/Dashboard'
import { NotFound } from './app/NotFound'
import { components, getTool } from './tools/registry'
import { ActivityPage } from './app/ActivityPage'

function ToolRoute() {
  const { toolId } = useParams()
  const tool = getTool(toolId)
  if (!tool) return <NotFound />
  const Component = components[tool.id]
  if (tool.status !== 'ready' || !Component) return <ComingSoon tool={tool} />
  return (
    <Suspense
      fallback={
        <div className="grid h-64 place-items-center text-ink-faint">
          <Loader2 className="size-6 animate-spin" aria-label="Loading tool" />
        </div>
      }
    >
      {/* key: remount (fresh state) when switching tools */}
      <Component key={tool.id} />
    </Suspense>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="tools/:toolId" element={<ToolRoute />} />
        {/* document editors: style guides, sitemaps, wireframes */}
        <Route path="tools/:toolId/:docId" element={<ToolRoute />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
