'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/projects', label: 'Projects' },
  { href: '/sessions', label: 'Sessions' },
  { href: '/models', label: 'Models' },
]

export function Nav() {
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  return (
    <nav className="flex min-w-0 items-center justify-between gap-4 border-b px-6 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-1">
        <span className="font-semibold">Claude Usage Dashboard</span>
        <div className="flex flex-wrap gap-4">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn('text-sm text-muted-foreground hover:text-foreground', pathname === link.href && 'text-foreground font-medium')}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
      <Button variant="outline" size="sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
        {mounted ? (theme === 'dark' ? 'Light mode' : 'Dark mode') : 'Toggle theme'}
      </Button>
    </nav>
  )
}
