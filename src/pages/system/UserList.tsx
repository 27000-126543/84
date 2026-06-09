import { useState, useEffect, useCallback, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Plus,
  Eye,
  Edit2,
  Trash2,
  Users,
  UserCheck,
  Shield,
  User as UserIcon,
  Search,
  Filter,
  X,
  Save,
  AlertCircle,
  Loader2,
  Phone,
  Mail,
  KeyRound,
  Power,
  Ban,
  Clock,
  ShieldCheck,
  History,
  Lock,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react'
import DataTable from '../../components/DataTable'
import StatusBadge from '../../components/StatusBadge'
import Modal from '../../components/Modal'
import Loading from '../../components/Loading'
import {
  getUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
  getRoles,
  type UserQueryParams
} from '../../services/api'
import { cn } from '../../lib/utils'
import type { User, SystemLog, PaginationResult, PaginationParams } from '../../types'
import type { Column, Action } from '../../components/DataTable'

const roleOptions = [
  { value: 'admin', label: '系统管理员', type: 'danger' as const },
  { value: 'farm_manager', label: '农场主', type: 'success' as const },
  { value: 'production_manager', label: '生产主管', type: 'active' as const },
  { value: 'quality_inspector', label: '质检员', type: 'warning' as const },
  { value: 'sales_manager', label: '销售主管', type: 'info' as const },
  { value: 'worker', label: '普通员工', type: 'pending' as const }
] as const

const statusOptions = [
  { value: 'active', label: '激活', type: 'active' as const },
  { value: 'inactive', label: '禁用', type: 'inactive' as const }
] as const

const roleMap: Record<string, { type: 'success' | 'warning' | 'danger' | 'info' | 'pending' | 'active' | 'inactive'; text: string }> = {
  admin: { type: 'danger', text: '系统管理员' },
  farm_manager: { type: 'success', text: '农场主' },
  production_manager: { type: 'active', text: '生产主管' },
  quality_inspector: { type: 'warning', text: '质检员' },
  sales_manager: { type: 'info', text: '销售主管' },
  worker: { type: 'pending', text: '普通员工' }
}

const statusMap: Record<string, { type: 'active' | 'inactive'; text: string }> = {
  active: { type: 'active', text: '激活' },
  inactive: { type: 'inactive', text: '禁用' }
}

const permissionLabels: Record<string, string> = {
  'dashboard:view': '查看仪表盘',
  'fields:view': '查看地块',
  'fields:manage': '管理地块',
  'irrigation:view': '查看灌溉',
  'irrigation:manage': '管理灌溉',
  'machinery:view': '查看农机',
  'machinery:manage': '管理农机',
  'inventory:view': '查看库存',
  'inventory:manage': '管理库存',
  'picking:view': '查看采摘',
  'picking:manage': '管理采摘',
  'production:view': '查看生产',
  'production:manage': '管理生产',
  'quality:view': '查看质检',
  'quality:manage': '管理质检',
  'sales:view': '查看销售',
  'sales:manage': '管理销售',
  'statistics:view': '查看统计',
  'system:view': '查看系统',
  'system:manage': '管理系统',
  'users:view': '查看用户',
  'users:manage': '管理用户'
}

const passwordStrengthSchema = z
  .string()
  .min(8, '密码至少8个字符')
  .regex(/[A-Z]/, '密码需包含大写字母')
  .regex(/[a-z]/, '密码需包含小写字母')
  .regex(/[0-9]/, '密码需包含数字')
  .regex(/[^A-Za-z0-9]/, '密码需包含特殊字符')

const userSchema = z.object({
  username: z.string().min(3, '用户名至少3个字符').max(50, '用户名最多50个字符'),
  real_name: z.string().min(1, '请输入姓名').max(50, '姓名最多50个字符'),
  role: z.enum(roleOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择角色'
  }),
  email: z.string().email('请输入有效的邮箱地址').optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  password: passwordStrengthSchema.optional(),
  status: z.enum(statusOptions.map((s) => s.value) as [string, ...string[]], {
    required_error: '请选择状态'
  })
})

const passwordResetSchema = z
  .object({
    new_password: passwordStrengthSchema,
    confirm_password: z.string().min(1, '请确认新密码')
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: '两次输入的密码不一致',
    path: ['confirm_password']
  })

type UserFormData = z.infer<typeof userSchema>
type PasswordResetData = z.infer<typeof passwordResetSchema>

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

function PasswordStrengthIndicator({ password }: { password: string }) {
  const strength = useMemo(() => {
    let score = 0
    if (password.length >= 8) score++
    if (/[A-Z]/.test(password)) score++
    if (/[a-z]/.test(password)) score++
    if (/[0-9]/.test(password)) score++
    if (/[^A-Za-z0-9]/.test(password)) score++
    return score
  }, [password])

  const colors = [
    'bg-danger-500',
    'bg-danger-500',
    'bg-warning-500',
    'bg-primary-500',
    'bg-green-500',
    'bg-green-500'
  ]

  const labels = ['', '弱', '较弱', '中', '强', '非常强']

  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className={cn('h-1.5 flex-1 rounded-full transition-colors', i < strength ? colors[strength] : 'bg-dark-700')}
          />
        ))}
      </div>
      {password && (
        <p className={cn('text-xs', strength >= 4 ? 'text-green-400' : strength >= 2 ? 'text-warning-400' : 'text-danger-400')}>
          密码强度：{labels[strength]}
        </p>
      )}
    </div>
  )
}

function PermissionDisplay({ permissions }: { permissions: string[] }) {
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, string[]> = {}
    permissions.forEach((perm) => {
      const [module] = perm.split(':')
      if (!groups[module]) groups[module] = []
      groups[module].push(perm)
    })
    return groups
  }, [permissions])

  const moduleLabels: Record<string, string> = {
    dashboard: '仪表盘',
    fields: '地块管理',
    irrigation: '灌溉管理',
    machinery: '农机管理',
    inventory: '库存管理',
    picking: '采摘管理',
    production: '生产管理',
    quality: '质检管理',
    sales: '销售管理',
    statistics: '统计分析',
    system: '系统管理',
    users: '用户管理'
  }

  return (
    <div className="space-y-4">
      {Object.entries(groupedPermissions).map(([module, perms]) => (
        <div key={module} className="glass-card p-4">
          <h4 className="text-sm font-semibold text-dark-200 mb-3 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary-400" />
            {moduleLabels[module] || module}
          </h4>
          <div className="flex flex-wrap gap-2">
            {perms.map((perm) => (
              <span
                key={perm}
                className="px-2 py-1 text-xs bg-dark-700/50 text-dark-300 rounded-md border border-dark-600"
              >
                {permissionLabels[perm] || perm}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function LoginHistory({ logs }: { logs: SystemLog[] }) {
  return (
    <div className="space-y-2">
      {logs.length === 0 ? (
        <p className="text-sm text-dark-400 text-center py-4">暂无登录记录</p>
      ) : (
        logs.map((log) => (
          <div
            key={log.id}
            className="flex items-center justify-between p-3 bg-dark-800/50 rounded-lg border border-dark-700"
          >
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center',
                  log.status === 'success' ? 'bg-primary-500/20' : 'bg-danger-500/20'
                )}
              >
                {log.status === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-primary-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-danger-400" />
                )}
              </div>
              <div>
                <p className="text-sm text-dark-200">
                  {log.status === 'success' ? '登录成功' : '登录失败'}
                </p>
                <p className="text-xs text-dark-400">
                  IP: {log.ip_address || '-'} · {log.user_agent || '-'}
                </p>
              </div>
            </div>
            <span className="text-xs text-dark-400">
              {new Date(log.created_at).toLocaleString('zh-CN')}
            </span>
          </div>
        ))
      )}
    </div>
  )
}

function UserSkeleton() {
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

const mockLoginLogs: SystemLog[] = [
  {
    id: '1',
    user_id: '1',
    user_name: 'admin',
    action: 'login',
    module: 'auth',
    description: '用户登录',
    ip_address: '192.168.1.100',
    user_agent: 'Chrome 120.0 / macOS',
    status: 'success',
    created_at: '2024-01-15T10:30:00Z'
  },
  {
    id: '2',
    user_id: '1',
    user_name: 'admin',
    action: 'login',
    module: 'auth',
    description: '用户登录',
    ip_address: '192.168.1.100',
    user_agent: 'Chrome 120.0 / macOS',
    status: 'success',
    created_at: '2024-01-14T09:15:00Z'
  },
  {
    id: '3',
    user_id: '1',
    user_name: 'admin',
    action: 'login_failed',
    module: 'auth',
    description: '登录失败 - 密码错误',
    ip_address: '192.168.1.200',
    user_agent: 'Firefox 120.0 / Windows',
    status: 'failed',
    error_message: '密码错误',
    created_at: '2024-01-14T08:00:00Z'
  }
]

export default function UserList() {
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [pagination, setPagination] = useState<PaginationResult<User>>({
    list: [],
    total: 0,
    page: 1,
    pageSize: 10
  })
  const [roles, setRoles] = useState<Array<{ id: string; name: string; description: string; permissions: string[] }>>([])

  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingUser, setDeletingUser] = useState<User | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const [formModalOpen, setFormModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [formLoading, setFormLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [viewingUser, setViewingUser] = useState<User | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const [resettingUser, setResettingUser] = useState<User | null>(null)
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)

  const [toggleLoading, setToggleLoading] = useState<string | null>(null)

  const [roleFilter, setRoleFilter] = useState<string>('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [searchKeyword, setSearchKeyword] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors }
  } = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      username: '',
      real_name: '',
      role: 'worker',
      email: '',
      phone: '',
      password: '',
      status: 'active'
    }
  })

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPassword,
    watch: watchPassword,
    formState: { errors: passwordErrors }
  } = useForm<PasswordResetData>({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: {
      new_password: '',
      confirm_password: ''
    }
  })

  const newPasswordValue = watchPassword('new_password')

  const fetchUsers = useCallback(async (params?: UserQueryParams) => {
    setLoading(true)
    try {
      const response = await getUsers(params)
      if (response.success && response.data) {
        setUsers(response.data)
        setPagination({
          list: response.data,
          total: response.total ?? response.data.length,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10
        })
      }
    } catch (error) {
      console.error('获取用户列表失败:', error)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchRoles = useCallback(async () => {
    try {
      const response = await getRoles()
      if (response.success && response.data) {
        setRoles(response.data)
      }
    } catch (error) {
      console.error('获取角色列表失败:', error)
    }
  }, [])

  useEffect(() => {
    fetchUsers({ page: 1, pageSize: 10 })
    fetchRoles()
  }, [fetchUsers, fetchRoles])

  const stats = useMemo(() => {
    return {
      total: users.length,
      online: users.filter((u) => u.status === 'active').length,
      admin: users.filter((u) => u.role === 'admin').length,
      regular: users.filter((u) => u.role !== 'admin').length
    }
  }, [users])

  const handlePageChange = (params: PaginationParams) => {
    fetchUsers({
      page: params.page,
      pageSize: params.pageSize,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleSearch = (keyword: string) => {
    setSearchKeyword(keyword)
    fetchUsers({
      page: 1,
      pageSize: 10,
      role: roleFilter || undefined,
      status: statusFilter || undefined,
      keyword: keyword || undefined
    })
  }

  const handleRoleFilterChange = (value: string) => {
    setRoleFilter(value)
    fetchUsers({
      page: 1,
      pageSize: 10,
      role: value || undefined,
      status: statusFilter || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleStatusFilterChange = (value: string) => {
    setStatusFilter(value)
    fetchUsers({
      page: 1,
      pageSize: 10,
      role: roleFilter || undefined,
      status: value || undefined,
      keyword: searchKeyword || undefined
    })
  }

  const handleClearFilters = () => {
    setRoleFilter('')
    setStatusFilter('')
    setSearchKeyword('')
    fetchUsers({ page: 1, pageSize: 10 })
  }

  const handleView = async (record: User) => {
    setDetailLoading(true)
    setFormError(null)
    try {
      const response = await getUser(record.id)
      if (response.success && response.data) {
        setViewingUser(response.data)
        setDetailModalOpen(true)
      } else {
        setFormError(response.error || '获取用户详情失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取用户详情失败')
    } finally {
      setDetailLoading(false)
    }
  }

  const handleEdit = async (record: User) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const response = await getUser(record.id)
      if (response.success && response.data) {
        const data = response.data
        setEditingUser(data)
        reset({
          username: data.username,
          real_name: data.real_name,
          role: data.role as (typeof roleOptions)[number]['value'],
          email: data.email || '',
          phone: data.phone || '',
          password: '',
          status: data.status as (typeof statusOptions)[number]['value']
        })
        setFormModalOpen(true)
      } else {
        setFormError(response.error || '获取用户数据失败')
      }
    } catch (error) {
      setFormError(error instanceof Error ? error.message : '获取用户数据失败')
    } finally {
      setFormLoading(false)
    }
  }

  const handleAdd = () => {
    setEditingUser(null)
    reset({
      username: '',
      real_name: '',
      role: 'worker',
      email: '',
      phone: '',
      password: '',
      status: 'active'
    })
    setFormError(null)
    setFormModalOpen(true)
  }

  const handleResetPassword = (record: User) => {
    setResettingUser(record)
    resetPassword({
      new_password: '',
      confirm_password: ''
    })
    setPasswordError(null)
    setPasswordModalOpen(true)
  }

  const handleToggleStatus = async (record: User) => {
    setToggleLoading(record.id)
    try {
      const newStatus = record.status === 'active' ? 'inactive' : 'active'
      const response = await updateUser(record.id, { status: newStatus })
      if (response.success) {
        fetchUsers({
          page: pagination.page,
          pageSize: pagination.pageSize,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('更新用户状态失败:', error)
    } finally {
      setToggleLoading(null)
    }
  }

  const handleDeleteClick = (record: User) => {
    setDeletingUser(record)
    setDeleteModalOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingUser) return

    setDeleteLoading(true)
    try {
      const response = await deleteUser(deletingUser.id)
      if (response.success) {
        setDeleteModalOpen(false)
        setDeletingUser(null)
        fetchUsers({
          page: pagination.page,
          pageSize: pagination.pageSize,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          keyword: searchKeyword || undefined
        })
      }
    } catch (error) {
      console.error('删除用户失败:', error)
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleDeleteCancel = () => {
    setDeleteModalOpen(false)
    setDeletingUser(null)
  }

  const onSubmit = async (data: UserFormData) => {
    setFormLoading(true)
    setFormError(null)
    try {
      const submitData = {
        username: data.username,
        real_name: data.real_name,
        role: data.role,
        email: data.email || undefined,
        phone: data.phone || undefined,
        status: data.status,
        ...(data.password && !editingUser ? { password: data.password } : {})
      }

      let response
      if (editingUser) {
        response = await updateUser(editingUser.id, submitData)
      } else {
        response = await createUser(submitData as Omit<User, 'id' | 'created_at'> & { password: string })
      }

      if (response.success && response.data) {
        setFormModalOpen(false)
        setEditingUser(null)
        fetchUsers({
          page: pagination.page,
          pageSize: pagination.pageSize,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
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

  const onPasswordSubmit = async (data: PasswordResetData) => {
    if (!resettingUser) return

    setPasswordLoading(true)
    setPasswordError(null)
    try {
      const response = await resetUserPassword(resettingUser.id, {
        new_password: data.new_password
      })

      if (response.success) {
        setPasswordModalOpen(false)
        setResettingUser(null)
      } else {
        setPasswordError(response.error || '重置密码失败')
      }
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : '重置密码失败')
    } finally {
      setPasswordLoading(false)
    }
  }

  const columns: Column<User>[] = [
    {
      key: 'id',
      title: '用户ID',
      dataIndex: 'id' as keyof User,
      sortable: true,
      width: 100,
      render: (value) => <span className="font-mono text-xs text-dark-400">{String(value).slice(0, 8)}</span>
    },
    {
      key: 'username',
      title: '用户名',
      dataIndex: 'username' as keyof User,
      sortable: true,
      width: 120
    },
    {
      key: 'real_name',
      title: '姓名',
      dataIndex: 'real_name' as keyof User,
      sortable: true,
      width: 100
    },
    {
      key: 'role',
      title: '角色',
      dataIndex: 'role' as keyof User,
      sortable: true,
      width: 120,
      render: (value) => {
        const role = value as string
        const config = roleMap[role] || { type: 'info' as const, text: role }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    },
    {
      key: 'email',
      title: '邮箱',
      dataIndex: 'email' as keyof User,
      sortable: true,
      width: 180,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'phone',
      title: '电话',
      dataIndex: 'phone' as keyof User,
      sortable: true,
      width: 120,
      render: (value) => <span>{String(value || '-')}</span>
    },
    {
      key: 'status',
      title: '状态',
      dataIndex: 'status' as keyof User,
      sortable: true,
      width: 80,
      align: 'center',
      render: (value) => {
        const status = value as string
        const config = statusMap[status] || { type: 'info' as const, text: status }
        return <StatusBadge type={config.type} text={config.text} dot />
      }
    },
    {
      key: 'last_login_at',
      title: '最后登录',
      dataIndex: 'last_login_at' as keyof User,
      sortable: true,
      width: 160,
      render: (value) => (
        <span className="text-xs text-dark-400">
          {value ? new Date(String(value)).toLocaleString('zh-CN') : '-'}
        </span>
      )
    },
    {
      key: 'created_at',
      title: '创建时间',
      dataIndex: 'created_at' as keyof User,
      sortable: true,
      width: 160,
      render: (value) => (
        <span className="text-xs text-dark-400">
          {new Date(String(value)).toLocaleString('zh-CN')}
        </span>
      )
    }
  ]

  const actions: Action<User>[] = [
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
      key: 'resetPassword',
      label: '重置密码',
      icon: <KeyRound className="w-3.5 h-3.5" />,
      onClick: handleResetPassword
    },
    {
      key: 'disable',
      label: '禁用',
      icon: toggleLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />,
      onClick: handleToggleStatus,
      hidden: (record) => record.status !== 'active',
      danger: true
    },
    {
      key: 'enable',
      label: '启用',
      icon: toggleLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />,
      onClick: handleToggleStatus,
      hidden: (record) => record.status !== 'inactive'
    },
    {
      key: 'delete',
      label: '删除',
      icon: <Trash2 className="w-3.5 h-3.5" />,
      onClick: handleDeleteClick,
      danger: true
    }
  ]

  const hasActiveFilters = roleFilter || statusFilter || searchKeyword

  if (loading && users.length === 0) {
    return <UserSkeleton />
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-dark-100">用户管理</h1>
        <button
          type="button"
          className="btn-primary flex items-center gap-2"
          onClick={handleAdd}
        >
          <Plus className="w-4 h-4" />
          新增用户
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="用户总数"
          value={stats.total}
          icon={<Users className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-primary-500 to-primary-700"
          unit="人"
        />
        <StatsCard
          title="在线用户"
          value={stats.online}
          icon={<UserCheck className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-green-500 to-green-700"
          unit="人"
        />
        <StatsCard
          title="管理员"
          value={stats.admin}
          icon={<Shield className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-danger-500 to-danger-700"
          unit="人"
        />
        <StatsCard
          title="普通用户"
          value={stats.regular}
          icon={<UserIcon className="w-6 h-6" />}
          gradient="bg-gradient-to-br from-secondary-500 to-secondary-700"
          unit="人"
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
                placeholder="搜索用户名、姓名、邮箱..."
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
                  {(roleFilter ? 1 : 0) + (statusFilter ? 1 : 0)}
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
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 名用户
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-dark-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">角色</label>
              <select
                value={roleFilter}
                onChange={(e) => handleRoleFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部角色</option>
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-dark-300 mb-2">状态</label>
              <select
                value={statusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value)}
                className="select-field w-full"
              >
                <option value="">全部状态</option>
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <DataTable<User>
        columns={columns}
        data={users}
        loading={loading}
        pagination={pagination}
        onPageChange={handlePageChange}
        rowKey="id"
        actions={actions}
        searchable={false}
        emptyText="暂无用户数据"
        stripe
        bordered
      />

      <Modal
        open={formModalOpen}
        title={editingUser ? '编辑用户' : '新增用户'}
        onClose={() => setFormModalOpen(false)}
        onConfirm={handleSubmit(onSubmit)}
        confirmText={formLoading ? '保存中...' : '保存'}
        cancelText="取消"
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
        {formLoading && !editingUser ? (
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
                  <UserIcon className="w-4 h-4 text-primary-400" />
                  用户名 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入用户名"
                  className={cn(
                    'input-field pl-10',
                    errors.username && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('username')}
                  disabled={!!editingUser}
                />
                {errors.username && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.username.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <UserIcon className="w-4 h-4 text-primary-400" />
                  姓名 <span className="text-danger-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="请输入姓名"
                  className={cn(
                    'input-field pl-10',
                    errors.real_name && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('real_name')}
                />
                {errors.real_name && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.real_name.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-primary-400" />
                  角色 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.role && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('role')}
                >
                  {roleOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.role && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.role.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-primary-400" />
                  邮箱
                </label>
                <input
                  type="email"
                  placeholder="请输入邮箱"
                  className={cn(
                    'input-field pl-10',
                    errors.email && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('email')}
                />
                {errors.email && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-primary-400" />
                  电话
                </label>
                <input
                  type="tel"
                  placeholder="请输入电话"
                  className={cn(
                    'input-field pl-10',
                    errors.phone && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('phone')}
                />
                {errors.phone && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.phone.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-primary-400" />
                  状态 <span className="text-danger-400">*</span>
                </label>
                <select
                  className={cn(
                    'select-field',
                    errors.status && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                  )}
                  {...register('status')}
                >
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.status && (
                  <p className="text-xs text-danger-400 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    {errors.status.message}
                  </p>
                )}
              </div>

              {!editingUser && (
                <div className="sm:col-span-2 space-y-2">
                  <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
                    <Lock className="w-4 h-4 text-primary-400" />
                    密码 <span className="text-danger-400">*</span>
                  </label>
                  <input
                    type="password"
                    placeholder="请输入密码（至少8位，包含大小写字母、数字和特殊字符）"
                    className={cn(
                      'input-field pl-10',
                      errors.password && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
                    )}
                    {...register('password')}
                  />
                  <PasswordStrengthIndicator password={watch('password') || ''} />
                  {errors.password && (
                    <p className="text-xs text-danger-400 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {errors.password.message}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={detailModalOpen}
        title="用户详情"
        onClose={() => setDetailModalOpen(false)}
        showConfirm={false}
        cancelText="关闭"
        width="xl"
      >
        {detailLoading ? (
          <Loading size="md" text="加载中..." />
        ) : viewingUser ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
                <UserIcon className="w-8 h-8 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-semibold text-dark-100">{viewingUser.real_name}</h3>
                <div className="flex items-center gap-2 mt-1">
                  <StatusBadge
                    type={statusMap[viewingUser.status]?.type || 'info'}
                    text={statusMap[viewingUser.status]?.text || viewingUser.status}
                    dot
                  />
                  <StatusBadge
                    type={roleMap[viewingUser.role]?.type || 'info'}
                    text={roleMap[viewingUser.role]?.text || viewingUser.role}
                    dot
                  />
                </div>
                <p className="text-sm text-dark-400 mt-1">@{viewingUser.username}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">用户ID</p>
                <p className="text-dark-100 font-medium font-mono text-sm">{viewingUser.id}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">邮箱</p>
                <p className="text-dark-100 font-medium">{viewingUser.email || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">电话</p>
                <p className="text-dark-100 font-medium">{viewingUser.phone || '-'}</p>
              </div>
              <div className="glass-card p-4">
                <p className="text-sm text-dark-400 mb-1">最后登录</p>
                <p className="text-dark-100 font-medium">
                  {viewingUser.last_login_at
                    ? new Date(viewingUser.last_login_at).toLocaleString('zh-CN')
                    : '-'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-dark-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-primary-400" />
                权限列表
              </h4>
              <PermissionDisplay
                permissions={
                  viewingUser.permissions
                    ? JSON.parse(viewingUser.permissions)
                    : roles.find((r) => r.id === viewingUser.role)?.permissions || []
                }
              />
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-dark-200 flex items-center gap-2">
                <History className="w-4 h-4 text-primary-400" />
                最近登录记录
              </h4>
              <LoginHistory logs={mockLoginLogs} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-dark-400">
              <div>
                创建时间：{new Date(viewingUser.created_at).toLocaleString('zh-CN')}
              </div>
              <div>
                更新时间：{new Date(viewingUser.updated_at).toLocaleString('zh-CN')}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={passwordModalOpen}
        title="重置密码"
        onClose={() => setPasswordModalOpen(false)}
        onConfirm={handlePasswordSubmit(onPasswordSubmit)}
        confirmText={passwordLoading ? '重置中...' : '确认重置'}
        cancelText="取消"
        width="md"
        footer={
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setPasswordModalOpen(false)}
              disabled={passwordLoading}
              className="btn-secondary"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handlePasswordSubmit(onPasswordSubmit)}
              disabled={passwordLoading}
              className="btn-primary flex items-center gap-2"
            >
              {passwordLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  重置中...
                </>
              ) : (
                <>
                  <KeyRound className="w-4 h-4" />
                  确认重置
                </>
              )}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {passwordError && (
            <div className="status-danger p-3 rounded-lg flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <div className="glass-card p-4 mb-4">
            <p className="text-sm text-dark-300">
              正在为用户 <span className="font-semibold text-primary-400">{resettingUser?.real_name}</span> 重置密码
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary-400" />
              新密码 <span className="text-danger-400">*</span>
            </label>
            <input
              type="password"
              placeholder="请输入新密码（至少8位，包含大小写字母、数字和特殊字符）"
              className={cn(
                'input-field pl-10',
                passwordErrors.new_password && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
              )}
              {...registerPassword('new_password')}
            />
            <PasswordStrengthIndicator password={newPasswordValue} />
            {passwordErrors.new_password && (
              <p className="text-xs text-danger-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {passwordErrors.new_password.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-dark-300 flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary-400" />
              确认新密码 <span className="text-danger-400">*</span>
            </label>
            <input
              type="password"
              placeholder="请再次输入新密码"
              className={cn(
                'input-field pl-10',
                passwordErrors.confirm_password && 'border-danger-500 focus:ring-danger-500/50 focus:border-danger-500'
              )}
              {...registerPassword('confirm_password')}
            />
            {passwordErrors.confirm_password && (
              <p className="text-xs text-danger-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {passwordErrors.confirm_password.message}
              </p>
            )}
          </div>
        </div>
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
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-danger-500/20 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5 text-danger-400" />
            </div>
            <div>
              <p className="text-dark-200">
                确定要删除用户 <span className="font-semibold text-primary-400">{deletingUser?.real_name}</span> 吗？
              </p>
              <p className="text-sm text-dark-400 mt-1">
                此操作不可恢复，删除后相关数据将被永久清除。
              </p>
            </div>
          </div>
        </div>
        {deleteLoading && <Loading size="sm" text="" className="py-2" />}
      </Modal>
    </div>
  )
}
