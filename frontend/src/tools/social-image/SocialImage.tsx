import { Crop, LayoutTemplate } from 'lucide-react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { FileJobResults } from '../../components/JobResults'
import { ToolPage } from '../../components/ToolPage'
import { Segmented } from '../../components/ui'
import { useFormJob } from '../../lib/hooks'
import type { FileJobResult } from '../../lib/types'
import { getTool } from '../registry'
import { CropMode } from './CropMode'
import { TemplateMode } from './TemplateMode'

const tool = getTool('social-image')!

export default function SocialImage() {
  const [params] = useSearchParams()
  // Presets belong to the Template mode, so open it when a preset is requested.
  const [mode, setMode] = useState<'crop' | 'template'>(params.get('preset') || params.get('mode') === 'template' ? 'template' : 'crop')
  const social = useFormJob<FileJobResult>(tool.id)
  const results = useRef<HTMLDivElement>(null)

  /** Start the job, then bring the Results panel into view. */
  async function create(path: string, form: FormData) {
    await social.start(path, form)
    requestAnimationFrame(() => results.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  return (
    <ToolPage
      tool={tool}
      headerExtra={
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            {
              value: 'crop',
              label: (
                <span className="flex items-center gap-1.5">
                  <Crop className="size-4" aria-hidden /> Upload & Crop
                </span>
              ),
            },
            {
              value: 'template',
              label: (
                <span className="flex items-center gap-1.5">
                  <LayoutTemplate className="size-4" aria-hidden /> Template
                </span>
              ),
            },
          ]}
        />
      }
      main={
        <>
          {mode === 'crop' ? <CropMode onCreate={create} creating={social.starting} /> : <TemplateMode onCreate={create} creating={social.starting} />}
          {/* the result, like every other tool: progress, file, size, download */}
          <div ref={results} className="scroll-mt-4">
            {social.job.data && <FileJobResults job={social.job.data} showSavings={false} />}
          </div>
        </>
      }
    />
  )
}
