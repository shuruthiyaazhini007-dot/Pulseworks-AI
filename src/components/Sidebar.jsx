import { Activity, BarChart2, CheckSquare, ChevronLeft, ChevronRight, LayoutDashboard, Settings, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { label: 'Dashboard', icon: LayoutDashboard, page: 'dashboard' },
  { label: 'Tasks',     icon: CheckSquare,     page: 'tasks'     },
  { label: 'Analytics', icon: BarChart2,        page: 'analytics' },
  { label: 'Workspace Live', icon: Activity,    page: 'workspace-live' },
  { label: 'Settings',  icon: Settings,         page: 'settings'  },
]

export default function Sidebar({ activePage, isAdmin, isOpen, onClose, onNavigate }) {
  const [collapsed, setCollapsed] = useState(false)
  const navItems = isAdmin
    ? [...NAV_ITEMS, { label: 'Admin', icon: ShieldCheck, page: 'admin' }]
    : NAV_ITEMS

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close workspace navigation"
          onClick={onClose}
          className="fixed inset-x-0 bottom-0 top-14 z-20 bg-black/30 md:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-14 left-0 z-30 bg-gray-50 border-r border-gray-200 flex flex-col py-4 shrink-0 transition-all duration-200 md:relative md:inset-auto md:z-auto md:translate-x-0',
          collapsed ? 'w-14' : 'w-56',
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        )}
      >
      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="absolute -right-3 top-6 w-6 h-6 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-500 hover:text-indigo-600 z-10 cursor-pointer"
      >
        {collapsed
          ? <ChevronRight className="w-3 h-3" />
          : <ChevronLeft  className="w-3 h-3" />}
      </button>

      <nav className="flex flex-col gap-1 px-2">
        {navItems.map(({ label, icon: Icon, page }) => (
          <button
            key={page}
            onClick={() => {
              onNavigate(page)
              onClose()
            }}
            title={collapsed ? label : undefined}
            className={cn(
              'flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors text-left w-full cursor-pointer',
              activePage === page
                ? 'bg-indigo-100 text-indigo-700 font-medium'
                : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
            )}
          >
            <Icon className="w-4 h-4 shrink-0" />
            {!collapsed && <span>{label}</span>}
          </button>
        ))}
      </nav>

      {/* Workspace badge */}
      {!collapsed && (
        <div className="mt-auto mx-2 px-3 py-2 rounded-lg bg-indigo-50 border border-indigo-100">
          <p className="text-xs font-medium text-indigo-700">Enterprise Workspace</p>
          <p className="text-xs text-indigo-500 mt-0.5">5 members · Free trial</p>
        </div>
      )}
      </aside>
    </>
  )
}
