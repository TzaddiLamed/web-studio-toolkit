import { useState } from 'react'
import { Segmented, TextInput } from '../../components/ui'

/**
 * A generic mock of how a shared link looks in a feed/chat, so you can judge
 * the crop in context. (Not a pixel copy of any specific platform.)
 */
export function LinkCardPreview({ image, ratio }: { image: string | null; ratio: number }) {
  const [style, setStyle] = useState<'large' | 'compact'>('large')
  const [title, setTitle] = useState('Your page title appears here')
  const [desc, setDesc] = useState('The meta description gives a one-line summary of the page.')
  const [domain, setDomain] = useState('yourstudio.com')

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-ink-soft">Link preview</p>
        <Segmented
          value={style}
          onChange={setStyle}
          options={[
            { value: 'large', label: 'Large card' },
            { value: 'compact', label: 'Compact' },
          ]}
        />
      </div>
      <div className="rounded-xl bg-paper p-4 ring-1 ring-line">
        <div className="mx-auto max-w-[460px]">
        {style === 'large' ? (
          <div className="overflow-hidden rounded-lg border border-line bg-white" data-testid="link-card">
            <div className="bg-ink/10" style={{ aspectRatio: String(ratio) }}>
              {image && <img src={image} alt="Card preview" className="h-full w-full object-cover" />}
            </div>
            <div className="space-y-0.5 border-t border-line px-3 py-2.5">
              <p className="text-[11px] tracking-wide text-ink-faint uppercase">{domain}</p>
              <p className="line-clamp-2 text-sm font-semibold text-ink">{title}</p>
              <p className="line-clamp-1 text-xs text-ink-soft">{desc}</p>
            </div>
          </div>
        ) : (
          <div className="flex overflow-hidden rounded-lg border border-line bg-white">
            <div className="w-28 shrink-0 bg-ink/10">{image && <img src={image} alt="Card preview" className="h-full w-full object-cover" />}</div>
            <div className="min-w-0 space-y-0.5 px-3 py-2.5">
              <p className="truncate text-sm font-semibold text-ink">{title}</p>
              <p className="line-clamp-2 text-xs text-ink-soft">{desc}</p>
              <p className="text-[11px] text-ink-faint">{domain}</p>
            </div>
          </div>
        )}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <TextInput aria-label="Preview title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <TextInput aria-label="Preview description" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <TextInput aria-label="Preview domain" value={domain} onChange={(e) => setDomain(e.target.value)} />
      </div>
    </div>
  )
}
