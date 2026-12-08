import { History, LayoutDashboard } from 'lucide-react'
import { NavLink } from 'react-router'
import { cn } from '../lib/cn'
import { CATEGORIES, toolPath, toolsByCategory } from '../tools/registry'
import { JobsTray } from './JobsTray'
import { APP_NAME } from '../lib/brand'

export function Sidebar() {
  const link = ({ isActive }: { isActive: boolean }) =>
    cn(
      'group flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors',
      isActive ? 'bg-white text-ink font-medium shadow-xs ring-1 ring-line' : 'text-ink-soft hover:bg-white/70 hover:text-ink',
    )
  return (
    <nav aria-label="Tools" className="flex w-60 shrink-0 flex-col border-r border-line bg-paper">
      <div className="flex h-14 items-center gap-2 px-4">
        {/* same artwork as the browser tab icon (public/favicon.svg) */}
        <img src="/favicon.svg" alt="" className="size-7 shrink-0" data-testid="app-logo" />
        <span className="font-semibold tracking-tight">{APP_NAME}</span>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
        <NavLink to="/" end className={link}>
          <LayoutDashboard className="size-4" aria-hidden /> Dashboard
        </NavLink>
        <NavLink to="/activity" className={link} title="Everything done in this project, newest first">
          <History className="size-4" aria-hidden /> Activity
        </NavLink>
        {CATEGORIES.map((cat) => (
          <div key={cat.id}>
            <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wide text-ink-faint uppercase">{cat.label}</p>
            <ul className="space-y-0.5">
              {toolsByCategory(cat.id).map((t) => {
                const Icon = t.icon
                return (
                  <li key={t.id}>
                    <NavLink to={toolPath(t)} className={link} title={t.description}>
                      <Icon className="size-4 shrink-0" style={{ color: t.status === 'ready' ? t.accent : undefined }} aria-hidden />
                      <span className={cn('flex-1 truncate', t.status !== 'ready' && 'text-ink-faint')}>{t.name}</span>
                      {t.status !== 'ready' && <span className="text-[10px] text-ink-faint">soon</span>}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <JobsTray />
    </nav>
  )
}
