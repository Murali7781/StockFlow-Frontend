import { useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import api, { getErrorMessage } from './api'
import AuthScreen from './components/AuthScreen'
import DashboardPage from './components/DashboardPage'
import Icon from './components/Icon'
import ResourcePage from './components/ResourcePage'
import InventoryPage from './components/InventoryPage'
import MovementsPage from './components/MovementsPage'
import OrdersPage from './components/OrdersPage'
import ReportsPage from './components/ReportsPage'
import ActivityPage from './components/ActivityPage'
import NotificationsPage from './components/NotificationsPage'
import StockFlowChat from './components/StockFlowChat'
import './App.css'

const navigation = [
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Products', icon: 'products' },
  { label: 'Categories', icon: 'products' },
  { label: 'Suppliers', icon: 'products' },
  { label: 'Customers', icon: 'products' },
  { label: 'Warehouses', icon: 'inventory' },
  { label: 'Inventory', icon: 'inventory' },
  { label: 'Movements', icon: 'inventory' },
  { label: 'Purchase Orders', icon: 'orders' },
  { label: 'Sales Orders', icon: 'orders' },
  { label: 'Reports', icon: 'reports' },
  { label: 'Notifications', icon: 'notifications' },
  { label: 'Activity', icon: 'activity' },
  { label: 'Settings', icon: 'settings' },
]

const pageRoutes = {
  Dashboard: '/dashboard',
  Products: '/products',
  Categories: '/categories',
  Suppliers: '/suppliers',
  Customers: '/customers',
  Warehouses: '/warehouses',
  Inventory: '/inventory',
  Movements: '/movements',
  'Purchase Orders': '/purchase-orders',
  'Sales Orders': '/sales-orders',
  Reports: '/reports',
  Notifications: '/notifications',
  Activity: '/activity',
  Settings: '/settings',
}
const pagesByRoute = Object.fromEntries(
  Object.entries(pageRoutes).map(([page, route]) => [route, page]),
)

const productConfig = {
  path: '/products',
  title: 'Products',
  singular: 'Product',
  eyebrow: 'PRODUCT CATALOG',
  description: 'Manage and monitor your inventory in one place.',
  defaultSort: 'name',
  sortable: ['name', 'sku', 'quantityOnHand', 'sellingPrice', 'createdAt'],
  columns: [
    {
      key: 'name',
      label: 'Product',
      render: (item) => <span className="product-name-cell">
        {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" />}
        <strong>{item.name}</strong>
      </span>,
    },
    { key: 'sku', label: 'SKU' },
    { key: 'category', label: 'Category', render: (item) => item.category?.name || 'Uncategorized' },
    {
      key: 'quantityOnHand',
      label: 'Quantity',
      render: (item) => Number(item.quantityOnHand).toLocaleString(),
    },
    {
      key: 'status',
      label: 'Stock status',
      render: (item, _unused, defaultThreshold) => {
        const quantity = Number(item.quantityOnHand)
        if (quantity === 0) {
          return <span className="status-pill status-out">Out of stock</span>
        }
        const threshold = item.lowStockThreshold ?? defaultThreshold
        if (threshold === null || threshold === undefined) return '—'
        return quantity <= Number(threshold)
          ? <span className="status-pill status-low">Low stock</span>
          : <span className="status-pill status-healthy">In stock</span>
      },
    },
    {
      key: 'sellingPrice',
      label: 'Selling price',
      render: (item) => item.sellingPrice === null || item.sellingPrice === undefined
        ? '—'
        : new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: 'USD',
        }).format(Number(item.sellingPrice)),
    },
  ],
  fields: [
    { name: 'name', label: 'Product name', required: true, maxLength: 160 },
    { name: 'sku', label: 'SKU', required: true, maxLength: 80 },
    { name: 'categoryId', label: 'Category', type: 'select', optionsEndpoint: '/categories', optionsParams: { status: 'ACTIVE' } },
    { name: 'quantityOnHand', label: 'Opening quantity', type: 'number', min: 0, defaultValue: 0, createOnly: true },
    { name: 'lowStockThreshold', label: 'Low stock threshold', type: 'number', min: 0 },
    { name: 'maximumStock', label: 'Maximum stock', type: 'number', min: 0 },
    { name: 'unit', label: 'Unit of measurement', maxLength: 32, defaultValue: 'unit' },
    { name: 'costPrice', label: 'Cost price', type: 'number', step: '0.01', min: 0 },
    { name: 'sellingPrice', label: 'Selling price', type: 'number', step: '0.01', min: 0 },
    { name: 'imageUrl', label: 'Image URL', maxLength: 2048 },
    { name: 'status', label: 'Status', type: 'select', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }], defaultValue: 'ACTIVE' },
    { name: 'description', label: 'Description', multiline: true, full: true, maxLength: 10000 },
  ],
  filters: [
    { name: 'categoryId', label: 'Category', optionsEndpoint: '/categories', optionsParams: { status: 'ACTIVE' } },
    { name: 'status', label: 'Status', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }] },
  ],
}

const categoryConfig = {
  path: '/categories',
  title: 'Categories',
  singular: 'Category',
  eyebrow: 'PRODUCT ORGANIZATION',
  description: 'Organize products into categories and manage their availability.',
  defaultSort: 'name',
  sortable: ['name', 'status', 'createdAt'],
  columns: [
    { key: 'name', label: 'Category' },
    { key: 'description', label: 'Description' },
    { key: 'productCount', label: 'Products', render: (item) => Number(item.productCount || 0).toLocaleString() },
    { key: 'status', label: 'Status', render: (item) => <span className={`status-pill ${item.status === 'ACTIVE' ? 'status-healthy' : 'status-low'}`}>{item.status}</span> },
  ],
  fields: [
    { name: 'name', label: 'Category name', required: true, maxLength: 120 },
    { name: 'status', label: 'Status', type: 'select', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }], defaultValue: 'ACTIVE' },
    { name: 'description', label: 'Description', multiline: true, full: true, maxLength: 10000 },
  ],
  filters: [
    { name: 'status', label: 'Status', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Inactive' }] },
  ],
}

const supplierConfig = {
  path: '/suppliers',
  title: 'Suppliers',
  singular: 'Supplier',
  eyebrow: 'PROCUREMENT',
  description: 'Manage supplier contacts used by your purchasing workflow.',
  defaultSort: 'name',
  columns: [
    { key: 'name', label: 'Contact' },
    { key: 'companyName', label: 'Company' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
  ],
  fields: [
    { name: 'name', label: 'Contact name', required: true, maxLength: 160 },
    { name: 'companyName', label: 'Company', maxLength: 160 },
    { name: 'email', label: 'Email', type: 'email', maxLength: 254 },
    { name: 'phone', label: 'Phone', maxLength: 40 },
    { name: 'address', label: 'Address', multiline: true, full: true, maxLength: 10000 },
  ],
}

const customerConfig = {
  path: '/customers',
  title: 'Customers',
  singular: 'Customer',
  eyebrow: 'SALES',
  description: 'Manage customer contacts used by your sales workflow.',
  defaultSort: 'name',
  columns: [
    { key: 'name', label: 'Contact' },
    { key: 'companyName', label: 'Company' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
  ],
  fields: [
    { name: 'name', label: 'Contact name', required: true, maxLength: 160 },
    { name: 'companyName', label: 'Company', maxLength: 160 },
    { name: 'email', label: 'Email', type: 'email', maxLength: 254 },
    { name: 'phone', label: 'Phone', maxLength: 40 },
    { name: 'address', label: 'Address', multiline: true, full: true, maxLength: 10000 },
  ],
}

const warehouseConfig = {
  path: '/warehouses',
  title: 'Warehouses',
  singular: 'Warehouse',
  eyebrow: 'OPERATIONS',
  description: 'Manage storage locations used for inventory movements and orders.',
  defaultSort: 'name',
  columns: [
    { key: 'name', label: 'Warehouse' },
    { key: 'address', label: 'Address' },
    { key: 'isDefault', label: 'Default', render: (item) => item.isDefault ? 'Yes' : 'No' },
  ],
  fields: [
    { name: 'name', label: 'Warehouse name', required: true, maxLength: 120 },
    { name: 'isDefault', label: 'Default warehouse', type: 'checkbox', defaultValue: false },
    { name: 'address', label: 'Address', multiline: true, full: true, maxLength: 500 },
  ],
}

function clearStoredSession() {
  localStorage.removeItem('stockflow.token')
  localStorage.removeItem('stockflow.user')
}

function readSession() {
  const token = localStorage.getItem('stockflow.token')
  const storedUser = localStorage.getItem('stockflow.user')
  if (!token || !storedUser) return null

  try {
    const tokenPayload = token.split('.')[1]
      ?.replace(/-/g, '+')
      .replace(/_/g, '/')
    if (!tokenPayload) throw new Error('Invalid access token')
    const claims = JSON.parse(atob(tokenPayload.padEnd(Math.ceil(tokenPayload.length / 4) * 4, '=')))
    if (!Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) {
      clearStoredSession()
      localStorage.setItem('stockflow.authNotice', 'Your session expired. Please sign in again.')
      return null
    }
    return { token, user: JSON.parse(storedUser) }
  } catch {
    clearStoredSession()
    localStorage.setItem('stockflow.authNotice', 'Please sign in again to continue.')
    return null
  }
}

function SettingsPage({ onNotify }) {
  const [threshold, setThreshold] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    let active = true
    api.get('/settings').then(({ data }) => {
      if (active) {
        setThreshold(String(data.data.defaultLowStockThreshold))
        setError('')
      }
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [loadAttempt])

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.patch('/settings', { defaultLowStockThreshold: Number(threshold) })
      onNotify('Inventory settings saved')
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
          <p className="eyebrow">PREFERENCES</p>
          <h1>Settings</h1>
          <p className="page-description">Set the default stock threshold for your organization.</p>
        </div>
      </div>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {error && loading === false && !threshold && <button
        type="button"
        className="text-button"
        onClick={() => {
          setLoading(true)
          setLoadAttempt((attempt) => attempt + 1)
        }}
      >
        Retry loading settings
      </button>}
      <section className="panel settings-panel">
        <div className="settings-title">
          <span className="settings-icon"><Icon name="inventory" /></span>
          <div>
            <h2>Inventory defaults</h2>
            <p>Products are low stock at or below their effective threshold.</p>
          </div>
        </div>
        <form className="settings-form" onSubmit={save}>
          <label>
            Default low stock threshold
            <span>Used when a product does not have its own threshold.</span>
            <input
              type="number"
              min="0"
              max="4294967295"
              step="1"
              required
              disabled={loading || Boolean(error && !threshold)}
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </label>
          <button type="submit" className="button button-primary" disabled={saving || loading || !threshold}>
            {loading ? 'Loading…' : saving ? 'Saving…' : 'Save settings'}
          </button>
        </form>
      </section>
    </section>
  )
}

export default function App() {
  const [session, setSession] = useState(readSession)
  const { pathname: rawPathname } = useLocation()
  const pathname = rawPathname.replace(/\/+$/, '') || '/'
  const routerNavigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [openProductCreate, setOpenProductCreate] = useState(false)
  const [toast, setToast] = useState(null)
  const [authNotice, setAuthNotice] = useState(() => {
    const notice = localStorage.getItem('stockflow.authNotice') || ''
    localStorage.removeItem('stockflow.authNotice')
    return notice
  })

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() })
  }, [])
  const activePage = pagesByRoute[pathname] || 'Dashboard'

  const changePath = useCallback((path, replace = false) => {
    routerNavigate(path, { replace })
  }, [routerNavigate])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    const interceptor = api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401 && session) {
          clearStoredSession()
          setSession(null)
          setAuthNotice('Your session expired. Please sign in again.')
          changePath('/login', true)
        }
        return Promise.reject(error)
      },
    )
    return () => api.interceptors.response.eject(interceptor)
  }, [changePath, session])

  function authenticated(result) {
    localStorage.setItem('stockflow.token', result.token)
    localStorage.setItem('stockflow.user', JSON.stringify(result.user))
    setSession({ token: result.token, user: result.user })
    setAuthNotice('')
    changePath('/dashboard', true)
  }

  function signOut() {
    clearStoredSession()
    setSession(null)
    changePath('/login', true)
  }

  function navigate(page) {
    const path = pageRoutes[page]
    if (!path) return
    changePath(path)
    setSidebarOpen(false)
  }

  function addProductFromDashboard() {
    navigate('Products')
    setOpenProductCreate(true)
  }

  if (!session) {
    const authScreen = (registering) => (
      <AuthScreen
        onAuthenticated={authenticated}
        notice={authNotice}
        registering={registering}
        onModeChange={(nextRegistering) => changePath(nextRegistering ? '/register' : '/login')}
      />
    )
    return (
      <Routes>
        <Route path="/login" element={authScreen(false)} />
        <Route path="/register" element={authScreen(true)} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }
  if (!pagesByRoute[pathname]) return <Navigate to="/dashboard" replace />

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="brand"><span className="brand-mark">S</span><span className="brand-word">stockflow</span></div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">{(session.user.organization?.name || 'S').slice(0, 1).toUpperCase()}</div>
          <div className="workspace-copy">
            <strong>{session.user.organization?.name || 'Workspace'}</strong>
            <span>Inventory workspace</span>
          </div>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          <div className="nav-group-label">WORKSPACE</div>
          {navigation.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`nav-item${activePage === item.label ? ' nav-active' : ''}`}
              aria-current={activePage === item.label ? 'page' : undefined}
              onClick={() => navigate(item.label)}
            >
              <Icon name={item.icon} size={18} /><span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="user-profile">
          <div className="user-avatar">{session.user.email.slice(0, 1).toUpperCase()}</div>
          <div className="user-copy">
            <strong>{session.user.email}</strong>
            <span>Workspace owner</span>
          </div>
          <button type="button" className="profile-logout" aria-label="Sign out" title="Sign out" onClick={signOut}>
            <Icon name="logout" size={17} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>
            <Icon name="menu" />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span><span className="breadcrumb-separator">/</span><strong>{activePage}</strong>
          </div>
          <div className="topbar-actions">
            <span className="today-label">{new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            <span className="topbar-divider" />
            <button type="button" className="topbar-user" aria-label="Open settings" title="Open settings" onClick={() => navigate('Settings')}>
              {session.user.email.slice(0, 1).toUpperCase()}
            </button>
          </div>
        </header>
        <main className="page-content">
          <Routes>
            <Route
              path="/dashboard"
              element={<DashboardPage
                onNavigate={navigate}
                onAddProduct={addProductFromDashboard}
                user={session.user}
              />}
            />
            <Route
              path="/products"
              element={<ResourcePage
                config={productConfig}
                onNotify={notify}
                openCreateRequest={openProductCreate}
                onCreateRequestConsumed={() => setOpenProductCreate(false)}
              />}
            />
            <Route
              path="/categories"
              element={<ResourcePage config={categoryConfig} onNotify={notify} />}
            />
            <Route path="/suppliers" element={<ResourcePage config={supplierConfig} onNotify={notify} />} />
            <Route path="/customers" element={<ResourcePage config={customerConfig} onNotify={notify} />} />
            <Route path="/warehouses" element={<ResourcePage config={warehouseConfig} onNotify={notify} />} />
            <Route
              path="/inventory"
              element={<InventoryPage onNavigate={navigate} />}
            />
            <Route
              path="/movements"
              element={<MovementsPage onNotify={notify} />}
            />
            <Route path="/purchase-orders" element={<OrdersPage kind="purchase" onNotify={notify} />} />
            <Route path="/sales-orders" element={<OrdersPage kind="sales" onNotify={notify} />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/notifications" element={<NotificationsPage onNotify={notify} />} />
            <Route path="/activity" element={<ActivityPage />} />
            <Route path="/settings" element={<SettingsPage onNotify={notify} />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
      <StockFlowChat />
      {toast && <div key={toast.id} className={`toast toast-${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
        <span className="toast-indicator">{toast.type === 'error' ? '!' : '✓'}</span>
        <span>{toast.message}</span>
        <button type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}>
          <Icon name="close" size={16} />
        </button>
      </div>}
    </div>
  )
}
