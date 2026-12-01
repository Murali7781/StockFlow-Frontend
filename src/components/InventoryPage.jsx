import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'
import Icon from './Icon'

const number = new Intl.NumberFormat()
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

function stockState(product, defaultThreshold) {
  const quantity = Number(product.quantityOnHand)
  if (quantity === 0) return ['Out of stock', 'status-out']
  const threshold = product.lowStockThreshold ?? defaultThreshold
  if (threshold !== null && threshold !== undefined && quantity <= Number(threshold)) {
    return ['Low stock', 'status-low']
  }
  return ['In stock', 'status-healthy']
}

function Stat({ label, value, note, tone }) {
  return (
    <article className={`stat-card ${tone}`}>
      <div className="stat-top"><span className="stat-label">{label}</span></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-note">{note}</span>
    </article>
  )
}

export default function InventoryPage({ onNavigate }) {
  const [inventory, setInventory] = useState({
    products: [],
    warehouseStocks: [],
    summary: null,
    pagination: null,
    warehouseStockPagination: null,
  })
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [stockStatus, setStockStatus] = useState('')
  const [sortBy, setSortBy] = useState('name')
  const [sortOrder, setSortOrder] = useState('ASC')
  const [page, setPage] = useState(1)
  const [warehousePage, setWarehousePage] = useState(1)
  const [loadedKey, setLoadedKey] = useState('')
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const requestKey = JSON.stringify([
    page,
    warehousePage,
    search,
    categoryId,
    stockStatus,
    sortBy,
    sortOrder,
    refresh,
  ])
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    api.get('/categories', { params: { page: 1, limit: 100 } })
      .then(({ data }) => {
        if (active) setCategories(data.data.items || [])
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError))
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    api.get('/inventory', {
      params: {
        page,
        limit: 10,
        warehousePage,
        warehouseLimit: 10,
        search,
        categoryId: categoryId || undefined,
        stockStatus: stockStatus || undefined,
        sortBy,
        sortOrder,
      },
    }).then(({ data }) => {
      if (!active) return
      setInventory(data.data)
      setError('')
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoadedKey(requestKey)
    })
    return () => { active = false }
  }, [page, warehousePage, search, categoryId, stockStatus, sortBy, sortOrder, refresh, requestKey])

  const summary = inventory.summary
  const pagination = inventory.pagination || { page: 1, pages: 1, total: 0 }
  const warehousePagination = inventory.warehouseStockPagination || {
    page: 1,
    pages: 1,
    total: 0,
  }

  function changeFilter(setter, value) {
    setter(value)
    setPage(1)
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div>
          <p className="eyebrow">STOCK CONTROL</p>
          <h1>Inventory</h1>
          <p className="page-description">Current stock, valuation, and replenishment status from your product records.</p>
        </div>
        <button type="button" className="button button-primary" onClick={() => onNavigate('Movements')}>
          <Icon name="plus" /> Record stock change
        </button>
      </div>

      {error && <div className="alert alert-error" role="alert">
        <span>{error}</span>
        <button type="button" className="text-button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}>Retry</button>
      </div>}

      <div className="stats-grid dashboard-stats-grid">
        <Stat label="Products" value={summary ? number.format(summary.totalProducts) : '—'} note="Catalog items" tone="stat-blue" />
        <Stat label="Units on hand" value={summary ? number.format(summary.totalStockQuantity) : '—'} note="Across all products" tone="stat-purple" />
        <Stat label="Low stock" value={summary ? number.format(summary.lowStockCount) : '—'} note="Above zero and at/below minimum" tone="stat-orange" />
        <Stat label="Out of stock" value={summary ? number.format(summary.outOfStockCount) : '—'} note="Zero units on hand" tone="stat-orange" />
        <Stat label="Inventory value" value={summary ? currency.format(summary.inventoryValue) : '—'} note="Quantity × recorded cost price" tone="stat-blue" />
      </div>

      <div className="panel data-panel">
        <div className="table-toolbar inventory-toolbar">
          <div className="table-title"><strong>Stock items</strong><span>{pagination.total} records</span></div>
          <div className="inventory-filters">
            <label className="search-field">
              <Icon name="search" />
              <input value={search} onChange={(event) => changeFilter(setSearch, event.target.value)} placeholder="Search name or SKU" aria-label="Search inventory" />
            </label>
            <select aria-label="Filter by category" value={categoryId} onChange={(event) => changeFilter(setCategoryId, event.target.value)}>
              <option value="">All categories</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            <select aria-label="Filter by stock status" value={stockStatus} onChange={(event) => changeFilter(setStockStatus, event.target.value)}>
              <option value="">All stock</option>
              <option value="LOW_STOCK">Low stock</option>
              <option value="OUT_OF_STOCK">Out of stock</option>
              <option value="IN_STOCK">In stock</option>
            </select>
            <select aria-label="Sort inventory" value={`${sortBy}:${sortOrder}`} onChange={(event) => {
              const [field, order] = event.target.value.split(':')
              setSortBy(field)
              setSortOrder(order)
              setPage(1)
            }}>
              <option value="name:ASC">Name A–Z</option>
              <option value="quantityOnHand:ASC">Quantity low–high</option>
              <option value="quantityOnHand:DESC">Quantity high–low</option>
              <option value="costPrice:DESC">Cost high–low</option>
            </select>
          </div>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr>
              <th>Product</th><th>SKU</th><th>Category</th><th>Quantity</th><th>Minimum</th><th>Cost</th><th>Inventory value</th><th>Status</th>
            </tr></thead>
            <tbody>
              {loading ? <tr><td className="table-state" colSpan="8">Loading inventory…</td></tr>
                : inventory.products.length ? inventory.products.map((product) => {
                  const [label, tone] = stockState(product, summary?.defaultLowStockThreshold)
                  const cost = product.costPrice == null ? null : Number(product.costPrice)
                  return <tr key={product.id}>
                    <td><strong>{product.name}</strong></td>
                    <td>{product.sku}</td>
                    <td>{product.category?.name || 'Uncategorized'}</td>
                    <td>{number.format(product.quantityOnHand)} {product.unit || 'unit'}</td>
                    <td>{number.format(product.lowStockThreshold ?? summary?.defaultLowStockThreshold ?? 0)}</td>
                    <td>{cost == null ? '—' : currency.format(cost)}</td>
                    <td>{cost == null ? '—' : currency.format(cost * Number(product.quantityOnHand))}</td>
                    <td><span className={`status-pill ${tone}`}>{label}</span></td>
                  </tr>
                }) : <tr><td className="table-state" colSpan="8">
                  <strong>No matching stock items</strong><span>Adjust your filters or add a product.</span>
                </td></tr>}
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

      <div className="panel data-panel">
        <div className="panel-heading">
          <div>
            <h2>Stock by warehouse</h2>
            <p>Location-level quantities recorded by warehouse movements and orders.</p>
          </div>
          <span className="table-title">{number.format(warehousePagination.total)} records</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Warehouse</th><th>Product</th><th>SKU</th><th>Quantity on hand</th></tr></thead>
            <tbody>
              {loading ? <tr><td className="table-state" colSpan="4">Loading warehouse stock…</td></tr>
                : inventory.warehouseStocks.length ? inventory.warehouseStocks.map((stock) => (
                  <tr key={stock.id}>
                    <td>{stock.warehouse?.name || 'Warehouse unavailable'}</td>
                    <td><strong>{stock.product?.name || 'Product unavailable'}</strong></td>
                    <td>{stock.product?.sku || '—'}</td>
                    <td>{number.format(stock.quantityOnHand)}</td>
                  </tr>
                )) : <tr><td className="table-state" colSpan="4">
                  <strong>No warehouse stock recorded</strong>
                  <span>Select a warehouse when recording stock or processing an order.</span>
                </td></tr>}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Page {warehousePagination.page || warehousePage} of {Math.max(warehousePagination.pages || 1, 1)}</span>
          <div>
            <button type="button" className="button button-secondary button-small" disabled={warehousePage <= 1 || loading} onClick={() => setWarehousePage((value) => value - 1)}>Previous</button>
            <button type="button" className="button button-secondary button-small" disabled={warehousePage >= (warehousePagination.pages || 1) || loading} onClick={() => setWarehousePage((value) => value + 1)}>Next</button>
          </div>
        </div>
      </div>
    </section>
  )
}
