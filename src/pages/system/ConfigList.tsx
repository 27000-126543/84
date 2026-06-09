import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Settings,
  Cpu,
  Briefcase,
  Bell,
  Search,
  Filter,
  X,
  Save,
  AlertCircle,
  Loader2,
  Key,
  FileText,
  Hash,
  Tag,
  ToggleLeft,
  Clock,
  History
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getConfigs,
  createConfig,
  updateConfig,
  deleteConfig,
  type ConfigQueryParams
} from '../../services/api'
import { cn } from '../../lib/utils'
import type { SystemConfig, PaginationResult, PaginationParams, ConfigHistory } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const categoryOptions = [
  { value: 'system', label: '系统', type: 'info' as const },
  { value: 'business', label: '业务', type: 'primary' as const },
  { value: 'alert', label: '告警', type: 'warning' as const },
  { value: 'other', label: '其他', type: 'inactive' as const }
] as const

const dataTypeOptions = [
  { value: 'string', label: '字符串' },
  { value: 'number', label: '数字' },
  { value: 'boolean', label: '布尔' },
  { value: 'json', label: '对象' }
] as const

const categoryMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  system: { type: 'info', text: '系统' },
  business: { type: 'active', text: '业务' },
  alert: { type: 'warning', text: '告警' },
  other: { type: 'inactive', text: '其他' }
}

const dataTypeMap: Record<string, { text: string; type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive' }> = {
  string: { text: '字符串', type: 'info' },
  number: { text: '数字', type: 'active' },
  boolean: { text: '布尔', type: 'warning' },
  json: { text: '对象', type: 'success' }
}

const configSchema = z.object({
  key: z.string().min(1, '请输入配置键'),
  name: z.string().min(1, '请输入配置名称'),
  value: z.string().optional(),
  category: z.enum(categoryOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择配置分类'
  }),
  data_type: z.enum(dataTypeOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择数据类型'
  }),
  description: z.string().optional(),
  is_system: z.boolean().default(false)
})

type ConfigFormData = z.infer<typeof configSchema>

interface StatsCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  gradient: string
  unit?: string
}

function StatsCard({ title, value, icon, gradient, unit }: StatsCardProps) {
  return (
    <div className="glass-card p-4 flex items-center gap-4">
      <div className={cn('w-12 h-12 rounded-xl flex items-center justify-center', gradient)}>
        <div className="text-white">{icon}</div>
      </div>
      <div>
        <p className="text-sm text-dark-400 font-medium">{title}</p>
        <p className="text-2xl font-bold text-dark-100">
          {value}
          {unit && <span className="text-sm font-normal text-dark-400 ml-1">{unit}</span>}
        </p>
      </div>
    </div>
  )
}

function ConfigSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="glass-card p-4 flex items-center gap-4 animate-pulse">
            <div className="w-12 h-12 rounded-xl bg-dark-700" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-24 bg-dark-700 rounded" />
              <div className="h-6 w-16 bg-dark-700 rounded" />
            </div>
          </div>
        ))}
      </div>
      <div className="glass-card p-4 animate-pulse">
        <div className="flex items-center justify-between mb-4">
          <div className="h-6 w-32 bg-dark-700 rounded" />
          <div className="h-9 w-28 bg-dark-700 rounded" />
        </div>
        <div className="space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-12 bg-dark-700/50 rounded" />
          ))}
        </div>
      </div>
    </div>
  )
}

function ValueDisplay({ value, dataType }: { value?: string; dataType: string }) {
  if (value === undefined || value === null) {
    return <span className="text-dark-500">-</span>
  }

  if (dataType === 'boolean') {
    const boolValue = value === 'true' || value === '1'
    return (
      <StatusBadge
        type={boolValue ? 'success' : 'inactive'}
        text={boolValue ? '是' : '否'}
        dot
      />
    )
  }

  if (dataType === 'json') {
    try {
      const parsed = JSON.stringify(JSON.parse(value), null, 2)
      return (
        <code className="text-xs bg-dark-800 px-2 py-1 rounded max-w-xs truncate" title={parsed}>
          {value.length > 30 ? value.slice(0, 30) + '...' : value}
        </code>
      )
    } catch {
      return <span className="text-danger-400">无效JSON</span>
    }
  }

  if (dataType === 'number') {
    return <span className="font-mono text-primary-400">{value}</span>
  }

  return <span className="max-w-xs truncate" title={value}>{value}</span>
}

function ConfigValueInput({
  dataType,
  value,
  onChange,
  error
}: {
  dataType: string
  value: string
  onChange: (value: string) => void
  error?: string
}) {
  if (dataType === 'boolean') {
    return (
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onChange('true')}
          className={cn(
            'px-4 py-2 rounded-lg border transition-all',
            value === 'true'
              ? 'bg-primary-600 border-primary-500 text-white'
              : 'bg-dark-800 border-dark-600 text-dark-300 hover:border-dark-500'
          )}
        >
          是
        </button>
        <button
          type="button"
          onClick={() => onChange('false')}
          className={cn(
            'px-4 py-2 rounded-lg border transition-all',
            value === 'false'
              ? 'bg-primary-600 border-primary-500 text-white'
              : 'bg-dark-800 border-dark-600 text-dark-300 hover:border-dark-500'
          )}
        >
          否
        </button>
      </div>
    )
  }

  if (dataType === 'json') {
    return (
      <div className="space-y-2">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder='{"key": "value"}'
          rows={6}
          className={cn(
            'input-field font-mono text-sm resize-y',
            error && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
          )}
        />
        {value && (() => {
          try {
            JSON.parse(value)
            return (
              <p className="text-xs text-success-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                JSON格式正确
              </p>
            )
          } catch {
            return (
              <p className="text-xs text-danger-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                JSON格式无效
              </p>
            )
          }
        })()}
      </div>
    )
  }

  if (dataType === 'number') {
    return (
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="请输入数字值"
        className={cn(
          'input-field font-mono',
          error && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
        )}
      />
    )
  }

  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="请输入配置值"
      className={cn(
        'input-field',
        error && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
      )}
    />
  )
}

export default function ConfigList() {
  const [configs, setConfigs] = useState<SystemConfig[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<SystemConfig>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingConfig, setDeletingConfig] = useState<SystemConfig | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingConfig, setEditingConfig] = useState<SystemConfig | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingConfig, setViewingConfig] = useState<SystemConfig | null>(null)
  const [configHistory, setConfigHistory] = useState<ConfigHistory[]>([])
  const [detailLoading, setDetailLoading] = useState(false)

  const [categoryFilter, setCategoryFilter] = useState<string>('')
  const [dataTypeFilter, setDataTypeFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors }
  } = useForm<ConfigFormData>({
    resolver: zodResolver(configSchema),
    defaultValues: {
      key: '',
      name: '',
      value: '',
      category: 'other',
      data_type: 'string',
      description: '',
      is_system: false
    }
  })

  const watchDataType = watch('data_type')

  const fetchConfigs = useCallback(async (params?: ConfigQueryParams) => {
    setLoading(true)
    try {
      const response = await getConfigs(params)
      if (response.success && response.data) {
        setConfigs(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取配置列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchConfigs({ page: 1, pageSize: 10 })
  }, [fetchConfigs])

  const stats = useMemo(() => {
    return {
      total: configs.length,
      system: configs.filter((c) => c.category === 'system').length,
      business: configs.filter((c) => c.category === 'business').length,
      alert: configs.filter((c) => c.category === 'alert').length
    }
  }, [configs])

  const handlePageChange = (params: PaginationParams) => {
    fetchConfigs({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      category: categoryFilter || undefined,
      data_type: dataTypeFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchConfigs({
      page: 1,
      pageSize: 10,
      category: categoryFilter || undefined,
      data_type: dataTypeFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleCategoryFilterChange = (value: string) => {
    setCategoryFilter(value)
    fetchConfigs({
      page: 1,
      pageSize: 10,
      category: value || undefined,
      data_type: dataTypeFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleDataTypeFilterChange = (value: string) => {
    setDataTypeFilter(value)
    fetchConfigs({
      page: 1,
      pageSize: 10,
      category: categoryFilter || undefined,
      data_type: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setCategoryFilter('')
    setDataTypeFilter('')
    setSearchKeyword('')
    fetchConfigs({ page: 1, pageSize: 10 })
  }

  const handleView = async (record: SystemConfig) => {
    setDetailLoading(true)
    setFormError(null)
    try {
      setViewingConfig(record)
      setConfigHistory([
        {
          id: '1',
          config_key: record.key,
          old_value: 'old_value',
          new_value: record.value,
          operator_name: '管理员',
          change_reason: '更新配置',
          created_at: record.updated_at
        }
      ])
      setDetailModalOpen(true)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取配置详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleEdit = (record: SystemConfig) => {
    setEditingConfig(record)
    reset({
      key: record.key,
      name: record.name,
      value: record.value || '',
      category: record.category as (typeof categoryOptions)[number]['value'],
      data_type: record.data_type as (typeof dataTypeOptions)[number]['value'],
      description: record.description || '',
      is_system: record.is_system
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleAdd = () => {
    setEditingConfig(null)
    reset({
      key: '',
      name: '',
      value: '',
      category: 'other',
      data_type: 'string',
      description: '',
      is_system: false
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleDeleteClick = (record: SystemConfig) => {
    setDeletingConfig(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingConfig) return

    setDeleteLoading(true)
    try {
      const response = await deleteConfig(deletingConfig.key)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingConfig(null)
        fetchConfigs({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          data_type: dataTypeFilter || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('删除配置失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingConfig(null)
  }

  const onSubmit = async (data: ConfigFormData) => {
    setFormLoading(true)
    setFormError(null)
    try {
      if (data.data_type === 'json' && data.value) {
        try {
          JSON.parse(data.value)
        } catch {
          setFormError('JSON格式无效')
          setFormLoading(false)
          return
        }
      }

      const submitData = {
        key: data.key,
        name: data.name,
        value: data.value || undefined,
        category: data.category,
        data_type: data.data_type,
        description: data.description || undefined,
        is_system: data.is_system
      }

      let response
      if (editingConfig) {
        response = await updateConfig(editingConfig.key, submitData)
      } else {
        response = await createConfig(submitData as Omit<SystemConfig, 'id' | 'created_at' | 'updated_at'>)
      }

      if (response.success && response.data) {
        setFormModalOpen(false)
        setEditingConfig(null)
        fetchConfigs({
          page: pagination.page,
          pageSize: pagination.pageSize,
          category: categoryFilter || undefined,
          data_type: dataTypeFilter || undefined,
          keyword: searchKeyword || undefined
        })
      } else {
        setFormError(response.error || '保存失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '保存失败')
    } finally {
      setFormLoading(false)
    }
  }

  const columns: Column<SystemConfig>[] = [
    {
      key: 'key',
      title: '配置键',
      dataIndex: 'key' as keyof SystemConfig,
      sortable: true,
      width: 160,
      render: (value) => (
        <code className="text-xs bg-dark-800 px-2 py-1 rounded text-primary-400">
          {value as string}
        </code>
      )
    },
    {
      key: 'name',
      title: '配置名称',
      dataIndex: 'name' as keyof SystemConfig,
      sortable: true,
      width: 140
    },
    {
      key: 'value',
      title: '配置值',
      dataIndex: 'value' as keyof SystemConfig,
      width: 200,
      render: (value, record) => (
        <ValueDisplay value={value as string | undefined} dataType={record.data_type} />
      )
    },
    {
      key: 'category',
      title: '配置分类',
      dataIndex: 'category' as keyof SystemConfig,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const category = value as string
        const config = categoryMap[category] || { type: 'info' as const, text: category }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    },
    {
      key: 'description',
      title: '描述',
      dataIndex: 'description' as keyof SystemConfig,
      width: 180,
      ellipsis: true,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'data_type',
      title: '数据类型',
      dataIndex: 'data_type' as keyof SystemConfig,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const dataType = value as string
        const config = dataTypeMap[dataType] || { type: 'info' as const, text: dataType }
        return <StatusBadge type={config.type} text={config.text} />
      }
    },
    {
      key: 'is_system',
      title: '是否系统',
      dataIndex: 'is_system' as keyof SystemConfig,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => (
        <StatusBadge
          type={value ? 'success' : 'inactive'}
          text={value ? '是' : '否'}
          dot
        />
      )
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at' as keyof SystemConfig,
      sortable: true,
      width: 160,
      render: (value) => (
        <span className="text-sm text-dark-400">
          {new Date(value as string).toLocaleString('zh-CN')}
        </span>
      )
    },
    {
      key: 'updated_at',
      title: '更新时间',
      dataIndex: 'updated_at' as keyof SystemConfig,
      sortable: true,
      width: 160,
      render: (value) => (
        <span className="text-sm text-dark-400">
          {new Date(value as string).toLocaleString('zh-CN')}
        </span>
      )
    }
  ]

  const actions: Action<SystemConfig>[] = [
    {
      key: 'view',
      label: '详情',
      icon: <Eye className="w-3.5 h-3.5" />,
      onClick: handleView
    },
    {
      key: 'edit',
      label: '编辑',
      icon: <Edit2 className="w-3.5 h-3.5" />,
      onClick: handleEdit
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true,
      hidden: (record) => record.is_system
    }
  ]

  const hasActiveFilters = categoryFilter || dataTypeFilter || searchKeyword

  if (loading && configs.length === 0) {
    return <ConfigSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">系统配置</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={handleAdd}
        >
          <Plus className="w-4 h-4" />
          新增配置
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="配置总数"
          value={stats.total}
          icon={<Settings className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
          unit="项"
        />
        <StatsCard
          title="系统配置"
          value={stats.system}
          icon={<Cpu className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="项"
        />
        <StatsCard
          title="业务配置"
          value={stats.business}
          icon={<Briefcase className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-green-500 to-green-700"
          unit="项"
        />
        <StatsCard
          title="告警配置"
          value={stats.alert}
          icon={<Bell className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-warning-500 to-warning-700"
          unit="项"
        />
      </div>

      <div className="glass-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="搜索配置键、名称、描述..."
                className="input-field pl-9 w-full"
                aria-label="搜索"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                'btn-secondary flex items-center gap-2',
                showFilters && 'ring-2 ring-primary-500/30'
              )}
            >
              <Filter className="w-4 h-4" />
              筛选
              {hasActiveFilters && (
                <span className="w-5 h-5 rounded-full bg-primary-600 text-white text-xs flex items-center justify-center">
                  {(categoryFilter ? 1 : 0) + (dataTypeFilter ? 1 : 0)}
                </span>
              )}
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="p-2 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 transition-colors"
                title="清除筛选"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="text-sm text-dark-400">
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 项配置
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">配置分类</label>
              <select
                value={categoryFilter}
                onChange={(e) => handleCategoryFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部分类</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">数据类型</label>
              <select
                value={dataTypeFilter}
                onChange={(e) => handleDataTypeFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部类型</option>
                {dataTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <DataTable<SystemConfig>
        columns={columns}
        data={configs}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无配置数据"
        stripe
        bordered
      />

      <Modal
        open={formModalOpen}
        title={editingConfig ? '编辑配置' : '新增配置'}
        onClose={() => setFormModalOpen(false)}
        width="lg"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setFormModalOpen(false)}
              disabled={formLoading}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={formLoading}
              className="btn-primary flex items-center gap-2"
            >
              {formLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  保存
                </>
              )}
            </button>
          </div>
        }
      >
        {formLoading && !editingConfig ? (
          <Loading size="md" text="加载中..." />
        ) : (
          <div className="space-y-4">
            {formError && (
              <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Key className="w-4 h-4 text-primary-400" />
                  配置键 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="例如: system.title"
                  className={cn(
                    'input-field pl-10 font-mono',
                    errors.key && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('key')}
                  disabled={!!editingConfig}
                />
                {errors.key && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.key.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary-400" />
                  配置名称 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入配置名称"
                  className={cn(
                    'input-field pl-10',
                    errors.name && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('name')}
                />
                {errors.name && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-primary-400" />
                  配置分类 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.category && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('category')}
                >
                  {categoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.category.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Hash className="w-4 h-4 text-primary-400" />
                  数据类型 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.data_type && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('data_type')}
                  disabled={!!editingConfig}
                >
                  {dataTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.data_type && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.data_type.message}
                  </p>
                )}
              </div>

              <div className="space-y-2 sm:col-span-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-primary-400" />
                  配置值
                </label>
                <Controller
                  name="value"
                  control={control}
                  render={({ field }) => (
                    <ConfigValueInput
                      dataType={watchDataType}
                      value={field.value || ''}
                      onChange={field.onChange}
                      error={errors.value?.message}
                    />
                  )}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <ToggleLeft className="w-4 h-4 text-primary-400" />
                  是否系统配置
                </label>
                <div className="flex items-center gap-3 pt-1">
                  <Controller
                    name="is_system"
                    control={control}
                    render={({ field }) => (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={field.value}
                          onChange={(e) => {
                            field.onChange(e.target.checked)
                            setValue('is_system', e.target.checked)
                          }}
                          className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="text-dark-200">系统配置（不可删除）</span>
                      </label>
                    )}
                  />
                </div>
              </div>

              <div className="space-y-2 sm:col-span-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-primary-400" />
                  描述
                </label>
                <textarea
                  rows={3}
                  placeholder="请输入配置描述"
                  className={cn(
                    'input-field resize-y',
                    errors.description && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('description')}
                />
                {errors.description && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.description.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="配置详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="lg"
      >
        {detailLoading ? (
          <Loading size="md" text="加载中..." />
        ) : viewingConfig ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <Settings className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-dark-100">{viewingConfig.name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge
                    type={categoryMap[viewingConfig.category]?.type || 'info'}
                    text={categoryMap[viewingConfig.category]?.text || viewingConfig.category}
                    dot
                  />
                  <StatusBadge
                    type={dataTypeMap[viewingConfig.data_type]?.type || 'info'}
                    text={dataTypeMap[viewingConfig.data_type]?.text || viewingConfig.data_type}
                  />
                  {viewingConfig.is_system && (
                    <StatusBadge type="success" text="系统配置" dot />
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">配置键</p>
                <code className="text-sm bg-dark-800 px-2 py-1 rounded text-primary-400">
                  {viewingConfig.key}
                </code>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">配置值</p>
                <ValueDisplay value={viewingConfig.value} dataType={viewingConfig.data_type} />
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1 flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  创建时间
                </p>
                <p className="text-dark-100 font-medium">
                  {new Date(viewingConfig.created_at).toLocaleString('zh-CN')}
                </p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1 flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  更新时间
                </p>
                <p className="text-dark-100 font-medium">
                  {new Date(viewingConfig.updated_at).toLocaleString('zh-CN')}
                </p>
              </div>
            </div>

            {viewingConfig.description && (
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-2">描述</p>
                <p className="text-dark-200">{viewingConfig.description}</p>
              </div>
            )}

            <div className="glass-card p-4">
              <p className="text-sm text-dark-400 mb-3 flex items-center gap-2">
                <History className="w-4 h-4" />
                修改历史
              </p>
              <div className="space-y-3">
                {configHistory.length > 0 ? (
                  configHistory.map((history) => (
                    <div key={history.id} className="flex items-start gap-3 pb-3 border-b border-dark-700 last:border-0 last:pb-0">
                      <div className="w-2 h-2 rounded-full bg-primary-500 mt-2 flex-shrink-0" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-dark-200">
                            {history.operator_name || '系统'}
                          </span>
                          <span className="text-xs text-dark-400">
                            {new Date(history.created_at).toLocaleString('zh-CN')}
                          </span>
                        </div>
                        {history.change_reason && (
                          <p className="text-sm text-dark-300 mt-1">{history.change_reason}</p>
                        )}
                        <div className="mt-2 text-xs">
                          <span className="text-dark-400">旧值: </span>
                          <code className="bg-dark-800 px-1.5 py-0.5 rounded text-danger-400">
                            {history.old_value || '-'}
                          </code>
                          <span className="mx-2 text-dark-500">→</span>
                          <span className="text-dark-400">新值: </span>
                          <code className="bg-dark-800 px-1.5 py-0.5 rounded text-success-400">
                            {history.new_value || '-'}
                          </code>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-dark-400 text-center py-4">暂无修改历史</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={deleteModalOpen}
        title="确认删除"
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        confirmText={deleteLoading ? '删除中...' : '确认删除'}
        cancelText="取消"
        width="sm"
      >
        <div className="space-y-3">
          <p className="text-dark-200">
            确定要删除配置 <span className="font-semibold text-primary-400">{deletingConfig?.name}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关配置将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
