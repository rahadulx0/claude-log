export function UnreadableBanner({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <div className="rounded-md border border-yellow-600/40 bg-yellow-600/10 px-4 py-2 text-sm text-yellow-500">
      {count} file{count === 1 ? '' : 's'} in ~/.claude couldn't be read and were skipped.
    </div>
  )
}
