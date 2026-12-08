/**
 * Ready-made sections. Each template lays out its elements on the frame's
 * column grid, so it looks right at any width (desktop, tablet, mobile).
 */
import { columnsFor, estimateTextHeight, snap, wid, type SectionTone, type WfElement, type WfSection } from './model'
import type { TypeStyle, TypeStyleId } from '../style-guide/model'

export type TemplateGroup = 'general' | 'local' | 'events' | 'shop' | 'content'

export interface TemplateDef {
  id: string
  name: string
  description: string
  group: TemplateGroup
  /** Extra words for the library's filter box. */
  keywords?: string
}

/** Library headings, in display order. */
export const TEMPLATE_GROUPS: { id: TemplateGroup; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'local', label: 'Local business' },
  { id: 'events', label: 'Events' },
  { id: 'shop', label: 'Shop' },
  { id: 'content', label: 'Content' },
]

export const TEMPLATES: TemplateDef[] = [
  { id: 'navbar', name: 'Navbar', description: 'Logo, links and a button', group: 'general', keywords: 'header menu navigation' },
  { id: 'hero', name: 'Hero', description: 'Headline, intro, buttons, image', group: 'general', keywords: 'banner header' },
  { id: 'logos', name: 'Logo row', description: '“Trusted by” logos', group: 'general', keywords: 'clients partners' },
  { id: 'features', name: 'Features', description: '3 cards with icons', group: 'general', keywords: 'benefits services' },
  { id: 'split', name: 'Content + image', description: 'Text beside an image', group: 'general', keywords: 'about story' },
  { id: 'testimonial', name: 'Testimonial', description: 'Quote with avatar', group: 'general', keywords: 'review quote' },
  { id: 'pricing', name: 'Pricing', description: '3 plans', group: 'general', keywords: 'plans packages' },
  { id: 'gallery', name: 'Gallery', description: 'Image grid', group: 'general', keywords: 'portfolio photos work' },
  { id: 'faq', name: 'FAQ', description: 'Questions list', group: 'general', keywords: 'questions accordion' },
  { id: 'cta', name: 'Call to action', description: 'Headline and button', group: 'general', keywords: 'cta banner' },
  { id: 'form', name: 'Contact form', description: 'Inputs and submit', group: 'general', keywords: 'contact inquiry' },
  { id: 'footer', name: 'Footer', description: 'Link columns and legal', group: 'general' },
  { id: 'blank', name: 'Blank section', description: 'Empty, build your own', group: 'general' },
  { id: 'hours', name: 'Opening hours', description: 'Days and times, with a note', group: 'local', keywords: 'hours of operation open times store restaurant' },
  { id: 'location', name: 'Location & map', description: 'Map, address, directions', group: 'local', keywords: 'address map directions find us contact' },
  { id: 'menu', name: 'Menu / price list', description: 'Items with prices in two columns', group: 'local', keywords: 'restaurant food services prices salon' },
  { id: 'team', name: 'Team', description: '4 people with roles', group: 'local', keywords: 'staff people about' },
  { id: 'schedule', name: 'Event schedule', description: 'Day tabs and a timed agenda', group: 'events', keywords: 'agenda programme program timetable conference' },
  { id: 'eventDetails', name: 'Event details', description: 'Date, venue, countdown, tickets', group: 'events', keywords: 'countdown tickets register date venue' },
  { id: 'speakers', name: 'Speakers', description: '4 speakers with talks', group: 'events', keywords: 'lineup performers people' },
  { id: 'productCarousel', name: 'Product carousel', description: 'Sliding row of products', group: 'shop', keywords: 'ecommerce best sellers slider featured products' },
  { id: 'productGrid', name: 'Product grid', description: 'Filters, sort and product cards', group: 'shop', keywords: 'ecommerce catalog collection shop all listing' },
  { id: 'productDetail', name: 'Product detail', description: 'Gallery, price, options, add to cart', group: 'shop', keywords: 'ecommerce pdp buy cart' },
  { id: 'categories', name: 'Categories', description: 'Shop by category tiles', group: 'shop', keywords: 'ecommerce collections departments' },
  { id: 'blog', name: 'Blog posts', description: '3 latest articles', group: 'content', keywords: 'news articles posts' },
  { id: 'stats', name: 'Stats', description: '4 key numbers', group: 'content', keywords: 'numbers figures counters' },
]

/** Templates whose name, description or keywords match `query` (case-insensitive, every word). */
export function filterTemplates(query: string): TemplateDef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return TEMPLATES
  return TEMPLATES.filter((t) => {
    const hay = `${t.name} ${t.description} ${t.keywords ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

type Types = Record<TypeStyleId, TypeStyle>

/** Builder helpers that keep everything on the 8px grid. */
function builder(width: number, types: Types) {
  const g = columnsFor(width)
  const els: WfElement[] = []
  const s8 = (v: number) => snap(v, 8)
  const text = (role: string, t: string, style: TypeStyleId, x: number, y: number, w: number, align: WfElement['align'] = 'left') => {
    const ts = types[style]
    const h = s8(estimateTextHeight(t, ts.size, ts.lineHeight, w) + 4)
    els.push({ id: wid(), type: 'text', role, text: t, textStyle: style, align, x: s8(x), y: s8(y), w: s8(w), h })
    return h
  }
  const el = (type: WfElement['type'], x: number, y: number, w: number, h: number, extra: Partial<WfElement> = {}) => {
    els.push({ id: wid(), type, x: s8(x), y: s8(y), w: s8(w), h: s8(h), ...extra })
  }
  /** Lowest edge of everything placed so far (to size the section). */
  const bottom = () => els.reduce((m, e) => Math.max(m, e.y + e.h), 0)
  return { g, els, text, el, s8, bottom, mobile: g.columns === 4, tablet: g.columns === 8 }
}

export function createSection(kind: string, width: number, types: Types): WfSection {
  const b = builder(width, types)
  const { g, els, text, el, mobile, tablet } = b
  let height: number
  let tone: SectionTone = 'light'
  const full = g.content
  const center = (w: number) => (width - w) / 2
  /** `count` cards, `perRow` per row on the column grid; each row starts below the tallest card of the one before. */
  const grid = (count: number, perRow: number, y: number, minH: number, draw: (x: number, cy: number, w: number, i: number) => void) => {
    const span = g.columns / perRow
    let rowY = y
    for (let first = 0; first < count; first += perRow) {
      for (let c = 0; c < perRow && first + c < count; c++) draw(g.x(c * span), rowY, g.span(span), first + c)
      rowY = Math.max(rowY + minH, b.bottom()) + 32
    }
  }
  const productCard = (x: number, cy: number, cw: number, i: number) => {
    el('image', x, cy, cw, cw, { role: `img${i}` })
    let ty = cy + cw + 16
    ty += text(`product${i}`, ['Everyday tote', 'Classic tee', 'Canvas sneaker', 'Wool beanie', 'Linen shirt', 'Leather wallet', 'Water bottle', 'Sunglasses'][i % 8], 'h4', x, ty, cw) + 4
    text(`price${i}`, ['$39', '$25', '$79', '$19', '$55', '$45', '$22', '$65'][i % 8], 'body', x, ty, cw - 48)
    el('icon', x + cw - 40, ty, 40, 40, { role: `add${i}`, text: '+' })
  }

  switch (kind) {
    case 'navbar': {
      height = mobile ? 64 : 80
      const mid = height / 2
      el('box', g.margin, mid - 16, 120, 32, { role: 'logo', text: 'Logo' })
      if (mobile) {
        el('icon', width - g.margin - 32, mid - 16, 32, 32, { role: 'menu', text: '☰' })
      } else {
        const links = ['Home', 'About', 'Services', 'Contact']
        const startX = width - g.margin - 140 - links.length * 96
        links.forEach((l, i) => text(`link${i}`, l, 'small', startX + i * 96, mid - 12, 80, 'center'))
        el('button', width - g.margin - 128, mid - 22, 128, 44, { role: 'cta', text: 'Get started', variant: 'primary' })
      }
      break
    }
    case 'hero': {
      if (mobile) {
        let y = 48
        y += text('title', 'A clear headline that says what you do', 'h1', g.margin, y, full) + 16
        y += text('body', 'One or two sentences that explain the value and who it’s for.', 'bodyLg', g.margin, y, full) + 24
        el('button', g.margin, y, full, 48, { role: 'cta', text: 'Get started', variant: 'primary' })
        y += 64
        el('image', g.margin, y, full, 240, { role: 'image' })
        height = y + 240 + 48
      } else {
        const textCols = tablet ? 8 : 6
        const tw = g.span(textCols)
        let y = tablet ? 64 : 120
        y += text('title', 'A clear headline that says what you do', 'display', g.x(0), y, tw) + 24
        y += text('body', 'One or two sentences that explain the value and who it’s for. Keep it short.', 'bodyLg', g.x(0), y, tw) + 32
        el('button', g.x(0), y, 168, 52, { role: 'cta', text: 'Get started', variant: 'primary' })
        el('button', g.x(0) + 184, y, 152, 52, { role: 'cta2', text: 'Learn more', variant: 'secondary' })
        if (tablet) {
          el('image', g.x(0), y + 84, full, 320, { role: 'image' })
          height = y + 84 + 320 + 64
        } else {
          el('image', g.x(7), 96, g.span(5), 448, { role: 'image' })
          height = Math.max(y + 52 + 120, 640)
        }
      }
      break
    }
    case 'logos': {
      height = mobile ? 200 : 160
      tone = 'muted'
      text('label', 'Trusted by teams at', 'caption', g.margin, 32, full, 'center')
      const count = mobile ? 3 : tablet ? 4 : 6 // 6 logos need more room than a tablet has
      const w = mobile ? 88 : 128
      const gap = (full - count * w) / (count - 1)
      for (let i = 0; i < count; i++) el('box', g.margin + i * (w + gap), mobile ? 88 : 80, w, 40, { role: `logo${i}`, text: 'Logo' })
      break
    }
    case 'features': {
      let y = mobile ? 48 : 96
      y += text('title', 'Why choose us', 'h2', g.margin, y, full, 'center') + 16
      y += text('body', 'A short intro to the benefits.', 'body', center(Math.min(full, 560)), y, Math.min(full, 560), 'center') + 48
      const perRow = mobile ? 1 : 3
      const span = g.columns / perRow
      const cardH = 216
      for (let i = 0; i < 3; i++) {
        const col = (i % perRow) * span
        const row = Math.floor(i / perRow)
        const x = g.x(col)
        const cy = y + row * (cardH + 24)
        el('box', x, cy, g.span(span), cardH, { role: `card${i}` })
        el('icon', x + 24, cy + 24, 48, 48, { role: `icon${i}`, text: '★' })
        text(`cardTitle${i}`, ['Fast', 'Reliable', 'Friendly'][i], 'h3', x + 24, cy + 88, g.span(span) - 48)
        text(`cardBody${i}`, 'Explain this benefit in a sentence or two.', 'body', x + 24, cy + 128, g.span(span) - 48)
      }
      height = y + Math.ceil(3 / perRow) * (cardH + 24) - 24 + (mobile ? 48 : 96)
      break
    }
    case 'split': {
      if (mobile) {
        el('image', g.margin, 48, full, 240, { role: 'image' })
        let y = 312
        y += text('title', 'Tell your story', 'h2', g.margin, y, full) + 16
        y += text('body', 'A paragraph about the product, the team or the process.', 'body', g.margin, y, full) + 24
        el('button', g.margin, y, full, 48, { role: 'cta', text: 'Read more', variant: 'secondary' })
        height = y + 48 + 48
      } else {
        const half = g.columns / 2
        el('image', g.x(0), 96, g.span(half), 400, { role: 'image' })
        let y = 160
        const x = g.x(half) + (tablet ? 0 : g.colW)
        const w = g.span(half) - (tablet ? 0 : g.colW)
        y += text('title', 'Tell your story', 'h2', x, y, w) + 16
        y += text('body', 'A paragraph about the product, the team or the process. Two to four lines work best.', 'body', x, y, w) + 24
        el('button', x, y, 152, 48, { role: 'cta', text: 'Read more', variant: 'secondary' })
        height = 592
      }
      break
    }
    case 'testimonial': {
      tone = 'muted'
      const w = Math.min(full, 720)
      let y = mobile ? 48 : 96
      y += text('quote', '“A short, specific quote from a happy client that builds trust.”', 'h3', center(w), y, w, 'center') + 32
      el('avatar', width / 2 - 28, y, 56, 56, { role: 'avatar' })
      y += 72
      y += text('name', 'Client Name · Company', 'small', center(w), y, w, 'center')
      height = y + (mobile ? 48 : 96)
      break
    }
    case 'pricing': {
      let y = mobile ? 48 : 96
      y += text('title', 'Simple pricing', 'h2', g.margin, y, full, 'center') + 48
      const perRow = mobile ? 1 : 3
      const span = g.columns / perRow
      const cardH = 360
      for (let i = 0; i < 3; i++) {
        const x = g.x((i % perRow) * span)
        const cy = y + Math.floor(i / perRow) * (cardH + 24)
        const w = g.span(span)
        el('box', x, cy, w, cardH, { role: `plan${i}` })
        text(`planName${i}`, ['Starter', 'Pro', 'Business'][i], 'h4', x + 24, cy + 24, w - 48)
        text(`planPrice${i}`, ['$19', '$49', '$99'][i], 'h1', x + 24, cy + 64, w - 48)
        text(`planList${i}`, 'Feature one\nFeature two\nFeature three', 'body', x + 24, cy + 136, w - 48)
        el('button', x + 24, cy + cardH - 72, w - 48, 48, { role: `planCta${i}`, text: 'Choose plan', variant: i === 1 ? 'primary' : 'secondary' })
      }
      height = y + Math.ceil(3 / perRow) * (cardH + 24) - 24 + (mobile ? 48 : 96)
      break
    }
    case 'gallery': {
      let y = mobile ? 48 : 96
      y += text('title', 'Our work', 'h2', g.margin, y, full) + 32
      const perRow = mobile ? 2 : tablet ? 3 : 4
      const gap = g.gutter
      const w = (full - gap * (perRow - 1)) / perRow
      const rows = 2
      for (let r = 0; r < rows; r++) for (let c = 0; c < perRow; c++) el('image', g.margin + c * (w + gap), y + r * (w * 0.75 + gap), w, w * 0.75, { role: `img${r}-${c}` })
      height = snapH(y + rows * (w * 0.75 + gap) - gap + (mobile ? 48 : 96))
      break
    }
    case 'faq': {
      const w = Math.min(full, 800)
      const x = center(w)
      let y = mobile ? 48 : 96
      y += text('title', 'Frequently asked questions', 'h2', x, y, w) + 32
      for (let i = 0; i < 4; i++) {
        el('box', x, y, w, 64, { role: `q${i}` })
        text(`qText${i}`, `Question ${i + 1}?`, 'h4', x + 24, y + 20, w - 96)
        el('icon', x + w - 48, y + 20, 24, 24, { role: `qIcon${i}`, text: '+' })
        y += 80
      }
      height = y - 16 + (mobile ? 48 : 96)
      break
    }
    case 'cta': {
      tone = 'dark'
      const w = Math.min(full, 720)
      let y = mobile ? 56 : 96
      y += text('title', 'Ready to get started?', 'h2', center(w), y, w, 'center') + 16
      y += text('body', 'One line that removes the last bit of doubt.', 'bodyLg', center(w), y, w, 'center') + 32
      el('button', mobile ? g.margin : width / 2 - 96, y, mobile ? full : 192, 52, { role: 'cta', text: 'Get started', variant: 'primary' })
      height = y + 52 + (mobile ? 56 : 96)
      break
    }
    case 'form': {
      const w = Math.min(full, 560)
      const x = center(w)
      let y = mobile ? 48 : 96
      y += text('title', 'Get in touch', 'h2', x, y, w) + 32
      for (const [i, label] of ['Name', 'Email', 'Message'].entries()) {
        y += text(`label${i}`, label, 'small', x, y, w) + 4
        el('input', x, y, w, label === 'Message' ? 128 : 48, { role: `input${i}`, text: label === 'Email' ? 'you@example.com' : '' })
        y += (label === 'Message' ? 128 : 48) + 24
      }
      el('button', x, y, mobile ? w : 160, 48, { role: 'submit', text: 'Send message', variant: 'primary' })
      height = y + 48 + (mobile ? 48 : 96)
      break
    }
    case 'footer': {
      tone = 'dark'
      const cols = mobile ? 2 : 4
      const span = g.columns / cols
      let maxY = 0
      for (let c = 0; c < cols; c++) {
        const x = g.x(c * span)
        let y = 64
        y += text(`colTitle${c}`, ['Company', 'Product', 'Resources', 'Legal'][c], 'h4', x, y, g.span(span)) + 16
        y += text(`colLinks${c}`, 'Link one\nLink two\nLink three', 'small', x, y, g.span(span))
        maxY = Math.max(maxY, y)
      }
      el('divider', g.margin, maxY + 40, full, 8, { role: 'divider' })
      text('legal', '© 2026 Company. All rights reserved.', 'caption', g.margin, maxY + 64, full)
      height = maxY + 120
      break
    }
    /* ------------------------------------------------ local business */
    case 'hours': {
      const w = Math.min(full, 640)
      const x = center(w)
      let y = mobile ? 48 : 96
      y += text('title', 'Opening hours', 'h2', x, y, w, 'center') + 8
      y += text('body', 'Walk-ins welcome. Book ahead on weekends.', 'body', x, y, w, 'center') + 32
      const days: [string, string][] = [
        ['Monday', '9:00 – 18:00'],
        ['Tuesday', '9:00 – 18:00'],
        ['Wednesday', '9:00 – 18:00'],
        ['Thursday', '9:00 – 20:00'],
        ['Friday', '9:00 – 20:00'],
        ['Saturday', '10:00 – 16:00'],
        ['Sunday', 'Closed'],
      ]
      const half = w / 2
      days.forEach(([d, h], i) => {
        text(`day${i}`, d, 'body', x, y, half - 8)
        text(`time${i}`, h, 'body', x + half, y, half, 'right')
        y += 40
        if (i < days.length - 1) el('divider', x, y - 12, w, 8, { role: `rule${i}` })
      })
      y += 16
      text('note', 'Holiday hours may vary. Call (555) 123-4567.', 'caption', x, y, w, 'center')
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'location': {
      tone = 'muted'
      if (mobile) {
        let y = 48
        y += text('title', 'Visit us', 'h2', g.margin, y, full) + 16
        el('image', g.margin, y, full, 240, { role: 'map' })
        y += 256
        y += text('address', '123 Main Street\nSpringfield, ST 12345', 'body', g.margin, y, full) + 16
        el('button', g.margin, y, full, 48, { role: 'cta', text: 'Get directions', variant: 'primary' })
      } else if (tablet) {
        let y = 96
        y += text('title', 'Visit us', 'h2', g.x(0), y, full) + 24
        el('image', g.x(0), y, full, 320, { role: 'map' })
        y += 344
        const col = g.span(4)
        text('address', '123 Main Street\nSpringfield, ST 12345', 'body', g.x(0), y, col)
        text('contact', '(555) 123-4567\nhello@example.com', 'body', g.x(4), y, col)
        el('button', g.x(0), y + 80, 184, 48, { role: 'cta', text: 'Get directions', variant: 'primary' })
      } else {
        const mapCols = 7
        const y = 96
        el('image', g.x(0), y, g.span(mapCols), 400, { role: 'map' })
        const x = g.x(mapCols) + g.colW / 2
        const tw = width - g.margin - x
        let ty = y + 32
        ty += text('title', 'Visit us', 'h2', x, ty, tw) + 16
        ty += text('address', '123 Main Street\nSpringfield, ST 12345', 'bodyLg', x, ty, tw) + 16
        ty += text('contact', '(555) 123-4567\nhello@example.com', 'body', x, ty, tw) + 24
        ty += text('parking', 'Free parking behind the building.', 'small', x, ty, tw) + 24
        el('button', x, ty, 184, 48, { role: 'cta', text: 'Get directions', variant: 'primary' })
      }
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'team':
    case 'speakers': {
      const speakers = kind === 'speakers'
      let y = mobile ? 48 : 96
      y += text('title', speakers ? 'Speakers' : 'Meet the team', 'h2', g.margin, y, full, 'center') + 16
      y += text('body', speakers ? 'Learn from people who do this every day.' : 'The people you’ll work with.', 'body', g.margin, y, full, 'center') + 40
      const perRow = mobile || tablet ? 2 : 4
      const names = ['Alex Morgan', 'Sam Lee', 'Jordan Diaz', 'Riley Chen']
      const roles = speakers ? ['Opening keynote', 'Design systems', 'Accessibility', 'Closing panel'] : ['Founder', 'Designer', 'Developer', 'Support']
      grid(4, perRow, y, 0, (x, cy, cw, i) => {
        const photo = Math.min(cw, speakers ? 240 : 128)
        if (speakers) el('image', x, cy, cw, Math.min(cw, 200), { role: `photo${i}` })
        else el('avatar', x + cw / 2 - photo / 2, cy, photo, photo, { role: `photo${i}` })
        const ty = cy + (speakers ? Math.min(cw, 200) : photo) + 16
        const th = text(`name${i}`, names[i], 'h4', x, ty, cw, speakers ? 'left' : 'center')
        text(`role${i}`, roles[i], 'small', x, ty + th + 4, cw, speakers ? 'left' : 'center')
      })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'menu': {
      let y = mobile ? 48 : 96
      y += text('title', 'Menu', 'h2', g.margin, y, full, 'center') + 8
      y += text('body', 'Seasonal dishes, made fresh every day.', 'body', g.margin, y, full, 'center') + 40
      const cw = mobile ? full : g.span(g.columns / 2) - (tablet ? 0 : g.colW / 2)
      const groups: [string, [string, string][]][] = [
        ['Starters', [['Soup of the day', '$7'], ['Garden salad', '$9'], ['Bruschetta', '$8']]],
        ['Mains', [['Grilled salmon', '$22'], ['Mushroom risotto', '$18'], ['Steak frites', '$26']]],
      ]
      let stackY = y
      groups.forEach(([heading, rows], c) => {
        const x = mobile ? g.margin : c === 0 ? g.x(0) : width - g.margin - cw
        let cy = mobile ? stackY : y
        cy += text(`group${c}`, heading, 'h3', x, cy, cw) + 16
        rows.forEach(([n, p], i) => {
          text(`item${c}-${i}`, n, 'h4', x, cy, cw - 80)
          text(`price${c}-${i}`, p, 'h4', x + cw - 72, cy, 72, 'right')
          cy += 32
          cy += text(`desc${c}-${i}`, 'A short description of the dish.', 'small', x, cy, cw - 80) + 24
        })
        stackY = cy + 16
      })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }

    /* ------------------------------------------------------ events */
    case 'schedule': {
      const w = Math.min(full, 960)
      const x = center(w)
      let y = mobile ? 48 : 96
      y += text('title', 'Event schedule', 'h2', x, y, w) + 24
      const tabW = mobile ? (w - 16) / 3 : 128
      for (const [i, d] of ['Day 1', 'Day 2', 'Day 3'].entries()) el('button', x + i * (tabW + 8), y, tabW, 40, { role: `tab${i}`, text: d, variant: i === 0 ? 'primary' : 'secondary' })
      y += 72
      const items: [string, string, string][] = [
        ['09:00', 'Registration & coffee', 'Main hall'],
        ['10:00', 'Opening keynote', 'Alex Morgan · Stage A'],
        ['11:30', 'Workshop: hands-on session', 'Room 2'],
        ['13:00', 'Lunch break', 'Terrace'],
        ['14:00', 'Panel discussion', 'Stage A'],
      ]
      const timeW = tablet ? 120 : 160
      items.forEach(([t, title, meta], i) => {
        el('divider', x, y, w, 8, { role: `rule${i}` })
        y += 24
        if (mobile) {
          y += text(`time${i}`, t, 'caption', x, y, w) + 4
          y += text(`session${i}`, title, 'h4', x, y, w) + 4
          y += text(`meta${i}`, meta, 'small', x, y, w) + 16
        } else {
          text(`time${i}`, t, 'h4', x, y, timeW - 16)
          const th = text(`session${i}`, title, 'h4', x + timeW, y, w - timeW - 136)
          const mh = text(`meta${i}`, meta, 'small', x + timeW, y + th + 4, w - timeW - 136)
          el('button', x + w - 120, y, 120, 40, { role: `add${i}`, text: 'Add', variant: 'secondary' })
          y += Math.max(th + mh + 4, 40) + 16
        }
      })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'eventDetails': {
      tone = 'dark'
      const w = Math.min(full, 800)
      const x = center(w)
      let y = mobile ? 56 : 112
      el('box', width / 2 - 48, y, 96, 88, { role: 'date', text: 'JUN 14' })
      y += 112
      y += text('title', 'Event name 2026', mobile ? 'h1' : 'display', x, y, w, 'center') + 16
      y += text('when', 'Saturday 14 June · 10:00 – 17:00\nVenue name, City', 'bodyLg', x, y, w, 'center') + 32
      const boxW = mobile ? (w - 24) / 4 : 112
      const startX = width / 2 - (boxW * 4 + 24) / 2
      for (const [i, label] of ['Days', 'Hours', 'Min', 'Sec'].entries()) {
        const bx = startX + i * (boxW + 8)
        el('box', bx, y, boxW, 72, { role: `count${i}`, text: ['12', '08', '45', '30'][i] })
        text(`countLabel${i}`, label, 'caption', bx, y + 80, boxW, 'center')
      }
      y += 136
      el('button', mobile ? x : width / 2 - 112, y, mobile ? w : 224, 52, { role: 'cta', text: 'Get tickets', variant: 'primary' })
      height = b.bottom() + (mobile ? 56 : 112)
      break
    }

    /* -------------------------------------------------------- shop */
    case 'productCarousel': {
      let y = mobile ? 48 : 96
      const th = text('title', 'Best sellers', 'h2', g.margin, y, full - (mobile ? 104 : 256))
      if (!mobile) text('viewAll', 'View all →', 'small', width - g.margin - 240, y + 8, 128, 'right')
      el('icon', width - g.margin - 96, y, 40, 40, { role: 'prev', text: '‹' })
      el('icon', width - g.margin - 48, y, 40, 40, { role: 'next', text: '›' })
      y += Math.max(th, 40) + 32
      const perRow = mobile ? 2 : tablet ? 3 : 4
      grid(perRow, perRow, y, 0, productCard)
      text('dots', '●  ○  ○', 'small', g.margin, b.bottom() + 24, full, 'center')
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'productGrid': {
      let y = mobile ? 48 : 96
      y += text('title', 'Shop all', 'h2', g.margin, y, full) + 24
      if (mobile) {
        el('input', g.margin, y, full, 48, { role: 'search', text: 'Search products' })
        y += 64
        const half = (full - 16) / 2
        el('button', g.margin, y, half, 40, { role: 'filter', text: 'Filter', variant: 'secondary' })
        el('button', width - g.margin - half, y, half, 40, { role: 'sort', text: 'Sort', variant: 'secondary' })
        y += 64
      } else {
        for (const [i, c] of ['All', 'New', 'Sale', 'Accessories'].entries()) el('button', g.margin + i * 128, y, 112, 40, { role: `chip${i}`, text: c, variant: i === 0 ? 'primary' : 'secondary' })
        el('input', width - g.margin - 200, y, 200, 40, { role: 'sort', text: 'Sort: Featured' })
        y += 72
      }
      const perRow = mobile ? 2 : tablet ? 3 : 4
      grid(perRow * 2, perRow, y, 0, productCard)
      el('button', width / 2 - 96, b.bottom() + 40, 192, 48, { role: 'more', text: 'Load more', variant: 'secondary' })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'productDetail': {
      const imgCols = mobile ? 4 : tablet ? 4 : 6
      const imgW = g.span(imgCols)
      const imgH = mobile ? 320 : imgW
      let y = mobile ? 32 : 64
      text('breadcrumb', 'Shop / Category / Product', 'caption', g.margin, y, full)
      y += 40
      el('image', g.x(0), y, imgW, imgH, { role: 'image' })
      const thumbs = 4
      const tw = (imgW - 8 * (thumbs - 1)) / thumbs
      const thumbY = y + imgH + 8
      for (let i = 0; i < thumbs; i++) el('image', g.x(0) + i * (tw + 8), thumbY, tw, tw, { role: `thumb${i}` })
      const x = mobile ? g.margin : g.x(imgCols) + (tablet ? 0 : g.colW)
      const w = mobile ? full : width - g.margin - x
      let ty = mobile ? thumbY + tw + 32 : y
      ty += text('title', 'Product name', 'h1', x, ty, w) + 8
      ty += text('rating', '★★★★☆  128 reviews', 'small', x, ty, w) + 16
      ty += text('price', '$49.00', 'h3', x, ty, w) + 16
      ty += text('body', 'A short description of the product: what it is, what it’s made of and why people love it.', 'body', x, ty, w) + 24
      ty += text('sizeLabel', 'Size', 'small', x, ty, w) + 8
      for (const [i, size] of ['S', 'M', 'L', 'XL'].entries()) el('box', x + i * 64, ty, 56, 44, { role: `size${i}`, text: size })
      ty += 68
      el('input', x, ty, 88, 52, { role: 'qty', text: '1' })
      el('button', x + 104, ty, Math.min(w - 104, 280), 52, { role: 'cta', text: 'Add to cart', variant: 'primary' })
      ty += 76
      text('shipping', 'Free shipping over $50 · 30-day returns', 'small', x, ty, w)
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'categories': {
      let y = mobile ? 48 : 96
      y += text('title', 'Shop by category', 'h2', g.margin, y, full) + 32
      const perRow = mobile || tablet ? 2 : 4
      grid(4, perRow, y, 0, (x, cy, cw, i) => {
        el('image', x, cy, cw, cw * 0.75, { role: `img${i}` })
        text(`name${i}`, ['Clothing', 'Shoes', 'Bags', 'Accessories'][i], 'h4', x, cy + cw * 0.75 + 16, cw)
      })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }

    /* ----------------------------------------------------- content */
    case 'blog': {
      let y = mobile ? 48 : 96
      y += text('title', 'Latest articles', 'h2', g.margin, y, full) + 32
      grid(3, mobile ? 1 : 3, y, 0, (x, cy, cw, i) => {
        el('image', x, cy, cw, 200, { role: `img${i}` })
        let ty = cy + 216
        ty += text(`date${i}`, ['12 May 2026', '28 April 2026', '9 April 2026'][i], 'caption', x, ty, cw) + 8
        ty += text(`postTitle${i}`, ['How we plan a website', 'Five quick SEO wins', 'Behind the scenes'][i], 'h4', x, ty, cw) + 8
        ty += text(`excerpt${i}`, 'A one or two sentence summary of the article.', 'small', x, ty, cw) + 12
        text(`more${i}`, 'Read more →', 'small', x, ty, cw)
      })
      height = b.bottom() + (mobile ? 48 : 96)
      break
    }
    case 'stats': {
      tone = 'muted'
      grid(4, mobile ? 2 : 4, mobile ? 48 : 80, 0, (x, cy, cw, i) => {
        const h = text(`stat${i}`, ['250+', '12', '98%', '24/7'][i], 'h1', x, cy, cw, 'center')
        text(`statLabel${i}`, ['Projects', 'Years', 'Happy clients', 'Support'][i], 'small', x, cy + h + 4, cw, 'center')
      })
      height = b.bottom() + (mobile ? 48 : 80)
      break
    }
    default: {
      height = 320
    }
  }
  return { id: wid('sec'), kind, name: TEMPLATES.find((t) => t.id === kind)?.name ?? 'Section', height: snapH(height), tone, elements: els }
}

function snapH(h: number) {
  return Math.max(64, snap(h, 8))
}

/**
 * Rebuild a section for another frame width (e.g. desktop -> mobile),
 * keeping your text for elements with the same template role.
 * Blank/custom sections are scaled proportionally instead.
 */
export function adaptSection(section: WfSection, fromWidth: number, toWidth: number, types: Types): WfSection {
  if (section.kind === 'blank' || !TEMPLATES.some((t) => t.id === section.kind)) {
    const k = toWidth / fromWidth
    return {
      ...section,
      id: wid('sec'),
      elements: section.elements.map((e) => ({ ...e, id: wid(), x: snap(e.x * k, 8), w: Math.max(8, snap(e.w * k, 8)) })),
    }
  }
  const fresh = createSection(section.kind, toWidth, types)
  const texts = new Map(section.elements.filter((e) => e.role && e.text !== undefined).map((e) => [e.role!, e.text!]))
  return {
    ...fresh,
    name: section.name,
    tone: section.tone,
    elements: fresh.elements.map((e) => {
      const t = e.role ? texts.get(e.role) : undefined
      if (t === undefined || e.text === undefined) return e
      if (e.type === 'text' && e.textStyle) {
        const ts = types[e.textStyle]
        return { ...e, text: t, h: snap(estimateTextHeight(t, ts.size, ts.lineHeight, e.w) + 4, 8) }
      }
      return { ...e, text: t }
    }),
  }
}
