import { Bell, LogOut, Menu, Search, Settings, Zap } from 'lucide-react'
import { Button } from '@/components/ui/Button'

export default function Navbar({ user, onNavigate, onLogout, onOpenSidebar }) {
  const initials = user.name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-4 md:px-6 shrink-0 z-10">
      {/* Brand */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open workspace navigation"
          className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 md:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>
        <button
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-2 cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center">
            <Zap className="w-4 h-4 text-white" fill="white" />
          </div>
          <span className="font-bold text-base text-gray-900 hidden sm:block">
            PulseWorks <span className="text-indigo-600">AI</span>
          </span>
        </button>
      </div>

      {/* Search */}
      <div className="hidden md:flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 h-9 w-64 lg:w-80">
        <Search className="w-4 h-4 text-gray-400 shrink-0" />
        <input
          placeholder="Search tasks, docs, people…"
          className="bg-transparent text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none w-full"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
        </Button>
        <Button variant="ghost" size="icon" onClick={() => onNavigate('settings')}>
          <Settings className="w-4 h-4" />
        </Button>
        <div
          title={`${user.name} (${user.role})`}
          className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-white font-semibold text-xs select-none"
        >
          {initials}
        </div>
        <Button variant="ghost" size="sm" onClick={onLogout} aria-label="Sign out">
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
      </div>
    </header>
  )
}
