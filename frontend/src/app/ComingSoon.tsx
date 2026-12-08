import { Link } from 'react-router'
import { ToolIcon } from '../components/ToolPage'
import type { ToolDef } from '../tools/registry'

export function ComingSoon({ tool }: { tool: ToolDef }) {
  return (
    <div className="mx-auto max-w-xl p-10 text-center">
      <div className="mb-4 flex justify-center">
        <ToolIcon tool={tool} size="lg" />
      </div>
      <h1 className="text-xl font-semibold">{tool.name}</h1>
      <p className="mt-1 text-sm text-ink-soft">{tool.description}</p>
      <p className="mt-6 rounded-lg bg-white p-4 text-sm text-ink-soft ring-1 ring-line">
        This tool is planned for <strong>Phase {tool.phase}</strong>. See <code>docs/ROADMAP.md</code> for details.
      </p>
      <Link to="/" className="mt-6 inline-block text-sm font-medium text-accent hover:underline">
        ← Back to the dashboard
      </Link>
    </div>
  )
}
