import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { PickedFile } from './files'

interface AppState {
  /** Active project (client). null = no project. Remembered between sessions. */
  projectId: number | null
  setProjectId: (id: number | null) => void

  /** Files dropped on the Dashboard, waiting for the chosen tool to pick them up. */
  pendingFiles: PickedFile[] | null
  setPendingFiles: (files: PickedFile[] | null) => void

  helpOpen: boolean
  setHelpOpen: (open: boolean) => void
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  /** "Manage projects" dialog (rename, archive, delete). */
  projectsOpen: boolean
  setProjectsOpen: (open: boolean) => void
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      projectId: null,
      setProjectId: (projectId) => set({ projectId }),
      pendingFiles: null,
      setPendingFiles: (pendingFiles) => set({ pendingFiles }),
      helpOpen: false,
      setHelpOpen: (helpOpen) => set({ helpOpen }),
      paletteOpen: false,
      setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
      projectsOpen: false,
      setProjectsOpen: (projectsOpen) => set({ projectsOpen }),
    }),
    { name: 'studio-toolkit', partialize: (s) => ({ projectId: s.projectId }) },
  ),
)
