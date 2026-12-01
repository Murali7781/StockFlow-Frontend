import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'

const timestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export default function NotificationsPage({ onNotify }) {
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    api.get('/notifications', { params: { page: 1, limit: 100 } }).then(({ data }) => {
      if (!active) return
      setItems(data.data.items || [])
      setUnreadCount(data.data.unreadCount || 0)
      setError('')
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [refresh])

  async function markRead(id) {
    try {
      await api.patch(`/notifications/${id}/read`)
      setRefresh((value) => value + 1)
    } catch (requestError) {
      onNotify(getErrorMessage(requestError), 'error')
    }
  }

  async function markAllRead() {
    try {
      await api.post('/notifications/read-all')
      setRefresh((value) => value + 1)
      onNotify('All notifications marked as read')
    } catch (requestError) {
      onNotify(getErrorMessage(requestError), 'error')
    }
  }

  return <section className="page-section">
    <div className="page-heading"><div>
      <p className="eyebrow">WORKSPACE UPDATES</p><h1>Notifications</h1>
      <p className="page-description">{unreadCount} unread notification{unreadCount === 1 ? '' : 's'}.</p>
    </div>
      {unreadCount > 0 && <button type="button" className="button button-secondary" onClick={markAllRead}>Mark all read</button>}
    </div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <div className="panel data-panel">
      <div className="notification-list">
        {loading ? <div className="table-state">Loading notifications…</div>
          : error ? <div className="table-state">Could not load notifications.</div>
            : items.length ? items.map((item) => <article className={`notification-row${item.readAt ? '' : ' notification-unread'}`} key={item.id}>
              <span className={`notification-kind notification-${item.kind.toLowerCase()}`} aria-hidden="true" />
              <div className="notification-copy"><strong>{item.title}</strong><p>{item.message}</p>
                <span>{timestamp.format(new Date(item.createdAt))}</span>
              </div>
              {!item.readAt && <button type="button" className="text-button" onClick={() => markRead(item.id)}>Mark read</button>}
            </article>) : <div className="table-state"><strong>You’re all caught up</strong><span>Important inventory alerts will appear here.</span></div>}
      </div>
    </div>
  </section>
}
