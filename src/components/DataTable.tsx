import React, { forwardRef, ReactNode, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  MoreHorizontal
} from 'lucide-react'
import { cn } from '../lib/utils'
import type { PaginationParams, PaginationResult } from '../types'

interface Column<T> {
  key: keyof T | string
  title: string
  dataIndex?: keyof T
  render?: (value: T[keyof T] | undefined, record: T, index: number) => ReactNode
  sortable?: boolean
  width?: string | number
  align?: 'left' | 'center' | 'right'
  fixed?: 'left' | 'right'
  ellipsis?: boolean
}

interface Action<T> {
  key: string
  label: string
  icon?: ReactNode
  onClick: (record: T) => void
  danger?: boolean
  hidden?: (record: T) => boolean
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  loading?: boolean
  pagination?: PaginationResult<T> | false
  onPageChange?: (params: PaginationParams) => void
  rowKey?: keyof T | ((record: T) => string)
  selectable?: boolean
  selectedRowKeys?: string[]
  onSelectionChange?: (keys: string[], records: T[]) => void
  actions?: Action<T>[]
  searchable?: boolean
  searchPlaceholder?: string
  onSearch?: (keyword: string) => void
  emptyText?: string
  className?: string
  onRowClick?: (record: T, index: number) => void
  onRowClassName?: (record: T, index: number) => string
  stripe?: boolean
  bordered?: boolean
}

function DataTableInner<T extends Record<string, unknown>>(
  props: DataTableProps<T>,
  ref: React.ForwardedRef<HTMLDivElement>
) {
  const {
    columns,
    data,
    loading = false,
    pagination,
    onPageChange,
    rowKey = 'id',
    selectable = false,
    selectedRowKeys = [],
    onSelectionChange,
    actions,
    searchable = false,
    searchPlaceholder = '搜索...',
    onSearch,
    emptyText = '暂无数据',
    className,
    onRowClick,
    onRowClassName,
    stripe = true,
    bordered = false
  } = props

  const [sortKey, setSortKey] = useState<string | null>(null)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc' | null>(null)
  const [searchKeyword, setSearchKeyword] = useState('')
  const [currentPage, setCurrentPage] = useState(pagination !== false && pagination ? pagination.page : 1)
  const [pageSize, setPageSize] = useState(pagination !== false && pagination ? pagination.pageSize : 10)

  const getRowKey = (record: T, index: number): string => {
    if (typeof rowKey === 'function') {
      return rowKey(record)
    }
    return String(record[rowKey] ?? index)
  }

  const sortedData = useMemo(() => {
    if (!sortKey || !sortOrder) return data
    return [...data].sort((a, b) => {
      const aVal = a[sortKey as keyof T]
      const bVal = b[sortKey as keyof T]
      if (aVal === undefined || aVal === null) return 1
      if (bVal === undefined || bVal === null) return -1
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortOrder === 'asc' ? aVal - bVal : bVal - aVal
      }
      const aStr = String(aVal)
      const bStr = String(bVal)
      return sortOrder === 'asc' ? aStr.localeCompare(bStr) : bStr.localeCompare(aStr)
    })
  }, [data, sortKey, sortOrder])

  const handleSort = (key: string) => {
    if (sortKey === key) {
      if (sortOrder === 'asc') {
        setSortOrder('desc')
      } else if (sortOrder === 'desc') {
        setSortKey(null)
        setSortOrder(null)
      }
    } else {
      setSortKey(key)
      setSortOrder('asc')
    }
  }

  const handleSelectAll = () => {
    if (selectedRowKeys.length === data.length) {
      onSelectionChange?.([], [])
    } else {
      const keys = data.map((record, index) => getRowKey(record, index))
      onSelectionChange?.(keys, data)
    }
  }

  const handleSelectRow = (record: T, index: number) => {
    const key = getRowKey(record, index)
    const isSelected = selectedRowKeys.includes(key)
    let newKeys: string[]
    let newRecords: T[]
    if (isSelected) {
      newKeys = selectedRowKeys.filter(k => k !== key)
      newRecords = data.filter((r, i) => selectedRowKeys.includes(getRowKey(r, i)) && getRowKey(r, i) !== key)
    } else {
      newKeys = [...selectedRowKeys, key]
      newRecords = [...data.filter((r, i) => selectedRowKeys.includes(getRowKey(r, i))), record]
    }
    onSelectionChange?.(newKeys, newRecords)
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    onPageChange?.({ page, pageSize, sortBy: sortKey || undefined, sortOrder: sortOrder || undefined })
  }

  const handlePageSizeChange = (size: number) => {
    setPageSize(size)
    setCurrentPage(1)
    onPageChange?.({ page: 1, pageSize: size, sortBy: sortKey || undefined, sortOrder: sortOrder || undefined })
  }

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setSearchKeyword(value)
    onSearch?.(value)
  }

  const renderCell = (column: Column<T>, record: T, index: number): ReactNode => {
    if (column.render) {
      const value = column.dataIndex ? record[column.dataIndex] : undefined
      return column.render(value, record, index)
    }
    if (column.dataIndex) {
      const value = record[column.dataIndex]
      if (value === null || value === undefined) return '-'
      return String(value)
    }
    return '-'
  }

  const totalPages = pagination ? Math.ceil(pagination.total / pageSize) : 1

  const alignClasses = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right'
  }

  return (
    <div
      ref={ref}
      className={cn(
        'glass-card overflow-hidden animate-fade-in',
        className
      )}
    >
      {searchable && (
        <div className="p-4 border-b border-dark-700">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-dark-400" />
            <input
              type="text"
              value={searchKeyword}
              onChange={handleSearch}
              placeholder={searchPlaceholder}
              className="input-field pl-9"
              aria-label="搜索"
            />
          </div>
        </div>
      )}

      <div className="overflow-x-auto scrollbar-thin">
        <table
          className={cn(
            'w-full',
            bordered && 'border-collapse'
          )}
          role="grid"
        >
          <thead>
            <tr className="bg-dark-800/50">
              {selectable && (
                <th className="table-header w-10">
                  <input
                    type="checkbox"
                    checked={selectedRowKeys.length === data.length && data.length > 0}
                    onChange={handleSelectAll}
                    className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-600 focus:ring-primary-500"
                    aria-label="全选"
                  />
                </th>
              )}
              {columns.map((column, index) => (
                <th
                  key={String(column.key)}
                  className={cn(
                    'table-header',
                    alignClasses[column.align || 'left'],
                    column.sortable && 'cursor-pointer select-none',
                    bordered && 'border border-dark-700'
                  )}
                  style={{ width: column.width }}
                  onClick={() => column.sortable && handleSort(String(column.key))}
                  scope="col"
                  aria-sort={sortKey === column.key ? (sortOrder === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <div className={cn(
                    'flex items-center gap-1',
                    column.align === 'center' && 'justify-center',
                    column.align === 'right' && 'justify-end'
                  )}>
                    <span>{column.title}</span>
                    {column.sortable && (
                      <span className="text-dark-400">
                        {sortKey === column.key && sortOrder === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-primary-400" />
                        ) : sortKey === column.key && sortOrder === 'desc' ? (
                          <ArrowDown className="w-3.5 h-3.5 text-primary-400" />
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </th>
              ))}
              {actions && actions.length > 0 && (
                <th className="table-header text-right">操作</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0) + (actions ? 1 : 0)}
                  className="table-cell text-center py-12"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                    <span className="text-dark-400">加载中...</span>
                  </div>
                </td>
              </tr>
            ) : sortedData.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0) + (actions ? 1 : 0)}
                  className="table-cell text-center py-12"
                >
                  <div className="text-dark-400">{emptyText}</div>
                </td>
              </tr>
            ) : (
              sortedData.map((record, index) => {
                const key = getRowKey(record, index)
                const isSelected = selectedRowKeys.includes(key)
                return (
                  <tr
                    key={key}
                    className={cn(
                      'transition-colors duration-150',
                      stripe && index % 2 === 0 ? 'bg-dark-800/30' : 'bg-transparent',
                      'hover:bg-dark-700/50',
                      onRowClick && 'cursor-pointer',
                      isSelected && 'bg-primary-900/20 hover:bg-primary-900/30',
                      bordered && 'border border-dark-700',
                      onRowClassName?.(record, index)
                    )}
                    onClick={() => onRowClick?.(record, index)}
                    aria-selected={isSelected}
                  >
                    {selectable && (
                      <td className="table-cell w-10" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleSelectRow(record, index)}
                          className="w-4 h-4 rounded border-dark-600 bg-dark-800 text-primary-600 focus:ring-primary-500"
                          aria-label={`选择第 ${index + 1} 行`}
                        />
                      </td>
                    )}
                    {columns.map(column => (
                      <td
                        key={String(column.key)}
                        className={cn(
                          'table-cell',
                          alignClasses[column.align || 'left'],
                          column.ellipsis && 'max-w-xs truncate',
                          bordered && 'border border-dark-700'
                        )}
                        title={column.ellipsis ? String(renderCell(column, record, index)) : undefined}
                      >
                        {renderCell(column, record, index)}
                      </td>
                    ))}
                    {actions && actions.length > 0 && (
                      <td className="table-cell text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          {actions.slice(0, 2).map(action => (
                            !action.hidden?.(record) && (
                              <button
                                key={action.key}
                                onClick={() => action.onClick(record)}
                                className={cn(
                                  'px-2 py-1 text-xs rounded transition-colors',
                                  action.danger
                                    ? 'text-danger-400 hover:bg-danger-500/20'
                                    : 'text-primary-400 hover:bg-primary-500/20'
                                )}
                              >
                                <div className="flex items-center gap-1">
                                  {action.icon}
                                  <span>{action.label}</span>
                                </div>
                              </button>
                            )
                          ))}
                          {actions.length > 2 && (
                            <div className="relative group">
                              <button
                                className="p-1 text-dark-400 hover:text-dark-200 rounded hover:bg-dark-700 transition-colors"
                                aria-label="更多操作"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>
                              <div className="absolute right-0 top-full mt-1 bg-dark-800 border border-dark-700 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10 min-w-[120px]">
                                {actions.slice(2).map(action => (
                                  !action.hidden?.(record) && (
                                    <button
                                      key={action.key}
                                      onClick={() => action.onClick(record)}
                                      className={cn(
                                        'w-full px-3 py-2 text-left text-sm transition-colors first:rounded-t-lg last:rounded-b-lg',
                                        action.danger
                                          ? 'text-danger-400 hover:bg-danger-500/20'
                                          : 'text-dark-200 hover:bg-dark-700'
                                      )}
                                    >
                                      <div className="flex items-center gap-2">
                                        {action.icon}
                                        <span>{action.label}</span>
                                      </div>
                                    </button>
                                  )
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {pagination && (
        <div className="px-4 py-3 border-t border-dark-700 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-sm text-dark-400">
            共 <span className="text-dark-200 font-medium">{pagination.total}</span> 条，
            第 <span className="text-dark-200 font-medium">{currentPage}</span> / <span className="text-dark-200 font-medium">{totalPages}</span> 页
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              onChange={e => handlePageSizeChange(Number(e.target.value))}
              className="select-field w-auto py-1.5 text-sm"
              aria-label="每页条数"
            >
              {[10, 20, 50, 100].map(size => (
                <option key={size} value={size}>{size} 条/页</option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <button
                onClick={() => handlePageChange(1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="首页"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="上一页"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1 px-2">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let page: number
                  if (totalPages <= 5) {
                    page = i + 1
                  } else if (currentPage <= 3) {
                    page = i + 1
                  } else if (currentPage >= totalPages - 2) {
                    page = totalPages - 4 + i
                  } else {
                    page = currentPage - 2 + i
                  }
                  return (
                    <button
                      key={page}
                      onClick={() => handlePageChange(page)}
                      className={cn(
                        'min-w-[32px] h-8 px-2 rounded-lg text-sm font-medium transition-colors',
                        currentPage === page
                          ? 'bg-primary-600 text-white'
                          : 'text-dark-400 hover:text-dark-200 hover:bg-dark-700'
                      )}
                      aria-current={currentPage === page ? 'page' : undefined}
                    >
                      {page}
                    </button>
                  )
                })}
              </div>
              <button
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="下一页"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => handlePageChange(totalPages)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg text-dark-400 hover:text-dark-200 hover:bg-dark-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                aria-label="末页"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {selectable && selectedRowKeys.length > 0 && (
        <div className="px-4 py-2 border-t border-dark-700 bg-dark-800/50 flex items-center justify-between">
          <span className="text-sm text-dark-300">
            已选择 <span className="text-primary-400 font-medium">{selectedRowKeys.length}</span> 项
          </span>
          <button
            onClick={() => onSelectionChange?.([], [])}
            className="text-sm text-danger-400 hover:text-danger-300 transition-colors"
          >
            清除选择
          </button>
        </div>
      )}
    </div>
  )
}

const DataTable = forwardRef(DataTableInner) as unknown as {
  <T extends Record<string, unknown>>(
    props: DataTableProps<T> & { ref?: React.ForwardedRef<HTMLDivElement> }
  ): React.ReactElement
  displayName: string
}

;(DataTable as React.ForwardRefExoticComponent<unknown>).displayName = 'DataTable'

export type { Column, Action, DataTableProps }
export default DataTable
