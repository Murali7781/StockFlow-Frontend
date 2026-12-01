import { useCallback, useEffect, useState } from 'react'
import api, { getErrorMessage } from '../api'
import Icon from './Icon'
import Modal from './Modal'

function initialValues(fields, item) {
  return Object.fromEntries(fields.map((field) => [
    field.name,
    item?.[field.name] ?? field.defaultValue ?? '',
  ]))
}

function Field({ field, value, onChange, options = [] }) {
  const common = {
    id: `field-${field.name}`,
    name: field.name,
    required: field.required,
    maxLength: field.maxLength,
    ...(field.type === 'checkbox'
      ? {
          checked: Boolean(value),
          onChange: (event) => onChange(field.name, event.target.checked),
        }
      : {
          value,
          onChange: (event) => onChange(field.name, event.target.value),
        }),
  }
  return (
    <label
      className={`form-field${field.full ? ' form-full' : ''}${field.type === 'checkbox' ? ' form-checkbox' : ''}`}
      htmlFor={common.id}
    >
      {field.label}
      {field.type === 'select' ? (
        <select {...common}>
          <option value="">{field.placeholder || `Select ${field.label.toLowerCase()}`}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      ) : field.multiline ? (
        <textarea {...common} rows="3" placeholder={field.placeholder || ''} />
      ) : (
        <input
          {...common}
          type={field.type || 'text'}
          min={field.type === 'number' ? field.min ?? 0 : undefined}
          step={field.type === 'number' ? field.step || '1' : undefined}
          placeholder={field.placeholder || ''}
        />
      )}
    </label>
  )
}

export default function ResourcePage({ config, onNotify, openCreateRequest = false, onCreateRequestConsumed }) {
  const fields = config.fields
  const sortable = config.sortable || []
  const [items, setItems] = useState([])
  const [defaultLowStockThreshold, setDefaultLowStockThreshold] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [filterValues, setFilterValues] = useState({})
  const [sortBy, setSortBy] = useState(config.defaultSort || 'name')
  const [sortOrder, setSortOrder] = useState('ASC')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [modalItem, setModalItem] = useState(() => (openCreateRequest ? null : undefined))
  const [deleteItem, setDeleteItem] = useState(null)
  const [values, setValues] = useState(() => (openCreateRequest ? initialValues(fields) : {}))
  const [fieldOptions, setFieldOptions] = useState({})
  const [formError, setFormError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1)
      setSearch(searchInput.trim())
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    let active = true
    api.get(config.path, {
      params: { page, limit: 10, search, sortBy, sortOrder, ...filterValues },
    }).then(({ data }) => {
      if (!active) return
      const payload = data.data
      setItems(payload.products || payload.items || [])
      setPagination(payload.pagination || { page: 1, pages: 1, total: 0 })
      setLoadError('')
    }).catch((error) => {
      if (active) {
        setLoadError(getErrorMessage(error))
        onNotify(getErrorMessage(error), 'error')
      }
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [config.path, page, search, sortBy, sortOrder, filterValues, refresh, onNotify])

  useEffect(() => {
    let active = true
    api.get('/settings')
      .then(({ data }) => {
        if (active) setDefaultLowStockThreshold(data.data.defaultLowStockThreshold)
      })
      .catch((error) => {
        if (active) onNotify(getErrorMessage(error), 'error')
      })
    return () => { active = false }
  }, [refresh, onNotify])

  useEffect(() => {
    let active = true
    const optionFields = Array.from(
      new Map(
        [...fields, ...(config.filters || [])]
          .filter((field) => field.optionsEndpoint)
          .map((field) => [field.name, field]),
      ).values(),
    )
    if (optionFields.length === 0) return undefined

    Promise.all(optionFields.map(async (field) => {
      const { data } = await api.get(field.optionsEndpoint, {
        params: {
          page: 1,
          limit: 100,
          sortBy: 'name',
          sortOrder: 'ASC',
          ...field.optionsParams,
        },
      })
      const records = data.data.items || data.data.categories || []
      return [
        field.name,
        records.map((record) => ({ value: record.id, label: record.name })),
      ]
    })).then((entries) => {
      if (active) setFieldOptions(Object.fromEntries(entries))
    }).catch((error) => {
      if (active) onNotify(getErrorMessage(error), 'error')
    })
    return () => { active = false }
  }, [fields, config.filters, onNotify])

  const openForm = useCallback((item) => {
    setModalItem(item || null)
    setValues(initialValues(fields, item))
    setFormError('')
  }, [fields])

  function closeForm() {
    setModalItem(undefined)
    if (openCreateRequest) onCreateRequestConsumed()
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    const payload = {}
    for (const field of fields.filter((item) => !item.createOnly || !modalItem)) {
      const value = values[field.name]
      if (field.type === 'number') {
        payload[field.name] = value === '' && !field.required ? null : Number(value)
      } else if (field.type === 'select') {
        payload[field.name] = value === '' && !field.required ? null : value
      } else {
        payload[field.name] = value === '' && !field.required ? null : value
      }
    }

    try {
      if (modalItem) await api.put(`${config.path}/${modalItem.id}`, payload)
      else await api.post(config.path, payload)
      closeForm()
      setRefresh((value) => value + 1)
      onNotify(`${config.singular} ${modalItem ? 'updated' : 'created'} successfully`)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  function remove(item) {
    setDeleteItem(item)
  }

  async function confirmRemove() {
    if (!deleteItem) return
    setDeleting(true)
    try {
      await api.delete(`${config.path}/${deleteItem.id}`)
      setDeleteItem(null)
      setRefresh((value) => value + 1)
      onNotify(`${config.singular} deleted`)
    } catch (error) {
      onNotify(getErrorMessage(error), 'error')
    } finally {
      setDeleting(false)
    }
  }

  function toggleSort(field) {
    if (!sortable.includes(field)) return
    if (sortBy === field) setSortOrder((value) => value === 'ASC' ? 'DESC' : 'ASC')
    else {
      setSortBy(field)
      setSortOrder('ASC')
    }
    setPage(1)
  }

  return (
    <section className="page-section">
      <div className="page-heading">
        <div><p className="eyebrow">{config.eyebrow}</p><h1>{config.title}</h1><p className="page-description">{config.description}</p></div>
        <button className="button button-primary" type="button" onClick={() => openForm()}>
          <Icon name="plus" /> Add {config.singular}
        </button>
      </div>

      {loadError && <div className="alert alert-error" role="alert">
        <span>{loadError}</span>
        <button
          type="button"
          className="text-button"
          disabled={loading}
          onClick={() => {
            setLoading(true)
            setRefresh((value) => value + 1)
          }}
        >
          Retry
        </button>
      </div>}

      <div className="panel data-panel">
        <div className="table-toolbar">
          <div className="table-title"><strong>{config.title}</strong><span>{pagination.total} records</span></div>
          {config.filters?.map((filter) => (
            <label key={filter.name} className="resource-filter">
              <span>{filter.label}</span>
              <select
                value={filterValues[filter.name] || ''}
                onChange={(event) => {
                  setPage(1)
                  setFilterValues((current) => {
                    const next = { ...current }
                    if (event.target.value) next[filter.name] = event.target.value
                    else delete next[filter.name]
                    return next
                  })
                }}
              >
                <option value="">All</option>
                {(filter.options || fieldOptions[filter.name] || []).map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="search-field"><Icon name="search" /><input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder={`Search ${config.title.toLowerCase()}…`} aria-label={`Search ${config.title}`} /></label>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr>
              {config.columns.map((column) => <th key={column.key} className={sortable.includes(column.key) ? 'sortable' : ''}>
                {sortable.includes(column.key)
                  ? <button type="button" onClick={() => toggleSort(column.key)}>{column.label}{sortBy === column.key && <span className="sort-indicator">{sortOrder === 'ASC' ? '↑' : '↓'}</span>}</button>
                  : column.label}
              </th>)}
              <th className="actions-heading">Actions</th>
            </tr></thead>
            <tbody>
              {loading ? <tr><td className="table-state" colSpan={config.columns.length + 1}>Loading {config.title.toLowerCase()}…</td></tr>
                : loadError ? <tr><td className="table-state" colSpan={config.columns.length + 1}><strong>Could not load {config.title.toLowerCase()}</strong><span>Use Retry to try again.</span></td></tr>
                : items.length === 0 ? <tr><td className="table-state" colSpan={config.columns.length + 1}>
                  <strong>{search ? 'No matching records' : `No ${config.title.toLowerCase()} yet`}</strong>
                  <span>{search ? 'Try another search.' : `Add your first ${config.singular.toLowerCase()} to get started.`}</span>
                </td></tr>
                  : items.map((item) => <tr key={item.id}>
                    {config.columns.map((column) => <td key={column.key}>{column.render ? column.render(item, undefined, defaultLowStockThreshold) : item[column.key] || '—'}</td>)}
                    <td className="row-actions">
                      <button type="button" className="text-button" onClick={() => openForm(item)}>Edit</button>
                      <button type="button" className="text-button danger-text" onClick={() => remove(item)}>Delete</button>
                    </td>
                  </tr>)}
            </tbody>
          </table>
        </div>
        <div className="pagination">
          <span>Page {pagination.page || page} of {Math.max(pagination.pages || 1, 1)}</span>
          <div><button type="button" className="button button-secondary button-small" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <button type="button" className="button button-secondary button-small" disabled={page >= (pagination.pages || 1) || loading} onClick={() => setPage((value) => value + 1)}>Next</button></div>
        </div>
      </div>

      {modalItem !== undefined && <Modal title={`${modalItem ? 'Edit' : 'Add'} ${config.singular}`} onClose={closeForm}>
        {formError && <div className="alert alert-error" role="alert">{formError}</div>}
        <form className="entity-form" onSubmit={save}>
          {fields.filter((field) => !field.createOnly || !modalItem).map((field) => <Field
            key={field.name}
            field={field}
            value={values[field.name] ?? ''}
            options={field.options || fieldOptions[field.name]}
            onChange={(name, value) => setValues((current) => ({ ...current, [name]: value }))}
          />)}
          <div className="modal-actions form-full">
            <button type="button" className="button button-secondary" onClick={closeForm}>Cancel</button>
            <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : modalItem ? 'Save changes' : `Create ${config.singular}`}</button>
          </div>
        </form>
      </Modal>}
      {deleteItem && <Modal title={`Delete ${config.singular.toLowerCase()}?`} onClose={() => setDeleteItem(null)}>
        <div className="delete-confirmation">
          <p>Delete <strong>{deleteItem.name}</strong>? This action cannot be undone.</p>
          <div className="modal-actions">
            <button type="button" className="button button-secondary" disabled={deleting} onClick={() => setDeleteItem(null)}>Cancel</button>
            <button type="button" className="button button-danger" disabled={deleting} onClick={confirmRemove}>
              {deleting ? 'Deleting…' : `Delete ${config.singular}`}
            </button>
          </div>
        </div>
      </Modal>}
    </section>
  )
}
