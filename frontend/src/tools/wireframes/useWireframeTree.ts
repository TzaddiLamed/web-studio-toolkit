/**
 * Data for the wireframe tree: the active project's wireframes + folders, and
 * its sitemaps (with data, to show which page links to which wireframe).
 */
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../../lib/api'
import { useDocumentList, type Doc } from '../../lib/documents'
import { sitemapLinks, type SitemapDoc, type TreeItem } from './tree'

export function useWireframeTree() {
  const wireframes = useDocumentList('wireframe')
  const folders = useDocumentList('wireframe-folder')
  const sitemapList = useDocumentList('sitemap')
  const sitemapData = useQueries({
    queries: (sitemapList.data ?? []).map((s) => ({
      // Own key: the sitemap editor's ['document', id] cache must not be touched.
      queryKey: ['sitemap-links', s.id, s.updated_at],
      queryFn: () => api<Doc<unknown>>(`/api/documents/${s.id}`),
    })),
  })

  const items: TreeItem[] = useMemo(
    () =>
      [...(wireframes.data ?? []), ...(folders.data ?? [])].map((d) => ({
        id: d.id,
        kind: d.kind as TreeItem['kind'],
        name: d.name,
        parent_id: d.parent_id ?? null,
        sort_order: d.sort_order ?? d.id,
        preview: d.preview,
        data: d.data,
      })),
    [wireframes.data, folders.data],
  )
  const loadedSitemaps = sitemapData.map((q) => q.data).filter((d): d is Doc<unknown> => !!d)
  const sitemapKey = loadedSitemaps.map((d) => `${d.id}:${d.updated_at}`).join(',')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when a sitemap actually changed
  const sitemaps: SitemapDoc[] = useMemo(() => loadedSitemaps.map((d) => ({ id: d.id, name: d.name, data: d.data })), [sitemapKey])
  const links = useMemo(() => sitemapLinks(sitemaps), [sitemaps])

  const qc = useQueryClient()
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['documents'] })
    qc.invalidateQueries({ queryKey: ['sitemap-links'] })
  }

  return {
    items,
    sitemaps,
    links,
    isLoading: wireframes.isLoading || folders.isLoading,
    refresh,
  }
}
