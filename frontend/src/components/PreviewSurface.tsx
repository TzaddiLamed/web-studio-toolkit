import { useState, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { Segmented } from './ui'

export type SurfaceKind = 'checker' | 'light' | 'dark'

/** Background switcher for previews of transparent things (logos, icons). */
export function PreviewSurface({
  children,
  className,
  initial = 'checker',
  testId,
}: {
  children: (kind: SurfaceKind) => ReactNode
  className?: string
  initial?: SurfaceKind
  testId?: string
}) {
  const [kind, setKind] = useState<SurfaceKind>(initial)
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'checker', label: 'Transparent' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
        />
      </div>
      <div
        data-testid={testId}
        className={cn(
          'rounded-lg p-6 ring-1 ring-line',
          kind === 'checker' && 'checkerboard',
          kind === 'light' && 'bg-white',
          kind === 'dark' && 'bg-[#0f172a]',
          className,
        )}
      >
        {children(kind)}
      </div>
    </div>
  )
}
