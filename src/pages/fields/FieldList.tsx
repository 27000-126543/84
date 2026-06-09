import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Edit2, Trash2 } from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import { getFieldsList, deleteField } from '../../services/api'
import { ROUTES } from '../../routes'
import type { Field, PaginationResult, PaginationParams, FieldQueryParams } from '../../types'
import type { Column } from '../../components/DataTable'

const statusMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  idle: { type: 'inactive', text: '闲置' },
  planting: { type: 'active', text: '种植中' },
  harvesting: { type: 'success', text: '收获中' }
}

function FieldSkeleton() {
  return (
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
  )
}

export default function FieldList() {
  const navigate = useNavigate()
  const [fields, setFields] = useState<Field[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<Field>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingField, setDeletingField] = useState<Field | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [searchKeyword, setSearchKeyword] = useState('')

  const fetchFields = useCallback(async (params?: FieldQueryParams) => {
    setLoading(true)
    try {
      const response = await getFieldsList(params)
      if (response.success && response.data) {
        setFields(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取地块列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchFields({ page: 1, pageSize: 10 })
  }, [fetchFields])

  const handlePageChange = (params: PaginationParams) => {
    fetchFields({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchFields({
      page: 1,
      pageSize: 10,
      status: keyword || undefined
    })
  }

  const handleView = (record: Field) => {
    navigate(ROUTES.FIELDS_DETAIL.replace(':id', record.id))
  }

  const handleEdit = (record: Field) => {
    navigate(ROUTES.FIELDS_EDIT.replace(':id', record.id))
  }

  const handleDeleteClick = (record: Field) => {
    setDeletingField(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingField) return

    setDeleteLoading(true)
    try {
      const response = await deleteField(deletingField.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingField(null)
        fetchFields({
          page: pagination.page,
          pageSize: pagination.pageSize
        })
      }
    } catch (error) {
      console.error('删除地块失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingField(null)
  }

  const columns: Column<Field>[] = [
    {
      key: 'code',
      title: '编号',
      dataIndex: 'code' as keyof Field,
      sortable: true,
      width: 120
    },
    {
      key: 'name',
      title: '名称',
      dataIndex: 'name' as keyof Field,
      sortable: true,
      ellipsis: true
    },
    {
      key: 'area',
      title: '面积',
      dataIndex: 'area' as keyof Field,
      sortable: true,
      width: 120,
      align: 'right',
      render: (value, record) => {
        const area = value as number
        return <span>{area} {record.unit || '亩'}</span>
      }
    },
    {
      key: 'soil_fertility',
      title: '土壤肥力',
      dataIndex: 'soil_fertility' as keyof Field,
      sortable: true,
      width: 120
    },
    {
      key: 'crop_name',
      title: '种植作物',
      dataIndex: 'crop_name' as keyof Field,
      sortable: true,
      width: 120,
      render: (value) => {
        return <span>{String(value || '-')}</span>
      }
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof Field,
      sortable: true,
      width: 100,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return (
          <StatusBadge
            type={config.type}
            text={config.text}
            dot
          />
        )
      }
    }
  ]

  const actions = [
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
      danger: true
    }
  ]

  if (loading && fields.length === 0) {
    return <FieldSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">地块列表</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={() => navigate(ROUTES.FIELDS_NEW)}
        >
          <Plus className="w-4 h-4" />
          新增地块
        </button>
      </div>

      <DataTable<Field>
        columns={columns}
        data={fields}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable
        searchPlaceholder="搜索地块名称、编号或状态..."
        onSearch={handleSearch}
        emptyText="暂无地块数据"
        onRowClick={handleView}
        stripe
        bordered
      />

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
            确定要删除地块 <span className="font-semibold text-primary-400">{deletingField?.name}</span> 吗？
          </p>
          <p className="text-sm text-dark-400">
            此操作不可恢复，删除后相关数据将被永久清除。
          </p>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
