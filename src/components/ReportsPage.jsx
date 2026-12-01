import { useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'

const number = new Intl.NumberFormat('en-US')
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
function Metric({ label, value, note }) {
  return <article className="stat-card stat-blue">
    <span className="stat-label">{label}</span>
    <strong className="stat-value">{value}</strong>
    <span className="stat-note">{note}</span>
  </article>
}

function OrderStatusReport({ title, rows }) {
  const maximum = Math.max(...rows.map((row) => row.count), 1)
  return <section className="panel report-panel">
    <div className="panel-heading"><div><h2>{title}</h2><p>Order count and value by current status in the selected date range.</p></div></div>
    <div className="report-bars">
      {rows.length ? rows.map((row) => <div className="report-bar-row" key={row.status}>
        <div className="report-bar-label"><span>{row.status.replaceAll('_', ' ')}</span><strong>{number.format(row.count)}</strong></div>
        <div className="report-bar-track"><span style={{ width: `${(row.count / maximum) * 100}%` }} /></div>
        <small>{currency.format(row.totalAmount)}</small>
      </div>) : <p className="report-empty">No orders in this range.</p>}
    </div>
  </section>
}

export default function ReportsPage() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    const params = {}
    if (from) params.from = from
    if (to) params.to = to
    api.get('/reports/overview', { params }).then(({ data }) => {
      if (active) {
        setReport(data.data)
        setError('')
      }
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [from, to, refresh])

  return <section className="page-section">
    <div className="page-heading"><div>
      <p className="eyebrow">ANALYTICS</p><h1>Reports</h1>
      <p className="page-description">Organization-scoped inventory and order summaries from your database.</p>
    </div></div>
    <div className="report-controls">
      <label className="form-field">Order date from<input type="date" value={from} onChange={(event) => {
        setLoading(true)
        setFrom(event.target.value)
      }} /></label>
      <label className="form-field">Order date to<input type="date" value={to} onChange={(event) => {
        setLoading(true)
        setTo(event.target.value)
      }} /></label>
      <button type="button" className="button button-secondary" onClick={() => {
        setLoading(true)
        setRefresh((value) => value + 1)
      }}>Refresh report</button>
    </div>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {report && <>
      <div className="stats-grid report-metrics">
        <Metric label="Products" value={number.format(report.summary.productCount)} note="Catalog items" />
        <Metric label="Units on hand" value={number.format(report.summary.totalStockQuantity)} note="Current inventory" />
        <Metric label="Inventory value" value={currency.format(report.summary.inventoryValue)} note="Cost-price valuation" />
        <Metric label="Low stock" value={number.format(report.summary.lowStockCount)} note="At or below reorder threshold" />
      </div>
      <div className="report-master-counts">
        {[
          ['Categories', report.summary.categoryCount],
          ['Suppliers', report.summary.supplierCount],
          ['Customers', report.summary.customerCount],
          ['Warehouses', report.summary.warehouseCount],
        ].map(([label, count]) => <div key={label}><span>{label}</span><strong>{number.format(count)}</strong></div>)}
      </div>
      <div className="report-grid">
        <OrderStatusReport title="Purchase orders" rows={report.purchaseOrders} />
        <OrderStatusReport title="Sales orders" rows={report.salesOrders} />
      </div>
      <section className="panel report-panel">
        <div className="panel-heading"><div><h2>Highest stock quantity</h2><p>Top 10 products by current units on hand.</p></div></div>
        <div className="table-scroll"><table><thead><tr><th>Product</th><th>SKU</th><th>Quantity</th><th>Cost value</th></tr></thead>
          <tbody>{report.topProducts.length ? report.topProducts.map((product) => <tr key={product.id}>
            <td><strong>{product.name}</strong></td><td>{product.sku}</td>
            <td>{number.format(product.quantityOnHand)}</td>
            <td>{currency.format(Number(product.costPrice || 0) * Number(product.quantityOnHand))}</td>
          </tr>) : <tr><td className="table-state" colSpan="4">No products available.</td></tr>}</tbody>
        </table></div>
      </section>
      <p className="report-source">Source: StockFlow database · order date range: {report.range.from || 'all'} to {report.range.to || 'all'}</p>
    </>}
    {loading && !report && <div className="table-state">Loading reports…</div>}
    {!loading && !report && !error && <div className="alert alert-error" role="alert">Report data is unavailable.</div>}
  </section>
}
