import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { workspaceSocket } from '@/lib/socket'

export default function WorkspaceLivePage() {
  const [messages, setMessages] = useState([])
  const [activities, setActivities] = useState([])
  const [message, setMessage] = useState('')
  const [connected, setConnected] = useState(workspaceSocket.connected)
  const [connectionError, setConnectionError] = useState('')
  const [messageError, setMessageError] = useState('')

  useEffect(() => {
    const handleConnect = () => {
      setConnected(true)
      setConnectionError('')
    }
    const handleDisconnect = () => setConnected(false)
    const handleConnectError = (error) => {
      setConnected(false)
      setConnectionError(error.message || 'Unable to connect to the live workspace.')
    }
    const addActivity = (activity) => {
      setActivities((current) => [activity, ...current].slice(0, 50))
    }
    const handleMessage = (chatMessage) => {
      setMessages((current) => [...current, chatMessage].slice(-100))
    }

    workspaceSocket.on('connect', handleConnect)
    workspaceSocket.on('disconnect', handleDisconnect)
    workspaceSocket.on('connect_error', handleConnectError)
    workspaceSocket.on('activity:connected', addActivity)
    workspaceSocket.on('activity:update', addActivity)
    workspaceSocket.on('chat:message', handleMessage)
    workspaceSocket.connect()
    setConnected(workspaceSocket.connected)

    return () => {
      workspaceSocket.off('connect', handleConnect)
      workspaceSocket.off('disconnect', handleDisconnect)
      workspaceSocket.off('connect_error', handleConnectError)
      workspaceSocket.off('activity:connected', addActivity)
      workspaceSocket.off('activity:update', addActivity)
      workspaceSocket.off('chat:message', handleMessage)
      workspaceSocket.disconnect()
    }
  }, [])

  function sendMessage(event) {
    event.preventDefault()
    const trimmedMessage = message.trim()
    if (!trimmedMessage || !connected) return

    setMessageError('')
    workspaceSocket.emit('chat:send', { message: trimmedMessage }, (result) => {
      if (result?.error) {
        setMessageError(result.error)
        return
      }
      setMessage('')
    })
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-xl font-bold text-gray-900">Workspace Live</h1>
        <p className="mt-0.5 text-sm text-gray-500">
          Real-time task activity and team communication.
        </p>
      </header>

      <section
        aria-live="polite"
        className={`flex items-center gap-3 rounded-xl border p-4 ${
          connected
            ? 'border-emerald-200 bg-emerald-50'
            : 'border-red-200 bg-red-50'
        }`}
      >
        <span className={`h-3 w-3 rounded-full ${connected ? 'bg-emerald-500' : 'bg-red-500'}`} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-gray-900">
            {connected ? 'Connected to the live workspace' : 'Connection lost'}
          </p>
          <p className="text-sm text-gray-600">
            {connectionError || (connected ? 'Live updates are enabled.' : 'Reconnecting…')}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
          connected ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
        }`}>
          {connected ? 'ONLINE' : 'OFFLINE'}
        </span>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="flex min-h-[420px] flex-col rounded-xl border border-gray-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-gray-900">Live Activity Feed</h2>
            <p className="mt-1 text-xs text-gray-500">Task changes from workspace members</p>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto">
            {activities.length === 0 ? (
              <p className="rounded-lg border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                New workspace activity will appear here.
              </p>
            ) : activities.map((activity, index) => (
              <article key={`${activity.timestamp}-${index}`} className="rounded-lg border border-gray-100 p-3">
                <p className="text-sm text-gray-800">{activity.message}</p>
                <time className="mt-1 block text-xs text-gray-400" dateTime={activity.timestamp}>
                  {new Date(activity.timestamp).toLocaleString()}
                </time>
              </article>
            ))}
          </div>
        </section>

        <section className="flex min-h-[420px] flex-col rounded-xl border border-gray-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="font-semibold text-gray-900">Workspace Chat</h2>
            <p className="mt-1 text-xs text-gray-500">Messages are visible to connected workspace members</p>
          </div>
          <div className="mb-4 flex-1 space-y-3 overflow-y-auto rounded-lg bg-gray-50 p-3" aria-live="polite">
            {messages.length === 0 ? (
              <div className="flex h-full min-h-48 items-center justify-center text-center text-sm text-gray-500">
                Start a conversation with your workspace.
              </div>
            ) : messages.map((chatMessage, index) => (
              <article key={`${chatMessage.timestamp}-${index}`} className="rounded-lg border border-gray-100 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs text-indigo-700">{chatMessage.userName}</strong>
                  <time className="text-xs text-gray-400" dateTime={chatMessage.timestamp}>
                    {new Date(chatMessage.timestamp).toLocaleTimeString()}
                  </time>
                </div>
                <p className="mt-2 break-words text-sm text-gray-800">{chatMessage.message}</p>
              </article>
            ))}
          </div>
          <form onSubmit={sendMessage} className="flex gap-2">
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={1000}
              disabled={!connected}
              aria-label="Workspace message"
              placeholder="Type a message…"
              className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-gray-100"
            />
            <button
              type="submit"
              disabled={!connected || !message.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
          {messageError && <p role="alert" className="mt-2 text-xs text-red-600">{messageError}</p>}
        </section>
      </div>
    </div>
  )
}
