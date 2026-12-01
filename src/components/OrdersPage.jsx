import { useCallback, useEffect, useMemo, useState } from 'react'
import api, { getErrorMessage } from '../api'
import Icon from './Icon'
import Modal from './Modal'

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' })

function freshLine() {
  return { productId: '', quantity: '1', unitPrice: '0.00' }
}

function orderLines(order) {
  return (order?.lines || []).map((line) => ({
    ...line,
    quantity: String(line.quantity),
    unitPrice: String(line.unitPrice),
  }))
}

export default function OrdersPage({ kind, onNotify }) {
  const purchase = kind === 'purchase'
  const path = purchase ? '/purchase-orders' : '/sales-orders'
  const partyPath = purchase ? '/suppliers' : '/customers'
  const partyField = purchase ? 'supplierId' : 'customerId'
  const partyTitle = purchase ? 'Supplier' : 'Customer'
  const actionPath = purchase ? 'receive' : 'fulfill'
  const processedField = purchase ? 'receivedQuantity' : 'fulfilledQuantity'
  const [items, setItems] = useState([])
  const [parties, setParties] = useState([])
  const [products, setProducts] = useState([])
  const [warehouses, setWarehouses] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ pages: 1, total: 0 })
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [formOrder, setFormOrder] = useState(undefined)
  const [detailOrder, setDetailOrder] = useState(null)
  const [actionOrder, setActionOrder] = useState(null)
  const [form, setForm] = useState({})
  const [formError, setFormError] = useState('')
  const [actionQuantities, setActionQuantities] = useState([])
  const [actionKey, setActionKey] = useState('')
  const [busy, setBusy] = useState(false)

  const statuses = useMemo(
    () => purchase
      ? ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'COMPLETED', 'CANCELLED']
      : ['DRAFT', 'CONFIRMED', 'PARTIALLY_FULFILLED', 'COMPLETED', 'CANCELLED'],
    [purchase],
  )

  useEffect(() => {
    let active = true
    api.get(path, {
      params: { page, limit: 10, ...(statusFilter ? { status: statusFilter } : {}), search },
    }).then(({ data }) => {
      if (!active) return
      setItems(data.data.items || [])
      setPagination(data.data.pagination || { pages: 1, total: 0 })
      setLoadError('')
    }).catch((error) => {
      if (active) setLoadError(getErrorMessage(error))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [path, page, statusFilter, search, refresh])

  useEffect(() => {
    let active = true
    Promise.all([
      api.get(partyPath, { params: { page: 1, limit: 100, sortBy: 'name', sortOrder: 'ASC' } }),
      api.get('/products', { params: { page: 1, limit: 100, sortBy: 'name', sortOrder: 'ASC', status: 'ACTIVE' } }),
      api.get('/warehouses', { params: { page: 1, limit: 100, sortBy: 'name', sortOrder: 'ASC' } }),
    ]).then(([partyResponse, productResponse, warehouseResponse]) => {
      if (!active) return
      setParties(partyResponse.data.data.items || [])
      setProducts(productResponse.data.data.products || productResponse.data.data.items || [])
      setWarehouses(warehouseResponse.data.data.items || [])
    }).catch((error) => {
      if (active) onNotify(getErrorMessage(error), 'error')
    })
    return () => { active = false }
  }, [partyPath, onNotify])

  const notifyChange = useCallback(() => setRefresh((value) => value + 1), [])

  function startCreate() {
    setFormOrder(null)
    setForm({
      orderNumber: '',
      [partyField]: '',
      warehouseId: '',
      orderDate: new Date().toISOString().slice(0, 10),
      dueDate: '',
      notes: '',
      lines: [freshLine()],
    })
    setFormError('')
  }

  function startEdit(order) {
    setFormOrder(order)
    setForm({
      orderNumber: order.orderNumber,
      [partyField]: order[partyField],
      warehouseId: order.warehouseId || '',
      orderDate: order.orderDate,
      dueDate: order.dueDate || '',
      notes: order.notes || '',
      lines: orderLines(order),
    })
    setFormError('')
  }

  function setLine(index, field, value) {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, lineIndex) => (
        lineIndex === index ? { ...line, [field]: value } : line
      )),
    }))
  }

  function productFor(id) {
    return products.find((product) => product.id === id)
  }

  async function saveOrder(event) {
    event.preventDefault()
    setBusy(true)
    setFormError('')
    const payload = {
      orderNumber: form.orderNumber.trim(),
      [partyField]: form[partyField],
      warehouseId: form.warehouseId || null,
      orderDate: form.orderDate,
      dueDate: form.dueDate || null,
      notes: form.notes || null,
      lines: form.lines.map((line) => ({
        productId: line.productId,
        quantity: Number(line.quantity),
        unitPrice: Number(line.unitPrice),
      })),
    }
    try {
      if (formOrder) await api.put(`${path}/${formOrder.id}`, payload)
      else await api.post(path, payload)
      setFormOrder(undefined)
      notifyChange()
      onNotify(`${purchase ? 'Purchase' : 'Sales'} order ${formOrder ? 'updated' : 'created'}`)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function transition(order, action) {
    setBusy(true)
    try {
      await api.post(`${path}/${order.id}/${action}`)
      notifyChange()
      onNotify(action === 'confirm' ? 'Order confirmed' : 'Order cancelled')
    } catch (error) {
      onNotify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  function startQuantityAction(order) {
    setActionOrder(order)
    setActionQuantities(order.lines.map((line) => String(
      Number(line.quantity) - Number(line[processedField] || 0),
    )))
    setActionKey(crypto.randomUUID())
    setFormError('')
  }

  async function submitQuantityAction(event) {
    event.preventDefault()
    setBusy(true)
    setFormError('')
    const lines = actionOrder.lines.map((line, lineIndex) => ({
      lineIndex,
      quantity: Number(actionQuantities[lineIndex]),
    })).filter((line) => line.quantity > 0)
    if (!lines.length) {
      setFormError('Enter a quantity to process.')
      setBusy(false)
      return
    }
    try {
      await api.post(`${path}/${actionOrder.id}/${actionPath}`, {
        idempotencyKey: actionKey,
        lines,
      })
      setActionOrder(null)
      notifyChange()
      onNotify(purchase ? 'Items received into inventory' : 'Items fulfilled from inventory')
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function deleteDraft(order) {
    if (!window.confirm(`Delete draft ${order.orderNumber}?`)) return
    setBusy(true)
    try {
      await api.delete(`${path}/${order.id}`)
      notifyChange()
      onNotify('Draft order deleted')
    } catch (error) {
      onNotify(getErrorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const total = form.lines?.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0,
  ) || 0

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{purchase ? 'PROCUREMENT' : 'SALES'}</p>
          <h1>{purchase ? 'Purchase orders' : 'Sales orders'}</h1>
          <p className="page-description">
            {purchase
              ? 'Track purchasing, receive stock in partial deliveries, and keep inventory synchronized.'
              : 'Track customer orders and fulfill stock in one or more shipments.'}
          </p>
        </div>
        <button className="button button-primary" type="button" onClick={startCreate}>
          <Icon name="plus" /> New order
        </button>
      </div>

      {loadError && <div className="alert alert-error" role="alert">
        <span>{loadError}</span>
        <button type="button" className="text-button" onClick={() => {
          setLoading(true)
          notifyChange()
        }}>Retry</button>
      </div>}

      <div className="panel data-panel">
        <div className="table-toolbar">
          <div className="table-title"><strong>{purchase ? 'Purchase orders' : 'Sales orders'}</strong><span>{pagination.total} orders</span></div>
          <label className="resource-filter"><span>Status</span>
            <select value={statusFilter} onChange={(event) => {
              setPage(1)
              setStatusFilter(event.target.value)
            }}>
              <option value="">All statuses</option>
              {statuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
          <label className="search-field"><Icon name="search" />
            <input value={search} onChange={(event) => {
              setPage(1)
              setSearch(event.target.value)
            }} placeholder="Search order number" aria-label="Search order number" />
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Order</th><th>{partyTitle}</th><th>Date</th><th>Lines</th><th>Total</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {loading ? <tr><td className="table-state" colSpan="7">Loading orders…</td></tr>
                : loadError ? <tr><td className="table-state" colSpan="7">Could not load orders.</td></tr>
                  : items.length ? items.map((order) => {
                    const canProcess = order.status === (purchase ? 'ORDERED' : 'CONFIRMED')
                      || order.status === (purchase ? 'PARTIALLY_RECEIVED' : 'PARTIALLY_FULFILLED')
                    return <tr key={order.id}>
                      <td><button className="text-button" type="button" onClick={() => setDetailOrder(order)}>{order.orderNumber}</button></td>
                      <td>{(purchase ? order.Supplier : order.Customer)?.name || '—'}</td>
                      <td>{order.orderDate ? dateFormat.format(new Date(`${order.orderDate}T00:00:00`)) : '—'}</td>
                      <td>{order.lines.length}</td>
                      <td>{currency.format(Number(order.totalAmount))}</td>
                      <td><span className={`status-pill ${order.status === 'COMPLETED' ? 'status-healthy' : order.status === 'CANCELLED' ? 'status-out' : order.status.startsWith('PARTIALLY') ? 'status-low' : 'status-neutral'}`}>{order.status.replaceAll('_', ' ')}</span></td>
                      <td className="row-actions">
                        {order.status === 'DRAFT' && <>
                          <button className="text-button" type="button" onClick={() => startEdit(order)}>Edit</button>
                          <button className="text-button" type="button" disabled={busy} onClick={() => transition(order, 'confirm')}>Confirm</button>
                          <button className="text-button danger-text" type="button" disabled={busy} onClick={() => deleteDraft(order)}>Delete</button>
                        </>}
                        {canProcess && <>
                          <button className="text-button" type="button" onClick={() => startQuantityAction(order)}>{purchase ? 'Receive' : 'Fulfill'}</button>
                          <button className="text-button danger-text" type="button" disabled={busy} onClick={() => transition(order, 'cancel')}>Cancel</button>
                        </>}
                      </td>
                    </tr>
                  }) : <tr><td className="table-state" colSpan="7">
                    <strong>No orders yet</strong><span>Create an order to begin tracking purchasing and inventory.</span>
                  </td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Page {page} of {Math.max(pagination.pages || 1, 1)}</span>
          <div>
            <button type="button" className="button button-secondary button-small" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <button type="button" className="button button-secondary button-small" disabled={page >= (pagination.pages || 1) || loading} onClick={() => setPage((value) => value + 1)}>Next</button>
          </div>
        </div>
      </div>

      {formOrder !== undefined && <Modal title={`${formOrder ? 'Edit' : 'New'} ${purchase ? 'purchase' : 'sales'} order`} onClose={() => setFormOrder(undefined)} wide>
        {formError && <div className="alert alert-error" role="alert">{formError}</div>}
        <form className="entity-form order-form" onSubmit={saveOrder}>
          <label className="form-field">Order number<input required maxLength="40" value={form.orderNumber} onChange={(event) => setForm({ ...form, orderNumber: event.target.value })} /></label>
          <label className="form-field">{partyTitle}<select required value={form[partyField]} onChange={(event) => setForm({ ...form, [partyField]: event.target.value })}>
            <option value="">Select {partyTitle.toLowerCase()}</option>{parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
          </select></label>
          <label className="form-field">Warehouse<select value={form.warehouseId} onChange={(event) => setForm({ ...form, warehouseId: event.target.value })}>
            <option value="">No specific warehouse</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
          </select></label>
          <label className="form-field">Order date<input required type="date" value={form.orderDate} onChange={(event) => setForm({ ...form, orderDate: event.target.value })} /></label>
          <label className="form-field">Due date<input type="date" value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} /></label>
          <label className="form-field form-full">Notes<textarea rows="2" maxLength="1000" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>
          <div className="order-lines form-full">
            <div className="order-lines-heading"><strong>Order lines</strong><button className="text-button" type="button" onClick={() => setForm({ ...form, lines: [...form.lines, freshLine()] })}>Add line</button></div>
            {form.lines.map((line, index) => <div className="order-line" key={index}>
              <label className="form-field">Product<select required value={line.productId} onChange={(event) => {
                const product = productFor(event.target.value)
                setLine(index, 'productId', event.target.value)
                if (product) setLine(index, 'unitPrice', String(purchase ? product.costPrice || 0 : product.sellingPrice || 0))
              }}>
                <option value="">Select product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.sku}</option>)}
              </select></label>
              <label className="form-field">Quantity<input required type="number" min="1" step="1" value={line.quantity} onChange={(event) => setLine(index, 'quantity', event.target.value)} /></label>
              <label className="form-field">Unit price<input required type="number" min="0" step="0.01" value={line.unitPrice} onChange={(event) => setLine(index, 'unitPrice', event.target.value)} /></label>
              <button type="button" className="text-button danger-text" disabled={form.lines.length <= 1} onClick={() => setForm({ ...form, lines: form.lines.filter((_, lineIndex) => lineIndex !== index) })}>Remove</button>
            </div>)}
            <div className="order-total"><span>Total</span><strong>{currency.format(total)}</strong></div>
          </div>
          <div className="modal-actions form-full">
            <button type="button" className="button button-secondary" onClick={() => setFormOrder(undefined)}>Close</button>
            <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</button>
          </div>
        </form>
      </Modal>}

      {actionOrder && <Modal title={`${purchase ? 'Receive' : 'Fulfill'} ${actionOrder.orderNumber}`} onClose={() => setActionOrder(null)} wide>
        <p className="page-description order-action-description">
          {purchase ? 'Enter the quantity arriving in this delivery.' : 'Enter the quantity shipped in this fulfillment.'}
          {' '}Repeated requests with the same idempotency key will not post stock twice.
        </p>
        {formError && <div className="alert alert-error" role="alert">{formError}</div>}
        <form className="entity-form" onSubmit={submitQuantityAction}>
          {actionOrder.lines.map((line, index) => {
            const processed = Number(line[processedField] || 0)
            const remaining = Number(line.quantity) - processed
            return <label className="form-field" key={`${line.productId}-${index}`}>
              {productFor(line.productId)?.name || `Order line ${index + 1}`}
              <span className="table-secondary">Remaining {remaining} of {line.quantity}</span>
              <input type="number" min="0" max={remaining} step="1" value={actionQuantities[index]} onChange={(event) => {
                setActionQuantities((current) => current.map((value, lineIndex) => lineIndex === index ? event.target.value : value))
                setActionKey(crypto.randomUUID())
              }} />
            </label>
          })}
          <div className="modal-actions form-full">
            <button type="button" className="button button-secondary" onClick={() => setActionOrder(null)}>Close</button>
            <button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Processing…' : purchase ? 'Receive stock' : 'Fulfill order'}</button>
          </div>
        </form>
      </Modal>}

      {detailOrder && <Modal title={detailOrder.orderNumber} onClose={() => setDetailOrder(null)} wide>
        <div className="order-detail">
          <p><strong>Status:</strong> {detailOrder.status.replaceAll('_', ' ')}</p>
          <p><strong>{partyTitle}:</strong> {(purchase ? detailOrder.Supplier : detailOrder.Customer)?.name || '—'}</p>
          <p><strong>Order date:</strong> {detailOrder.orderDate}</p>
          {detailOrder.dueDate && <p><strong>Due date:</strong> {detailOrder.dueDate}</p>}
          <div className="table-scroll"><table><thead><tr><th>Product</th><th>Ordered</th><th>{purchase ? 'Received' : 'Fulfilled'}</th><th>Unit price</th><th>Line total</th></tr></thead>
            <tbody>{detailOrder.lines.map((line, index) => <tr key={`${line.productId}-${index}`}>
              <td>{productFor(line.productId)?.name || line.productId}</td><td>{line.quantity}</td>
              <td>{line[processedField] || 0}</td><td>{currency.format(Number(line.unitPrice))}</td>
              <td>{currency.format(Number(line.unitPrice) * Number(line.quantity))}</td>
            </tr>)}</tbody></table></div>
          <p className="order-detail-total"><strong>Total: {currency.format(Number(detailOrder.totalAmount))}</strong></p>
          {detailOrder.notes && <p><strong>Notes:</strong> {detailOrder.notes}</p>}
        </div>
      </Modal>}
    </section>
  )
}
