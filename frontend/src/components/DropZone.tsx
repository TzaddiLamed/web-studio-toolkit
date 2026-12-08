import { FolderUp, ImagePlus, Upload } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { fromDataTransfer, fromFileList, type PickedFile } from '../lib/files'
import { cn } from '../lib/cn'
import { Button } from './ui'

/**
 * Drag-and-drop area with "Choose files" and (optionally) "Choose folder"
 * buttons. Folders keep their structure via each file's relative path.
 */
export function DropZone({
  onFiles,
  accept = 'image/*,.heic,.heif,.avif',
  multiple = true,
  folders = true,
  compact = false,
  title,
  hint,
  testId,
}: {
  onFiles: (files: PickedFile[]) => void
  accept?: string
  multiple?: boolean
  folders?: boolean
  compact?: boolean
  title?: ReactNode
  hint?: ReactNode
  testId?: string
}) {
  const [over, setOver] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)

  async function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setOver(false)
    const files = await fromDataTransfer(e.dataTransfer)
    if (files.length) onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <div
      data-testid={testId}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-colors',
        compact ? 'gap-2 px-4 py-5' : 'gap-3 px-6 py-10',
        over ? 'border-accent bg-accent/5' : 'border-line-strong bg-paper/60',
      )}
    >
      {!compact && (
        <div className="grid size-12 place-items-center rounded-full bg-white shadow-sm ring-1 ring-line">
          <ImagePlus className="size-6 text-ink-soft" aria-hidden />
        </div>
      )}
      <div>
        <p className="text-sm font-medium text-ink">{title ?? (multiple ? 'Drop images or folders here' : 'Drop an image here')}</p>
        {hint && <p className="mt-0.5 text-xs text-ink-faint">{hint}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" onClick={() => fileInput.current?.click()}>
          <Upload className="size-3.5" aria-hidden /> Choose file{multiple ? 's' : ''}
        </Button>
        {folders && multiple && (
          <Button size="sm" onClick={() => folderInput.current?.click()}>
            <FolderUp className="size-3.5" aria-hidden /> Choose folder
          </Button>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        hidden
        accept={accept || undefined}
        multiple={multiple}
        data-testid={testId ? `${testId}-input` : undefined}
        onChange={(e) => {
          if (e.target.files?.length) onFiles(fromFileList(e.target.files))
          e.target.value = ''
        }}
      />
      {folders && multiple && (
        <input
          ref={folderInput}
          type="file"
          hidden
          multiple
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
          onChange={(e) => {
            if (e.target.files?.length) onFiles(fromFileList(e.target.files))
            e.target.value = ''
          }}
        />
      )}
    </div>
  )
}
