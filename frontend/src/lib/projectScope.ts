/** Pure URL rule for app/ProjectScope.tsx (tested in projectScope.test.ts). */

/** Where to go after switching projects: same tool, but no job and no open document. */
export function projectSwitchTarget(pathname: string, search: string): string {
  const doc = /^\/tools\/([^/]+)\/[^/]+\/?$/.exec(pathname)
  const params = new URLSearchParams(search)
  params.delete('job')
  const qs = params.toString()
  return (doc ? `/tools/${doc[1]}` : pathname) + (qs ? `?${qs}` : '')
}
