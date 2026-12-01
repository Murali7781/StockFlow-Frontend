import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'

const timestamp = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' })

export default function ActivityPage() {
  const [items, setItems] = useState([])
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    api.get('/activity', { params: { page, limit: 20 } }).then(({ data }) => {
      if (!active) return
      setItems(data.data.items || [])
      setPagination(data.data.pagination || { pages: 1, total: 0 })
      setError('')
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [page])

  return <section className="page-section">
    <div className="page-heading"><div>
      <p className="eyebrow">AUDIT HISTORY</p><h1>Activity</h1>
      <p className="page-description">A read-only record of changes and inventory actions in this workspace.</p>
    </div></div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <div className="panel data-panel">
      <div className="table-toolbar"><div className="table-title"><strong>Recent activity</strong><span>{pagination.total} events</span></div></div>
      <div className="activity-list">
        {loading ? <div className="table-state">Loading activity…</div>
          : error ? <div className="table-state">Could not load activity.</div>
            : items.length ? items.map((item) => <article className="activity-row" key={item.id}>
              <span className="activity-dot" aria-hidden="true" />
              <div className="activity-copy"><strong>{item.summary}</strong>
                <span>{item.actor?.email || 'System'} · {item.entityType} · {timestamp.format(new Date(item.createdAt))}</span>
              </div>
            </article>) : <div className="table-state"><strong>No activity recorded yet</strong><span>Changes and inventory operations will appear here.</span></div>}
      </div>
      <div className="pagination"><span>Page {page} of {Math.max(pagination.pages || 1, 1)}</span><div>
        <button type="button" className="button button-secondary button-small" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
        <button type="button" className="button button-secondary button-small" disabled={page >= (pagination.pages || 1) || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
      </div></div>
    </div>
  </section>
}
