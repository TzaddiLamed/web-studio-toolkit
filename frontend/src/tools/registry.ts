/**
 * THE TOOL REGISTRY - single source of truth for the sidebar, dashboard,
 * command palette, routes and "How to use" docs.
 *
 * Adding a tool? See docs/developer/ADDING_A_TOOL.md. In short:
 *   1. add an entry below (status: 'ready' once it works)
 *   2. create src/tools/<id>/ with a default-exported component, and add it to `components`
 *   3. write docs/user-guide/<id>.md   (a test fails if it's missing)
 */
import {
  AppWindow,
  BookOpen,
  Frame,
  Images,
  LayoutGrid,
  MonitorSmartphone,
  Network,
  Package,
  Palette,
  PenTool,
  Share2,
  Stamp,
  Type,
  Wand2,
  type LucideIcon,
} from 'lucide-react'
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { FileKind } from '../lib/files'

export type ToolCategory = 'images' | 'brand' | 'design' | 'handoff'

export interface ToolDef {
  id: string
  name: string
  /** One line, shown under the name everywhere. */
  description: string
  category: ToolCategory
  icon: LucideIcon
  /** Accent color (hex) used for the tool's icon tile - helps tell tools apart. */
  accent: string
  /** 'planned' tools show in the sidebar as "Coming soon". */
  status: 'ready' | 'planned'
  /** Build phase (for planned tools). */
  phase: number
  /** File kinds this tool accepts - used for Dashboard drop suggestions. */
  accepts: FileKind[]
  /** Extra words the ⌘K search should match. */
  keywords: string[]
}

export const CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: 'images', label: 'Images' },
  { id: 'brand', label: 'Brand' },
  { id: 'design', label: 'Design' },
  { id: 'handoff', label: 'Handoff' },
]

export const TOOLS: ToolDef[] = [
  // ---------------------------------------------------------------- images
  {
    id: 'batch-optimizer',
    name: 'Batch Optimizer',
    description: 'Resize, convert and compress many images (or whole folders) at once.',
    category: 'images',
    icon: Images,
    accent: '#2563eb',
    status: 'ready',
    phase: 2,
    accepts: ['image'],
    keywords: ['compress', 'resize', 'convert', 'webp', 'avif', 'jpg', 'png', 'heic', 'optimize', 'folder'],
  },
  {
    id: 'responsive-set',
    name: 'Responsive Set',
    description: 'One image → every size and format, plus a copy-ready <picture> snippet.',
    category: 'images',
    icon: MonitorSmartphone,
    accent: '#0891b2',
    status: 'ready',
    phase: 2,
    accepts: ['image'],
    keywords: ['srcset', 'picture', 'sizes', 'lqip', 'blurhash', 'placeholder'],
  },
  {
    id: 'social-image',
    name: 'Social / OG Image',
    description: 'Crop a photo to 1200×630, or design a branded link-preview card.',
    category: 'images',
    icon: Share2,
    accent: '#7c3aed',
    status: 'ready',
    phase: 2,
    accepts: ['image'],
    keywords: ['open graph', 'og', 'twitter', 'linkedin', 'facebook', 'share', 'card', 'crop'],
  },
  {
    id: 'watermark',
    name: 'Watermark',
    description: 'Stamp text or a logo on images for client proofs.',
    category: 'images',
    icon: Stamp,
    accent: '#db2777',
    status: 'ready',
    phase: 2,
    accepts: ['image'],
    keywords: ['proof', 'draft', 'copyright', 'stamp'],
  },
  // ----------------------------------------------------------------- brand
  {
    id: 'logo-prep',
    name: 'Logo Prep',
    description: 'Remove backgrounds and recolor logos (grayscale, white, single color).',
    category: 'brand',
    icon: Wand2,
    accent: '#ea580c',
    status: 'ready',
    phase: 3,
    accepts: ['image', 'svg'],
    keywords: ['background remover', 'grayscale', 'monochrome', 'recolor', 'transparent'],
  },
  {
    id: 'logo-cloud',
    name: 'Logo Cloud',
    description: 'Normalize a set of logos so they look balanced side by side.',
    category: 'brand',
    icon: LayoutGrid,
    accent: '#d97706',
    status: 'ready',
    phase: 3,
    accepts: ['image', 'svg'],
    keywords: ['logo wall', 'clients', 'partners', 'trusted by'],
  },
  {
    id: 'favicons',
    name: 'Favicons & App Icons',
    description: 'favicon.ico, Apple/Android icons, manifest and <head> tags from one logo.',
    category: 'brand',
    icon: AppWindow,
    accent: '#65a30d',
    status: 'ready',
    phase: 3,
    accepts: ['image', 'svg'],
    keywords: ['ico', 'apple-touch-icon', 'manifest', 'pwa'],
  },
  {
    id: 'colors',
    name: 'Colors',
    description: 'Extract palettes, generate shade scales and check WCAG contrast.',
    category: 'brand',
    icon: Palette,
    accent: '#e11d48',
    status: 'ready',
    phase: 3,
    accepts: ['image'],
    keywords: ['palette', 'contrast', 'wcag', 'accessibility', 'shades', 'tints'],
  },
  {
    id: 'svg-tools',
    name: 'SVG Tools',
    description: 'Optimize, recolor and convert SVGs to React components.',
    category: 'brand',
    icon: PenTool,
    accent: '#0d9488',
    status: 'ready',
    phase: 3,
    accepts: ['svg'],
    keywords: ['svgo', 'jsx', 'react', 'icon', 'vector'],
  },
  {
    id: 'fonts',
    name: 'Fonts',
    description: 'Convert to WOFF2, subset to shrink files and get @font-face code.',
    category: 'brand',
    icon: Type,
    accent: '#4f46e5',
    status: 'ready',
    phase: 3,
    accepts: ['font'],
    keywords: ['woff2', 'subset', 'font-face', 'ttf', 'otf', 'typeface'],
  },
  // ---------------------------------------------------------------- design
  {
    id: 'sitemap',
    name: 'Sitemap Planner',
    description: 'Plan the page tree before wireframing; link pages to wireframes.',
    category: 'design',
    icon: Network,
    accent: '#0284c7',
    status: 'ready',
    phase: 4,
    accepts: [],
    keywords: ['ia', 'information architecture', 'pages', 'tree', 'structure'],
  },
  {
    id: 'wireframes',
    name: 'Wireframes',
    description: 'Snap-to-grid canvas with ready-made sections for fast mockups.',
    category: 'design',
    icon: Frame,
    accent: '#9333ea',
    status: 'ready',
    phase: 4,
    accepts: [],
    keywords: ['mockup', 'layout', 'canvas', 'grid', 'prototype'],
  },
  {
    id: 'style-guide',
    name: 'Style Guide',
    description: 'Fill in a template → STYLE_GUIDE.md, design tokens, CSS and Tailwind theme.',
    category: 'design',
    icon: BookOpen,
    accent: '#c026d3',
    status: 'ready',
    phase: 4,
    accepts: [],
    keywords: ['tokens', 'design system', 'tailwind', 'css variables', 'brand guide', 'agents'],
  },
  // --------------------------------------------------------------- handoff
  {
    id: 'handoff-kit',
    name: 'Handoff Kit',
    description: "One ZIP with a project's style guide, wireframes, sitemap and assets.",
    category: 'handoff',
    icon: Package,
    accent: '#475569',
    status: 'ready',
    phase: 5,
    accepts: [],
    keywords: ['export', 'bundle', 'deliverables', 'developer'],
  },
]

/** Lazy-loaded page component for each READY tool. */
export const components: Record<string, LazyExoticComponent<ComponentType>> = {
  'batch-optimizer': lazy(() => import('./batch-optimizer/BatchOptimizer')),
  'responsive-set': lazy(() => import('./responsive-set/ResponsiveSet')),
  'social-image': lazy(() => import('./social-image/SocialImage')),
  watermark: lazy(() => import('./watermark/Watermark')),
  'logo-prep': lazy(() => import('./logo-prep/LogoPrep')),
  'logo-cloud': lazy(() => import('./logo-cloud/LogoCloud')),
  favicons: lazy(() => import('./favicons/Favicons')),
  colors: lazy(() => import('./colors/Colors')),
  'svg-tools': lazy(() => import('./svg-tools/SvgTools')),
  fonts: lazy(() => import('./fonts/Fonts')),
  'style-guide': lazy(() => import('./style-guide/StyleGuide')),
  wireframes: lazy(() => import('./wireframes/Wireframes')),
  sitemap: lazy(() => import('./sitemap/Sitemap')),
  'handoff-kit': lazy(() => import('./handoff-kit/HandoffKit')),
}

export const toolPath = (t: Pick<ToolDef, 'id'>) => `/tools/${t.id}`
export const getTool = (id: string | undefined) => TOOLS.find((t) => t.id === id)
export const toolsByCategory = (c: ToolCategory) => TOOLS.filter((t) => t.category === c)

/** Ready tools that accept every kind of file in `kinds`. */
export function suggestTools(kinds: FileKind[]): ToolDef[] {
  const wanted = new Set(kinds.filter((k) => k !== 'other'))
  if (!wanted.size) return []
  return TOOLS.filter((t) => t.status === 'ready' && [...wanted].every((k) => t.accepts.includes(k)))
}
