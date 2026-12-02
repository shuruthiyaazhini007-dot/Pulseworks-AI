import { useState } from 'react'
import { Bell, Save } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'

export default function SettingsPage() {
  const [apiUrl, setApiUrl] = useState(import.meta.env.VITE_API_BASE_URL ?? '')
  const [saved, setSaved]   = useState(false)
  const [workspaceName, setWorkspaceName] = useState(
    () => localStorage.getItem('pulseworks-name') ?? 'PulseWorks AI',
  )
  const [notifications, setNotifications] = useState(
    () => localStorage.getItem('pulseworks-notifications') !== 'false',
  )
  const [preferencesSaved, setPreferencesSaved] = useState(false)
  const [preferencesError, setPreferencesError] = useState('')

  function handleSave(e) {
    e.preventDefault()
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  function handleSavePreferences() {
    setPreferencesError('')
    try {
      localStorage.setItem('pulseworks-name', workspaceName.trim())
      localStorage.setItem('pulseworks-notifications', String(notifications))
      setPreferencesSaved(true)
    } catch (error) {
      setPreferencesError(error.message)
    }
  }

  const envRows = [
    { label: 'App Name',       value: import.meta.env.VITE_APP_NAME       },
    { label: 'Version',        value: import.meta.env.VITE_APP_VERSION     },
    { label: 'Environment',    value: import.meta.env.VITE_APP_ENV         },
    { label: 'Storage Region', value: import.meta.env.VITE_STORAGE_REGION  },
  ]

  const featureFlags = [
    { key: 'VITE_ENABLE_RAG',      label: 'RAG AI',   value: import.meta.env.VITE_ENABLE_RAG      },
    { key: 'VITE_ENABLE_REALTIME', label: 'Realtime', value: import.meta.env.VITE_ENABLE_REALTIME },
  ]

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500 mt-0.5">Manage workspace configuration and preferences.</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Workspace Preferences</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Input
            label="Workspace Name"
            value={workspaceName}
            onChange={(event) => {
              setWorkspaceName(event.target.value)
              setPreferencesSaved(false)
            }}
            maxLength={80}
          />
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={notifications}
              onChange={(event) => {
                setNotifications(event.target.checked)
                setPreferencesSaved(false)
              }}
              className="h-4 w-4 accent-indigo-600"
            />
            <Bell className="h-4 w-4 text-gray-500" />
            Enable workspace notifications
          </label>
          <div className="flex items-center gap-3">
            <Button onClick={handleSavePreferences} disabled={!workspaceName.trim()}>
              <Save className="h-4 w-4" />
              Save Preferences
            </Button>
            {preferencesSaved && <span role="status" className="text-sm font-medium text-emerald-600">Saved</span>}
          </div>
          {preferencesError && <p role="alert" className="text-sm text-red-600">{preferencesError}</p>}
        </CardContent>
      </Card>

      {/* App info */}
      <Card>
        <CardHeader><CardTitle>Application Info</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-0">
          {envRows.map(({ label, value }) => (
            <div key={label} className="flex justify-between py-2 border-b border-gray-50 last:border-0">
              <span className="text-sm text-gray-500">{label}</span>
              <span className="text-sm font-medium text-gray-800">{value ?? '—'}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* API config */}
      <Card>
        <CardHeader><CardTitle>API Configuration</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <Input
              label="API Base URL"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://api.example.com"
            />
            <p className="text-xs text-gray-400 -mt-2">
              Loaded from <code className="bg-gray-100 px-1 rounded">VITE_API_BASE_URL</code>.
              Session-only — never stored in source code.
            </p>
            <div className="flex items-center gap-3">
              <Button type="submit">Save Changes</Button>
              {saved && <span className="text-sm text-emerald-600 font-medium">✓ Saved successfully</span>}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Feature flags */}
      <Card>
        <CardHeader><CardTitle>Feature Flags</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {featureFlags.map(({ key, label, value }) => (
            <div key={key} className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-800">{label}</p>
                <p className="text-xs text-gray-400">{key}</p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${value === 'true' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                {value === 'true' ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Security notice */}
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="pt-5">
          <p className="text-xs font-semibold text-amber-800 mb-1">Security Notice</p>
          <p className="text-xs text-amber-700">
            Secrets such as <code className="bg-amber-100 px-1 rounded">AUTH_SECRET</code> are never
            exposed to the browser. Only <code className="bg-amber-100 px-1 rounded">VITE_</code>-prefixed
            variables are bundled by Vite. Keep sensitive keys server-side only.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
