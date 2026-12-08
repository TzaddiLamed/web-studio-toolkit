import { Link } from 'react-router'

export function NotFound() {
  return (
    <div className="p-10 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <Link to="/" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
        ← Back to the dashboard
      </Link>
    </div>
  )
}
