import { Outlet } from 'react-router'
import { DialogHost } from '../components/DialogHost'
import { Toaster } from '../components/Toaster'
import { CommandPalette } from './CommandPalette'
import { HelpDrawer } from './HelpDrawer'
import { ProjectManager } from './ProjectManager'
import { ProjectScope } from './ProjectScope'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/** The frame around every page: sidebar + top bar + content, plus global overlays. */
export function AppShell() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="min-h-0 flex-1 overflow-y-auto">
          {/* everything on the page belongs to the active project; switching resets it */}
          <ProjectScope>
            <Outlet />
          </ProjectScope>
        </main>
      </div>
      <CommandPalette />
      <HelpDrawer />
      <ProjectManager />
      <DialogHost />
      <Toaster />
    </div>
  )
}
