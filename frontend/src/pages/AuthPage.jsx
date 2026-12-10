import { useState } from 'react'
import { Zap } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export default function AuthPage({ onAuthenticate, initialError }) {
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const isRegistering = mode === 'register'

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await onAuthenticate(mode, { name, email, password })
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSubmitting(false)
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode)
    setError('')
  }

  return (
    <main className="min-h-screen bg-gray-100 flex items-center justify-center px-4 py-10">
      <section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-lg sm:p-9">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600">
            <Zap className="h-6 w-6 text-white" fill="white" />
          </div>
          <h1 className="text-xl font-bold text-gray-900">
            PulseWorks <span className="text-indigo-600">AI</span>
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {isRegistering ? 'Create your workspace account' : 'Sign in to your workspace'}
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 rounded-lg bg-gray-100 p-1" role="tablist" aria-label="Account access">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegistering}
            onClick={() => changeMode('login')}
            className={`rounded-md py-2 text-sm font-medium ${!isRegistering ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegistering}
            onClick={() => changeMode('register')}
            className={`rounded-md py-2 text-sm font-medium ${isRegistering ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
          >
            Create account
          </button>
        </div>

        {(error || initialError) && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error || initialError}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {isRegistering && (
            <Input
              label="Full name"
              name="name"
              autoComplete="name"
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          )}
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete={isRegistering ? 'new-password' : 'current-password'}
            minLength={isRegistering ? 10 : undefined}
            maxLength={128}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {isRegistering && (
            <p className="-mt-2 text-xs text-gray-500">Use at least 10 characters. New accounts start as members.</p>
          )}
          <Button type="submit" className="mt-1 w-full" disabled={submitting}>
            {submitting ? 'Please wait…' : isRegistering ? 'Create account' : 'Sign in'}
          </Button>
        </form>
      </section>
    </main>
  )
}
