import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'
import Icon from './Icon'

const number = new Intl.NumberFormat()
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export default function MovementsPage({ onNotify }) {
  const [products, setProducts] = useState([])
  const [warehouses, setWarehouses] = useState([])
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [page, setPage] = useState(1)
  const [typeFilter, setTypeFilter] = useState('')
  const [workflow, setWorkflow] = useState('movement')
  const [values, setValues] = useState({
    productId: '',
    warehouseId: '',
    type: 'IN',
    quantity: '',
    reference: '',
    note: '',
    mode: 'DECREASE',
    adjustmentType: 'DAMAGED',
    reason: '',
  })
  const [confirmed, setConfirmed] = useState(false)
  const [loadedKey, setLoadedKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const requestKey = JSON.stringify([page, typeFilter, refresh])
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    Promise.all([
      api.get('/products', { params: { page: 1, limit: 100, sortBy: 'name', sortOrder: 'ASC' } }),
      api.get('/warehouses', { params: { page: 1, limit: 100, sortBy: 'name', sortOrder: 'ASC' } }),
    ]).then(([productResponse, warehouseResponse]) => {
      if (!active) return
      setProducts(productResponse.data.data.products || [])
      setWarehouses(warehouseResponse.data.data.items || [])
    })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    api.get('/inventory/movements', {
      params: { page, limit: 10, type: typeFilter || undefined },
    }).then(({ data }) => {
      if (!active) return
      setItems(data.data.items || [])
      setPagination(data.data.pagination || { page: 1, pages: 1, total: 0 })
      setError('')
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoadedKey(requestKey)
    })
    return () => { active = false }
  }, [page, typeFilter, refresh, requestKey])

  function change(name, value) {
    setValues((current) => ({ ...current, [name]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (workflow === 'adjustment') {
        if (!confirmed) {
          setError('Confirm the adjustment before applying it.')
          setSaving(false)
          return
        }
        await api.post('/inventory/adjustments', {
          productId: values.productId,
          warehouseId: values.warehouseId || null,
          mode: values.mode,
          quantity: Number(values.quantity),
          adjustmentType: values.adjustmentType,
          reason: values.reason,
          reference: values.reference || null,
        })
      } else {
        await api.post('/inventory/movements', {
          productId: values.productId,
          warehouseId: values.warehouseId || null,
          type: values.type,
          quantity: Number(values.quantity),
          reference: values.reference || null,
          note: values.note || null,
        })
      }
      setValues((current) => ({ ...current, quantity: '', reference: '', note: '', reason: '' }))
      setConfirmed(false)
      setRefresh((value) => value + 1)
      onNotify(workflow === 'adjustment' ? 'Stock adjustment recorded' : 'Stock movement recorded')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">INVENTORY HISTORY</p>
          <h1>Stock movements</h1>
          <p className="page-description">Every stock change is recorded with its before/after quantity and actor.</p>
        </div>
      </div>

      {error && <div className="alert alert-error" role="alert">{error}</div>}

      <section className="panel stock-entry-panel">
        <div className="panel-heading">
          <div><h2>Record a stock change</h2><p>Changes are applied atomically with a movement record.</p></div>
        </div>
        <form className="entity-form stock-entry-form" onSubmit={submit}>
          <label className="form-field">Action
            <select value={workflow} onChange={(event) => { setWorkflow(event.target.value); setConfirmed(false) }}>
              <option value="movement">Stock in / out / return</option>
              <option value="adjustment">Stock adjustment</option>
            </select>
          </label>
          <label className="form-field">Product
            <select required value={values.productId} onChange={(event) => change('productId', event.target.value)}>
              <option value="">Select product</option>
              {products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
            </select>
          </label>
          <label className="form-field">Warehouse (optional)
            <select value={values.warehouseId} onChange={(event) => change('warehouseId', event.target.value)}>
              <option value="">Unassigned / organization stock</option>
              {warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
            </select>
          </label>
          {workflow === 'movement' ? <>
            <label className="form-field">Movement type
              <select value={values.type} onChange={(event) => change('type', event.target.value)}>
                <option value="IN">Stock in</option><option value="OUT">Stock out</option><option value="RETURN">Return</option>
              </select>
            </label>
          </> : <>
            <label className="form-field">Adjustment type
              <select value={values.adjustmentType} onChange={(event) => change('adjustmentType', event.target.value)}>
                <option value="DAMAGED">Damaged</option><option value="LOST">Lost</option><option value="EXPIRED">Expired</option><option value="PHYSICAL_CORRECTION">Physical stock correction</option><option value="OTHER">Other</option>
              </select>
            </label>
            <label className="form-field">Adjustment mode
              <select value={values.mode} onChange={(event) => change('mode', event.target.value)}>
                <option value="DECREASE">Decrease by quantity</option><option value="INCREASE">Increase by quantity</option><option value="SET">Set counted quantity</option>
              </select>
            </label>
          </>}
          <label className="form-field">Quantity
            <input required type="number" min={workflow === 'adjustment' && values.mode === 'SET' ? '0' : '1'} step="1" value={values.quantity} onChange={(event) => change('quantity', event.target.value)} />
          </label>
          <label className="form-field">Reference (optional)
            <input maxLength="120" value={values.reference} onChange={(event) => change('reference', event.target.value)} />
          </label>
          {workflow === 'adjustment'
            ? <label className="form-field form-full">Reason
              <textarea required maxLength="500" rows="2" value={values.reason} onChange={(event) => change('reason', event.target.value)} />
            </label>
            : <label className="form-field form-full">Note (optional)
              <textarea maxLength="500" rows="2" value={values.note} onChange={(event) => change('note', event.target.value)} />
            </label>}
          {workflow === 'adjustment' && <label className="form-field form-full adjustment-confirm">
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            I confirm this adjustment reflects a verified stock count or loss.
          </label>}
          <div className="modal-actions form-full">
            <button type="submit" className="button button-primary" disabled={saving || !products.length}>
              <Icon name="plus" /> {saving ? 'Recording…' : workflow === 'adjustment' ? 'Apply adjustment' : 'Record movement'}
            </button>
          </div>
        </form>
      </section>

      <div className="panel data-panel">
        <div className="table-toolbar">
          <div className="table-title"><strong>Movement history</strong><span>{pagination.total} records</span></div>
          <label className="filter-field">Type
            <select value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1) }}>
              <option value="">All types</option><option value="IN">Stock in</option><option value="OUT">Stock out</option><option value="ADJUSTMENT">Adjustment</option><option value="RETURN">Return</option>
            </select>
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Date</th><th>Product</th><th>Warehouse</th><th>Type</th><th>Quantity</th><th>Previous</th><th>New stock</th><th>Reason / note</th><th>User</th></tr></thead>
            <tbody>
              {loading ? <tr><td className="table-state" colSpan="9">Loading movement history…</td></tr>
                : items.length ? items.map((item) => <tr key={item.id}>
                  <td>{item.createdAt ? dateTime.format(new Date(item.createdAt)) : '—'}</td>
                  <td><strong>{item.product?.name || 'Deleted product'}</strong><span className="table-secondary">{item.product?.sku || ''}</span></td>
                  <td>{item.warehouse?.name || 'Unassigned'}</td>
                  <td><span className={`status-pill ${item.type === 'OUT' ? 'status-low' : 'status-healthy'}`}>{item.type}</span></td>
                  <td>{number.format(item.quantity)}</td>
                  <td>{item.previousStock == null ? '—' : number.format(item.previousStock)}</td>
                  <td>{item.newStock == null ? '—' : number.format(item.newStock)}</td>
                  <td>{item.reason || item.note || '—'}</td>
                  <td>{item.createdByUser?.email || '—'}</td>
                </tr>) : <tr><td className="table-state" colSpan="9"><strong>No movements recorded</strong><span>Stock changes will appear here.</span></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Page {pagination.page || page} of {Math.max(pagination.pages || 1, 1)}</span>
          <div>
            <button type="button" className="button button-secondary button-small" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <button type="button" className="button button-secondary button-small" disabled={page >= (pagination.pages || 1) || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
          </div>
        </div>
      </div>
    </section>
  )
}
