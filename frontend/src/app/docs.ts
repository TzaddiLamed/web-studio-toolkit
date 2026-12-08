/**
 * Loads the user guide (docs/user-guide/*.md at the project root) so the
 * "How to use" drawer shows the same docs you can read on disk/GitHub.
 */
const files = import.meta.glob('../../../docs/user-guide/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export const userGuide: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [path.split('/').pop()!.replace(/\.md$/, ''), text]),
)

/** Guide page for a tool id, or the getting-started README for the dashboard. */
export function guideFor(toolId: string | null | undefined): string {
  if (toolId && userGuide[toolId]) return userGuide[toolId]
  return userGuide['README'] ?? '# User guide\n\nNo guide found in docs/user-guide.'
}
