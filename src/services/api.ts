import type {
  User,
  Field,
  SoilData,
  Crop,
  GrowthModel,
  IrrigationPlan,
  Machinery,
  MachineryTelemetry,
  MaintenanceOrder,
  MaintenanceTeam,
  InventoryItem,
  InventoryAlert,
  InventoryTransaction,
  Picker,
  Product,
  Equipment,
  SalesOrder,
  Shipment,
  QualityInspection,
  DefectItem,
  WeatherForecast,
  ApiResponse,
  PaginationParams,
  DateRangeParams,
  FieldQueryParams,
  IrrigationPlanQueryParams,
  TelemetryQueryParams,
  MaintenanceQueryParams,
  RoleType,
  FieldSummary,
  RealtimeTelemetry,
  LoginResponse,
  UpdateUserParams,
  ShiftSwapRequest,
  PickingPlan,
  PickerAssignment,
  ProductionSchedule,
  SystemConfig,
  ConfigHistory,
  SystemLog,
} from '../types'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001/api'

const TOKEN_KEY = 'auth_token'

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

function handleUnauthorized(): void {
  removeToken()
  window.location.href = '/login'
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = API_BASE_URL + endpoint
  const token = getToken()

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }

  if (token) {
    headers['Authorization'] = 'Bearer ' + token
  }

  const config: RequestInit = {
    ...options,
    headers,
  }

  try {
    const response = await fetch(url, config)

    if (response.status === 401) {
      handleUnauthorized()
      return {
        success: false,
        error: '登录已过期，请重新登录',
      }
    }

    const data: ApiResponse<T> = await response.json()
    return data
  } catch (error) {
    console.error('API请求错误 [' + endpoint + ']:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : '网络请求失败',
    }
  }
}

async function get<T>(endpoint: string, params?: Record<string, unknown>): Promise<ApiResponse<T>> {
  let queryString = ''
  if (params) {
    const searchParams = new URLSearchParams(params as Record<string, string>)
    queryString = '?' + searchParams.toString()
  }
  return request<T>(endpoint + queryString, { method: 'GET' })
}

async function post<T>(endpoint: string, data?: unknown): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'POST',
    body: data ? JSON.stringify(data) : undefined,
  })
}

async function put<T>(endpoint: string, data?: unknown): Promise<ApiResponse<T>> {
  return request<T>(endpoint, {
    method: 'PUT',
    body: data ? JSON.stringify(data) : undefined,
  })
}

async function del<T>(endpoint: string): Promise<ApiResponse<T>> {
  return request<T>(endpoint, { method: 'DELETE' })
}

export async function login(username: string, password: string): Promise<ApiResponse<LoginResponse>> {
  const response = await post<LoginResponse>('/auth/login', { username, password })
  if (response.success && response.data?.token) {
    setToken(response.data.token)
  }
  return response
}

export async function logout(): Promise<ApiResponse<void>> {
  const response = await post<void>('/auth/logout')
  removeToken()
  return response
}

export async function getCurrentUser(): Promise<ApiResponse<User>> {
  return get<User>('/auth/me')
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<ApiResponse<void>> {
  return post<void>('/auth/change-password', { oldPassword, newPassword })
}

export async function updateCurrentUser(data: UpdateUserParams): Promise<ApiResponse<User>> {
  return put<User>('/auth/me', data)
}

export async function getCrops(): Promise<ApiResponse<Crop[]>> {
  return get<Crop[]>('/common/crops')
}

export async function getCropGrowthModels(cropId: string): Promise<ApiResponse<GrowthModel[]>> {
  return get<GrowthModel[]>('/common/crops/' + cropId + '/growth-models')
}

export async function getFields(): Promise<ApiResponse<Field[]>> {
  return get<Field[]>('/common/fields')
}

export async function getActiveFields(): Promise<ApiResponse<Field[]>> {
  return get<Field[]>('/common/fields/active')
}

export async function getMachinery(): Promise<ApiResponse<Machinery[]>> {
  return get<Machinery[]>('/common/machinery')
}

export async function getAvailableMachinery(): Promise<ApiResponse<Machinery[]>> {
  return get<Machinery[]>('/common/machinery/available')
}

export async function getMaintenanceTeams(): Promise<ApiResponse<MaintenanceTeam[]>> {
  return get<MaintenanceTeam[]>('/common/maintenance-teams')
}

export async function getAvailablePickers(): Promise<ApiResponse<Picker[]>> {
  return get<Picker[]>('/common/pickers')
}

export interface PickerListParams extends PaginationParams {
  status?: string
  skill_level?: string
  keyword?: string
}

export async function getPickers(params?: PickerListParams): Promise<ApiResponse<Picker[]>> {
  return get<Picker[]>('/picking/pickers', params as unknown as Record<string, unknown>)
}

export async function getPicker(id: string): Promise<ApiResponse<Picker>> {
  return get<Picker>('/picking/pickers/' + id)
}

export async function createPicker(data: Omit<Picker, 'id' | 'created_at'>): Promise<ApiResponse<Picker>> {
  return post<Picker>('/picking/pickers', data)
}

export async function updatePicker(id: string, data: Partial<Omit<Picker, 'id' | 'created_at'>>): Promise<ApiResponse<Picker>> {
  return put<Picker>('/picking/pickers/' + id, data)
}

export async function deletePicker(id: string): Promise<ApiResponse<void>> {
  return del<void>('/picking/pickers/' + id)
}

export async function getCommonEquipment(): Promise<ApiResponse<Equipment[]>> {
  return get<Equipment[]>('/common/equipment')
}

export async function getCommonProducts(): Promise<ApiResponse<Product[]>> {
  return get<Product[]>('/common/products')
}

export async function getInventoryItems(): Promise<ApiResponse<InventoryItem[]>> {
  return get<InventoryItem[]>('/common/inventory/items')
}

export async function getInventoryTransactions(
  params?: PaginationParams & DateRangeParams & { type?: string; item_id?: string; keyword?: string }
): Promise<ApiResponse<InventoryTransaction[]>> {
  return get<InventoryTransaction[]>('/inventory/transactions', params as unknown as Record<string, unknown>)
}

export async function getAvailableInventoryItems(): Promise<ApiResponse<InventoryItem[]>> {
  return get<InventoryItem[]>('/common/inventory/available')
}

export interface InventoryItemListParams extends PaginationParams {
  category?: string
  status?: string
  keyword?: string
}

export async function getInventoryItemList(
  params?: InventoryItemListParams
): Promise<ApiResponse<InventoryItem[]>> {
  return get<InventoryItem[]>('/inventory', params as unknown as Record<string, unknown>)
}

export async function getInventoryItem(id: string): Promise<ApiResponse<InventoryItem>> {
  return get<InventoryItem>('/inventory/' + id)
}

export async function deleteInventoryItem(id: string): Promise<ApiResponse<void>> {
  return del<void>('/inventory/' + id)
}

export interface InventoryInboundParams {
  quantity: number
  reference_type?: string
  reference_id?: string
  remarks?: string
}

export async function inventoryInbound(
  id: string,
  data: InventoryInboundParams
): Promise<ApiResponse<InventoryItem>> {
  return post<InventoryItem>('/inventory/' + id + '/inbound', data)
}

export interface InventoryOutboundParams {
  quantity: number
  reference_type?: string
  reference_id?: string
  remarks?: string
}

export async function inventoryOutbound(
  id: string,
  data: InventoryOutboundParams
): Promise<ApiResponse<InventoryItem>> {
  return post<InventoryItem>('/inventory/' + id + '/outbound', data)
}

export async function createInventoryItem(data: Omit<InventoryItem, 'id' | 'available_quantity' | 'created_at' | 'updated_at'>): Promise<ApiResponse<InventoryItem>> {
  return post<InventoryItem>('/inventory/items', data)
}

export async function updateInventoryItem(id: string, data: Partial<Omit<InventoryItem, 'id' | 'created_at' | 'updated_at'>>): Promise<ApiResponse<InventoryItem>> {
  return put<InventoryItem>('/inventory/items/' + id, data)
}

export async function getUsersByRole(role: RoleType): Promise<ApiResponse<Pick<User, 'id' | 'username' | 'real_name' | 'role'>[]>> {
  return get<Pick<User, 'id' | 'username' | 'real_name' | 'role'>[]>('/common/users/by-role/' + role)
}

export async function getWeatherForecast(): Promise<ApiResponse<WeatherForecast[]>> {
  return get<WeatherForecast[]>('/common/dashboard/weather')
}

export async function getFieldsList(params?: FieldQueryParams): Promise<ApiResponse<Field[]>> {
  return get<Field[]>('/fields', params as unknown as Record<string, unknown>)
}

export async function getField(id: string): Promise<ApiResponse<Field>> {
  return get<Field>('/fields/' + id)
}

export async function createField(data: Omit<Field, 'id' | 'created_at' | 'updated_at'>): Promise<ApiResponse<Field>> {
  return post<Field>('/fields', data)
}

export async function updateField(id: string, data: Partial<Field>): Promise<ApiResponse<Field>> {
  return put<Field>('/fields/' + id, data)
}

export async function deleteField(id: string): Promise<ApiResponse<void>> {
  return del<void>('/fields/' + id)
}

export async function getFieldSoilData(
  id: string,
  params?: PaginationParams & DateRangeParams
): Promise<ApiResponse<SoilData[]>> {
  return get<SoilData[]>('/fields/' + id + '/soil-data', params as unknown as Record<string, unknown>)
}

export async function addSoilData(
  fieldId: string,
  data: Omit<SoilData, 'id' | 'field_id'>
): Promise<ApiResponse<SoilData>> {
  return post<SoilData>('/fields/' + fieldId + '/soil-data', data)
}

export async function getFieldSummary(): Promise<ApiResponse<FieldSummary>> {
  return get<FieldSummary>('/fields/summary')
}

export async function getIrrigationPlans(params?: IrrigationPlanQueryParams): Promise<ApiResponse<IrrigationPlan[]>> {
  return get<IrrigationPlan[]>('/irrigation', params as unknown as Record<string, unknown>)
}

export async function getIrrigationPlan(id: string): Promise<ApiResponse<IrrigationPlan>> {
  return get<IrrigationPlan>('/irrigation/' + id)
}

export async function createIrrigationPlan(
  data: Omit<IrrigationPlan, 'id' | 'generated_by' | 'created_at'> & { status?: string }
): Promise<ApiResponse<IrrigationPlan>> {
  return post<IrrigationPlan>('/irrigation', data)
}

export async function updateIrrigationPlan(
  id: string,
  data: Partial<Omit<IrrigationPlan, 'id' | 'created_at'>>
): Promise<ApiResponse<IrrigationPlan>> {
  return put<IrrigationPlan>('/irrigation/' + id, data)
}

export async function deleteIrrigationPlan(id: string): Promise<ApiResponse<void>> {
  return del<void>('/irrigation/' + id)
}

export async function approveIrrigationPlan(
  id: string,
  action: 'approve' | 'reject',
  comments?: string
): Promise<ApiResponse<IrrigationPlan>> {
  return post<IrrigationPlan>('/irrigation/' + id + '/approve', { action, comments })
}

export async function generateIrrigationPlans(): Promise<ApiResponse<IrrigationPlan[]>> {
  return post<IrrigationPlan[]>('/irrigation/generate')
}

export async function getPendingPlansCount(): Promise<ApiResponse<{ count: number }>> {
  return get<{ count: number }>('/irrigation/pending/count')
}

export async function getMachineryList(params?: PaginationParams & { type?: string; status?: string }): Promise<ApiResponse<Machinery[]>> {
  return get<Machinery[]>('/machinery', params as unknown as Record<string, unknown>)
}

export async function getMachineryDetail(id: string): Promise<ApiResponse<Machinery>> {
  return get<Machinery>('/machinery/' + id)
}

export async function createMachinery(
  data: Omit<Machinery, 'id' | 'created_at' | 'updated_at'>
): Promise<ApiResponse<Machinery>> {
  return post<Machinery>('/machinery', data)
}

export async function updateMachinery(
  id: string,
  data: Partial<Omit<Machinery, 'id' | 'created_at' | 'updated_at'>>
): Promise<ApiResponse<Machinery>> {
  return put<Machinery>('/machinery/' + id, data)
}

export async function deleteMachinery(id: string): Promise<ApiResponse<void>> {
  return del<void>('/machinery/' + id)
}

export async function getMachineryTelemetry(
  id: string,
  params?: TelemetryQueryParams
): Promise<ApiResponse<MachineryTelemetry[]>> {
  return get<MachineryTelemetry[]>('/machinery/' + id + '/telemetry', params as unknown as Record<string, unknown>)
}

export async function reportTelemetry(
  id: string,
  data: Omit<MachineryTelemetry, 'id' | 'machinery_id'>
): Promise<ApiResponse<{ telemetryId: string; maintenanceCreated: boolean }>> {
  return post<{ telemetryId: string; maintenanceCreated: boolean }>('/machinery/' + id + '/telemetry', data)
}

export async function getMachineryMaintenance(
  id: string,
  params?: MaintenanceQueryParams
): Promise<ApiResponse<MaintenanceOrder[]>> {
  return get<MaintenanceOrder[]>('/machinery/' + id + '/maintenance', params as unknown as Record<string, unknown>)
}

export async function createMaintenanceOrder(
  id: string,
  data: {
    type: string
    priority?: string
    description?: string
    assignee_team_id?: string
    assignee_team_name?: string
  }
): Promise<ApiResponse<MaintenanceOrder>> {
  return post<MaintenanceOrder>('/machinery/' + id + '/maintenance', data)
}

export async function getRealtimeTelemetry(): Promise<ApiResponse<RealtimeTelemetry[]>> {
  return get<RealtimeTelemetry[]>('/machinery/telemetry/realtime')
}

export interface DashboardOverview {
  totalFields: number
  totalArea: number
}

export interface DashboardPendingTasks {
  pendingIrrigationPlans: number
  pendingMaintenanceOrders: number
  inventoryAlerts: number
}

export interface DashboardMonthlyStats {
  production: number
  sales: number
  equipmentUtilization: number
}

export interface DashboardMachinery {
  online: number
  running: number
  total: number
}

export interface DashboardData {
  overview: DashboardOverview
  pendingTasks: DashboardPendingTasks
  monthlyStats: DashboardMonthlyStats
  machinery: DashboardMachinery
}

export interface DashboardStatsFull {
  total_fields: number
  total_area: number
  total_crops: number
  active_machinery: number
  total_inventory: number
  low_stock_alerts: number
  pending_irrigation: number
  pending_maintenance: number
  pending_picking: number
  pending_production: number
  pending_quality: number
  pending_shipment: number
  production: number
  output: number
  cost: number
  profit: number
  sales: number
  orders: number
  inspections: number
  pass_rate: number
  alerts: Array<{ type: string; message: string; level: string; created_at: string }>
  weather: Array<{ date: string; temp_max: number; temp_min: number; precipitation: number; humidity: number }>
  machinery_utilization: Array<{ machinery_id: string; machinery_name: string; utilization_rate: number; running_hours: number }>
  crop_yield_trend: Array<{ date: string; yield: number; area: number }>
  production_trend: Array<{ date: string; production: number; output: number }>
  sales_trend: Array<{ date: string; sales: number; orders: number }>
}

export async function getDashboardStats(): Promise<ApiResponse<DashboardData>> {
  return get<DashboardData>('/statistics/dashboard')
}

export async function getPendingMaintenanceCount(): Promise<ApiResponse<{ count: number }>> {
  return get<{ count: number }>('/machinery/maintenance/pending/count')
}

export async function getInventoryAlertsCount(): Promise<ApiResponse<{ count: number }>> {
  return get<{ count: number }>('/inventory/alerts/pending/count')
}

export interface TrendDataPoint {
  date: string
  value: number
}

export async function getAreaTrend(days: number = 7): Promise<ApiResponse<TrendDataPoint[]>> {
  return get<TrendDataPoint[]>('/statistics/trend/area', { days })
}

export async function getProductionTrend(days: number = 7): Promise<ApiResponse<TrendDataPoint[]>> {
  return get<TrendDataPoint[]>('/statistics/trend/production', { days })
}

export async function getSalesTrend(days: number = 7): Promise<ApiResponse<TrendDataPoint[]>> {
  return get<TrendDataPoint[]>('/statistics/trend/sales', { days })
}

export async function getEquipmentTrend(days: number = 7): Promise<ApiResponse<TrendDataPoint[]>> {
  return get<TrendDataPoint[]>('/statistics/trend/equipment', { days })
}

export async function getInventoryAlerts(
  params?: PaginationParams & { status?: string; level?: string }
): Promise<ApiResponse<InventoryAlert[]>> {
  return get<InventoryAlert[]>('/inventory/alerts', params as unknown as Record<string, unknown>)
}

export async function getInventoryAlertsStats(): Promise<ApiResponse<{ pending: number; critical: number; warning: number }>> {
  return get<{ pending: number; critical: number; warning: number }>('/inventory/alerts/count')
}

export async function resolveInventoryAlert(id: string): Promise<ApiResponse<InventoryAlert>> {
  return post<InventoryAlert>('/inventory/alerts/' + id + '/resolve')
}

export async function getMaintenanceOrders(
  params?: PaginationParams & { status?: string; priority?: string }
): Promise<ApiResponse<MaintenanceOrder[]>> {
  return get<MaintenanceOrder[]>('/machinery/maintenance', params as unknown as Record<string, unknown>)
}

export async function updateMaintenanceOrder(
  id: string,
  data: Partial<Omit<MaintenanceOrder, 'id' | 'created_at' | 'machinery_id' | 'machinery_name' | 'triggered_by'>>
): Promise<ApiResponse<MaintenanceOrder>> {
  return put<MaintenanceOrder>('/machinery/maintenance/' + id, data)
}

export async function getOverdueOrders(
  params?: PaginationParams
): Promise<ApiResponse<SalesOrder[]>> {
  return get<SalesOrder[]>('/sales/orders/overdue', params as unknown as Record<string, unknown>)
}

export async function resolveAlert(alertType: string, alertId: string): Promise<ApiResponse<void>> {
  switch (alertType) {
    case 'inventory':
      return post<void>('/inventory/alerts/' + alertId + '/resolve')
    case 'maintenance':
      return post<void>('/machinery/maintenance/' + alertId + '/resolve')
    default:
      return post<void>('/system/alerts/' + alertId + '/resolve')
  }
}

export interface ShiftSwapQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  requester_id?: string
  keyword?: string
}

export async function getShiftSwaps(
  params?: ShiftSwapQueryParams
): Promise<ApiResponse<ShiftSwapRequest[]>> {
  return get<ShiftSwapRequest[]>('/picking/shift-swaps', params as unknown as Record<string, unknown>)
}

export async function getShiftSwap(id: string): Promise<ApiResponse<ShiftSwapRequest>> {
  return get<ShiftSwapRequest>('/picking/shift-swaps/' + id)
}

export async function createShiftSwap(
  data: Omit<ShiftSwapRequest, 'id' | 'status' | 'requester_id' | 'requester_name' | 'created_at' | 'approver_id' | 'approver_name' | 'approval_comments' | 'approved_at'>
): Promise<ApiResponse<ShiftSwapRequest>> {
  return post<ShiftSwapRequest>('/picking/shift-swaps', data)
}

export async function approveShiftSwap(
  id: string,
  action: 'approve' | 'reject',
  comments?: string
): Promise<ApiResponse<ShiftSwapRequest>> {
  return post<ShiftSwapRequest>('/picking/shift-swaps/' + id + '/approve', { action, comments })
}

export async function cancelShiftSwap(id: string): Promise<ApiResponse<ShiftSwapRequest>> {
  return post<ShiftSwapRequest>('/picking/shift-swaps/' + id + '/cancel')
}

export async function getShiftSwapStats(): Promise<ApiResponse<{ pending: number; approved: number; rejected: number; this_week: number }>> {
  return get<{ pending: number; approved: number; rejected: number; this_week: number }>('/picking/shift-swaps/stats')
}

export interface PickingPlanQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  field_id?: string
  keyword?: string
}

export async function getPickingPlans(
  params?: PickingPlanQueryParams
): Promise<ApiResponse<PickingPlan[]>> {
  return get<PickingPlan[]>('/picking/plans', params as unknown as Record<string, unknown>)
}

export async function getPickingPlan(id: string): Promise<ApiResponse<PickingPlan>> {
  return get<PickingPlan>('/picking/plans/' + id)
}

export async function createPickingPlan(
  data: Omit<PickingPlan, 'id' | 'created_at'>
): Promise<ApiResponse<PickingPlan>> {
  return post<PickingPlan>('/picking/plans', data)
}

export async function updatePickingPlan(
  id: string,
  data: Partial<Omit<PickingPlan, 'id' | 'created_at'>>
): Promise<ApiResponse<PickingPlan>> {
  return put<PickingPlan>('/picking/plans/' + id, data)
}

export async function deletePickingPlan(id: string): Promise<ApiResponse<void>> {
  return del<void>('/picking/plans/' + id)
}

export async function generatePickingPlans(): Promise<ApiResponse<PickingPlan[]>> {
  return post<PickingPlan[]>('/picking/plans/generate')
}

export async function assignPickerToPlan(
  planId: string,
  data: {
    picker_id: string
    picker_name: string
    assigned_hours: number
    estimated_quantity?: number
  }
): Promise<ApiResponse<PickerAssignment>> {
  return post<PickerAssignment>('/picking/plans/' + planId + '/assign', data)
}

export async function getPickerAssignments(
  planId: string,
  params?: PaginationParams
): Promise<ApiResponse<PickerAssignment[]>> {
  return get<PickerAssignment[]>('/picking/plans/' + planId + '/assignments', params as unknown as Record<string, unknown>)
}

export interface ProductionScheduleQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  order_id?: string
  product_id?: string
  keyword?: string
}

export async function getProductionSchedules(
  params?: ProductionScheduleQueryParams
): Promise<ApiResponse<ProductionSchedule[]>> {
  return get<ProductionSchedule[]>('/production/schedules', params as unknown as Record<string, unknown>)
}

export async function getProductionSchedule(id: string): Promise<ApiResponse<ProductionSchedule>> {
  return get<ProductionSchedule>('/production/schedules/' + id)
}

export async function createProductionSchedule(
  data: Omit<ProductionSchedule, 'id' | 'created_at'>
): Promise<ApiResponse<ProductionSchedule>> {
  return post<ProductionSchedule>('/production/schedules', data)
}

export async function updateProductionSchedule(
  id: string,
  data: Partial<Omit<ProductionSchedule, 'id' | 'created_at'>>
): Promise<ApiResponse<ProductionSchedule>> {
  return put<ProductionSchedule>('/production/schedules/' + id, data)
}

export async function deleteProductionSchedule(id: string): Promise<ApiResponse<void>> {
  return del<void>('/production/schedules/' + id)
}

export async function generateProductionSchedules(
  data: { start_date: string; end_date: string }
): Promise<ApiResponse<ProductionSchedule[]>> {
  return post<ProductionSchedule[]>('/production/schedules/generate', data)
}

export async function approveProductionSchedule(
  id: string,
  data: { action: 'approve' | 'reject'; comments?: string }
): Promise<ApiResponse<ProductionSchedule>> {
  return post<ProductionSchedule>('/production/schedules/' + id + '/approve', data)
}

export async function startProduction(id: string): Promise<ApiResponse<ProductionSchedule>> {
  return post<ProductionSchedule>('/production/schedules/' + id + '/start')
}

export async function completeProduction(id: string): Promise<ApiResponse<ProductionSchedule>> {
  return post<ProductionSchedule>('/production/schedules/' + id + '/complete')
}

export interface EquipmentQueryParams extends PaginationParams {
  status?: string
  type?: string
  keyword?: string
}

export async function getEquipment(
  params?: EquipmentQueryParams
): Promise<ApiResponse<Equipment[]>> {
  return get<Equipment[]>('/production/equipment', params as unknown as Record<string, unknown>)
}

export async function createEquipment(
  data: Omit<Equipment, 'id' | 'created_at'>
): Promise<ApiResponse<Equipment>> {
  return post<Equipment>('/production/equipment', data)
}

export async function updateEquipment(
  id: string,
  data: Partial<Omit<Equipment, 'id' | 'created_at'>>
): Promise<ApiResponse<Equipment>> {
  return put<Equipment>('/production/equipment/' + id, data)
}

export interface ProductQueryParams extends PaginationParams {
  category?: string
  keyword?: string
}

export async function getProducts(
  params?: ProductQueryParams
): Promise<ApiResponse<Product[]>> {
  return get<Product[]>('/production/products', params as unknown as Record<string, unknown>)
}

export async function createProduct(
  data: Omit<Product, 'id' | 'created_at'>
): Promise<ApiResponse<Product>> {
  return post<Product>('/production/products', data)
}

export async function updateProduct(
  id: string,
  data: Partial<Omit<Product, 'id' | 'created_at'>>
): Promise<ApiResponse<Product>> {
  return put<Product>('/production/products/' + id, data)
}

export interface QualityInspectionQueryParams extends PaginationParams, DateRangeParams {
  type?: string
  overall_result?: string
  reference_no?: string
  keyword?: string
}

export async function getQualityInspections(
  params?: QualityInspectionQueryParams
): Promise<ApiResponse<QualityInspection[]>> {
  return get<QualityInspection[]>('/quality/inspections', params as unknown as Record<string, unknown>)
}

export async function getQualityInspection(id: string): Promise<ApiResponse<QualityInspection>> {
  return get<QualityInspection>('/quality/inspections/' + id)
}

export async function createQualityInspection(
  data: Omit<QualityInspection, 'id' | 'created_at'> & {
    defect_quantity?: number
    defect_description?: string
    defect_type?: string
    defect_severity?: string
  }
): Promise<ApiResponse<{ id: string; defect_id: string | null }>> {
  return post<{ id: string; defect_id: string | null }>('/quality/inspections', data)
}

export async function updateQualityInspection(
  id: string,
  data: Partial<Omit<QualityInspection, 'id' | 'created_at'>>
): Promise<ApiResponse<QualityInspection>> {
  return put<QualityInspection>('/quality/inspections/' + id, data)
}

export async function deleteQualityInspection(id: string): Promise<ApiResponse<void>> {
  return del<void>('/quality/inspections/' + id)
}

export interface DefectItemQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  severity?: string
  defect_type?: string
  keyword?: string
}

export async function getDefectItems(
  params?: DefectItemQueryParams
): Promise<ApiResponse<DefectItem[]>> {
  return get<DefectItem[]>('/quality/defects', params as unknown as Record<string, unknown>)
}

export async function getDefectItem(id: string): Promise<ApiResponse<DefectItem>> {
  return get<DefectItem>('/quality/defects/' + id)
}

export async function reInspectDefect(
  id: string,
  data: {
    inspection_items: string
    overall_result: string
    inspection_time: string
    inspector_id: string
    inspector_name: string
    remarks?: string
  }
): Promise<ApiResponse<DefectItem>> {
  return post<DefectItem>('/quality/defects/' + id + '/re-inspect', data)
}

export async function handleDefect(
  id: string,
  data: {
    handling_method: 'rework' | 'scrap' | 'sell_as_is' | 'return_to_supplier'
    handler_id: string
    handler_name: string
    remarks?: string
  }
): Promise<ApiResponse<DefectItem>> {
  return post<DefectItem>('/quality/defects/' + id + '/handle', data)
}

export async function getQualityStats(
  params?: { start_date?: string; end_date?: string }
): Promise<ApiResponse<{
  total_inspections: number
  pass_rate: number
  total_defects: number
  defect_rate: number
  pending_defects: number
  by_type: Array<{ defect_type: string; count: number; percentage: number }>
  by_severity: Array<{ severity: string; count: number; percentage: number }>
  trend: Array<{ date: string; inspections: number; defects: number; pass_rate: number }>
}>> {
  return get('/quality/statistics', params as unknown as Record<string, unknown>)
}

export interface SalesOrderQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  customer_name?: string
  keyword?: string
}

export async function getSalesOrders(
  params?: SalesOrderQueryParams
): Promise<ApiResponse<SalesOrder[]>> {
  return get<SalesOrder[]>('/sales/orders', params as unknown as Record<string, unknown>)
}

export async function getSalesOrder(id: string): Promise<ApiResponse<SalesOrder>> {
  return get<SalesOrder>('/sales/orders/' + id)
}

export async function createSalesOrder(
  data: Omit<SalesOrder, 'id' | 'created_at' | 'updated_at'>
): Promise<ApiResponse<SalesOrder>> {
  return post<SalesOrder>('/sales/orders', data)
}

export async function updateSalesOrder(
  id: string,
  data: Partial<Omit<SalesOrder, 'id' | 'created_at' | 'updated_at'>>
): Promise<ApiResponse<SalesOrder>> {
  return put<SalesOrder>('/sales/orders/' + id, data)
}

export async function deleteSalesOrder(id: string): Promise<ApiResponse<void>> {
  return del<void>('/sales/orders/' + id)
}

export async function getOrderShipments(orderId: string): Promise<ApiResponse<Shipment[]>> {
  return get<Shipment[]>('/sales/orders/' + orderId + '/shipments')
}

export async function createShipment(
  orderId: string,
  data: {
    shipment_no: string
    items: Array<{ product_id: string; product_name: string; quantity: number; unit: string }>
    shipping_method: string
    tracking_no?: string
    estimated_delivery?: string
    remarks?: string
  }
): Promise<ApiResponse<Shipment>> {
  return post<Shipment>('/sales/orders/' + orderId + '/shipments', data)
}

export interface ShipmentQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  order_id?: string
  keyword?: string
}

export async function getShipments(
  params?: ShipmentQueryParams
): Promise<ApiResponse<Shipment[]>> {
  return get<Shipment[]>('/sales/shipments', params as unknown as Record<string, unknown>)
}

export async function updateShipment(
  id: string,
  data: Partial<{
    shipping_method: string
    tracking_no?: string
    estimated_delivery?: string
    status?: string
    remarks?: string
  }>
): Promise<ApiResponse<Shipment>> {
  return put<Shipment>('/sales/shipments/' + id, data)
}

export async function deliverShipment(
  id: string,
  data: {
    actual_delivery: string
    received_by: string
    remarks?: string
  }
): Promise<ApiResponse<Shipment>> {
  return post<Shipment>('/sales/shipments/' + id + '/deliver', data)
}

export async function getSalesStats(
  params?: { start_date?: string; end_date?: string }
): Promise<ApiResponse<{
  total_orders: number
  total_sales: number
  avg_order_amount: number
  pending_orders: number
  shipped_orders: number
  delivered_orders: number
  overdue_orders: number
  by_status: Array<{ status: string; count: number; amount: number }>
  trend: Array<{ date: string; orders: number; sales: number }>
}>> {
  return get('/sales/statistics', params as unknown as Record<string, unknown>)
}

export interface StatsQueryParams {
  start_date?: string
  end_date?: string
  group_by?: 'day' | 'week' | 'month'
  field_id?: string
  crop_id?: string
  batch_no?: string
}

export async function getDashboardStatsFull(): Promise<ApiResponse<DashboardStatsFull>> {
  return get<DashboardStatsFull>('/statistics/dashboard')
}

export async function getFieldStats(
  params?: StatsQueryParams
): Promise<ApiResponse<Array<{
  field_id: string
  field_name: string
  area: number
  soil_fertility: string
  crop_name: string
  planting_date: string
  expected_yield: number
  actual_yield: number
  cost: number
  revenue: number
  profit: number
  yield_per_acre: number
  irrigation_count: number
  fertilizer_count: number
  growth_stage: string
}>>> {
  return get('/statistics/fields', params as unknown as Record<string, unknown>)
}

export async function getCropStats(
  params?: StatsQueryParams
): Promise<ApiResponse<Array<{
  crop_id: string
  crop_name: string
  total_area: number
  total_fields: number
  expected_yield: number
  actual_yield: number
  total_cost: number
  total_revenue: number
  total_profit: number
  avg_yield_per_acre: number
  by_field: Array<{ field_id: string; field_name: string; area: number; yield: number }>
  trend: Array<{ period: string; yield: number; area: number }>
}>>> {
  return get('/statistics/crops', params as unknown as Record<string, unknown>)
}

export async function getBatchStats(
  params?: StatsQueryParams
): Promise<ApiResponse<Array<{
  batch_no: string
  product_name: string
  field_name: string
  planting_date: string
  harvest_date: string
  expected_quantity: number
  actual_quantity: number
  processing_quantity: number
  finished_quantity: number
  total_cost: number
  unit_cost: number
  total_revenue: number
  profit: number
  quality_pass_rate: number
  production_cycle: number
  equipment_utilization: number
  timeline: Array<{ stage: string; start_date: string; end_date: string; duration: number }>
}>>> {
  return get('/statistics/batches', params as unknown as Record<string, unknown>)
}

export async function getEquipmentStats(
  params?: StatsQueryParams
): Promise<ApiResponse<Array<{
  equipment_id: string
  equipment_name: string
  equipment_type: string
  total_running_hours: number
  total_maintenance_count: number
  total_failure_count: number
  utilization_rate: number
  availability_rate: number
  mean_time_between_failures: number
  maintenance_cost: number
  by_month: Array<{ month: string; running_hours: number; maintenance_count: number; failure_count: number }>
  maintenance_records: Array<{ date: string; type: string; cost: number; duration: number }>
}>>> {
  return get('/statistics/equipment', params as unknown as Record<string, unknown>)
}

export async function getQualityStatsData(
  params?: StatsQueryParams
): Promise<ApiResponse<{
  total_inspections: number
  pass_rate: number
  total_defects: number
  defect_rate: number
  pending_defects: number
  by_type: Array<{ defect_type: string; count: number; percentage: number }>
  by_severity: Array<{ severity: string; count: number; percentage: number }>
  by_product: Array<{ product_name: string; inspections: number; pass_rate: number; defects: number }>
  trend: Array<{ date: string; inspections: number; defects: number; pass_rate: number }>
}>> {
  return get('/statistics/quality', params as unknown as Record<string, unknown>)
}

export async function getSalesStatsData(
  params?: StatsQueryParams
): Promise<ApiResponse<{
  total_orders: number
  total_sales: number
  avg_order_amount: number
  pending_orders: number
  shipped_orders: number
  delivered_orders: number
  overdue_orders: number
  by_product: Array<{ product_name: string; quantity: number; amount: number; orders: number }>
  by_customer: Array<{ customer_name: string; orders: number; amount: number }>
  by_status: Array<{ status: string; count: number; amount: number }>
  trend: Array<{ date: string; orders: number; sales: number }>
}>> {
  return get('/statistics/sales', params as unknown as Record<string, unknown>)
}

export async function getMonthlyReport(
  year: number,
  month: number
): Promise<ApiResponse<{
  report_period: string
  summary: {
    total_fields: number
    total_area: number
    total_production: number
    total_output: number
    total_sales: number
    total_cost: number
    total_profit: number
    yield_per_acre: number
    equipment_utilization: number
    quality_pass_rate: number
    order_fulfillment_rate: number
  }
  field_summary: Array<{ field_name: string; crop_name: string; area: number; yield: number; cost: number; revenue: number; profit: number }>
  crop_summary: Array<{ crop_name: string; area: number; yield: number; revenue: number; profit: number }>
  production_summary: Array<{ product_name: string; batch_count: number; input_quantity: number; output_quantity: number; pass_rate: number }>
  equipment_summary: Array<{ equipment_name: string; running_hours: number; utilization_rate: number; maintenance_count: number }>
  quality_summary: {
    total_inspections: number
    pass_rate: number
    defects_by_type: Array<{ type: string; count: number }>
  }
  sales_summary: {
    total_orders: number
    total_sales: number
    by_product: Array<{ product_name: string; quantity: number; amount: number }>
    by_customer: Array<{ customer_name: string; orders: number; amount: number }>
  }
  monthly_trend: Array<{
    date: string
    production: number
    output: number
    sales: number
    cost: number
    profit: number
  }>
  key_metrics_comparison: {
    current_month: { production: number; output: number; sales: number; profit: number }
    previous_month: { production: number; output: number; sales: number; profit: number }
    change_percentage: { production: number; output: number; sales: number; profit: number }
  }
  issues_and_recommendations: Array<{ type: string; issue: string; recommendation: string }>
}>> {
  return get('/statistics/report/monthly', { year, month } as unknown as Record<string, unknown>)
}

export interface UserQueryParams extends PaginationParams {
  role?: string
  status?: string
  keyword?: string
}

export async function getUsers(
  params?: UserQueryParams
): Promise<ApiResponse<User[]>> {
  return get<User[]>('/system/users', params as unknown as Record<string, unknown>)
}

export async function getUser(id: string): Promise<ApiResponse<User>> {
  return get<User>('/system/users/' + id)
}

export async function createUser(
  data: Omit<User, 'id' | 'created_at'> & { password: string }
): Promise<ApiResponse<User>> {
  return post<User>('/system/users', data)
}

export async function updateUser(
  id: string,
  data: Partial<Omit<User, 'id' | 'created_at'>>
): Promise<ApiResponse<User>> {
  return put<User>('/system/users/' + id, data)
}

export async function deleteUser(id: string): Promise<ApiResponse<void>> {
  return del<void>('/system/users/' + id)
}

export async function resetUserPassword(
  id: string,
  data: { new_password: string }
): Promise<ApiResponse<void>> {
  return post<void>('/system/users/' + id + '/reset-password', data)
}

export async function getRoles(): Promise<ApiResponse<Array<{ id: string; name: string; description: string; permissions: string[] }>>> {
  return get('/system/roles')
}

export interface ConfigQueryParams extends PaginationParams {
  category?: string
  data_type?: string
  keyword?: string
}

export async function getConfigs(
  params?: ConfigQueryParams
): Promise<ApiResponse<SystemConfig[]>> {
  return get<SystemConfig[]>('/system/configs', params as unknown as Record<string, unknown>)
}

export async function createConfig(
  data: Omit<SystemConfig, 'id' | 'created_at'>
): Promise<ApiResponse<SystemConfig>> {
  return post<SystemConfig>('/system/configs', data)
}

export async function updateConfig(
  key: string,
  data: Partial<Omit<SystemConfig, 'id' | 'key' | 'created_at'>>
): Promise<ApiResponse<SystemConfig>> {
  return put<SystemConfig>('/system/configs/' + key, data)
}

export async function deleteConfig(key: string): Promise<ApiResponse<void>> {
  return del<void>('/system/configs/' + key)
}

export interface LogQueryParams extends PaginationParams, DateRangeParams {
  module?: string
  action?: string
  user_id?: string
  status?: string
  keyword?: string
}

export async function getSystemLogs(
  params?: LogQueryParams
): Promise<ApiResponse<SystemLog[]>> {
  return get<SystemLog[]>('/system/logs', params as unknown as Record<string, unknown>)
}

export async function exportSystemLogs(
  params?: LogQueryParams
): Promise<ApiResponse<{ download_url: string; filename: string }>> {
  return post<{ download_url: string; filename: string }>('/system/logs/export', params as unknown as Record<string, unknown>)
}

export async function getSystemOverview(): Promise<ApiResponse<{
  total_users: number
  active_users: number
  total_configs: number
  total_logs_today: number
  error_logs_today: number
  system_status: string
  uptime: number
  storage_usage: number
  memory_usage: number
  cpu_usage: number
}>> {
  return get('/system/overview')
}

export { getToken, setToken, removeToken, handleUnauthorized }
