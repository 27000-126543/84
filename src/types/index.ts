/**
 * 用户信息接口
 */
export interface User {
  [key: string]: unknown;
  id: string;
  username: string;
  real_name: string;
  role: string;
  email?: string;
  phone?: string;
  avatar?: string;
  permissions?: string;
  status: string;
  created_at: string;
  updated_at: string;
  last_login_at?: string;
}

/**
 * 地块信息接口
 */
export interface Field {
  [key: string]: unknown;
  id: string;
  code: string;
  name: string;
  area: number;
  unit: string;
  soil_fertility: string;
  soil_type?: string;
  ph_value?: number;
  crop_id?: string;
  crop_name?: string;
  planting_date?: string;
  expected_harvest_date?: string;
  status: string;
  location_lat?: number;
  location_lng?: number;
  location_polygon?: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

/**
 * 土壤墒情数据接口
 */
export interface SoilData {
  id: string;
  field_id: string;
  moisture: number;
  temperature?: number;
  conductivity?: number;
  nitrogen?: number;
  phosphorus?: number;
  potassium?: number;
  measured_at: string;
}

/**
 * 作物信息接口
 */
export interface Crop {
  id: string;
  code: string;
  name: string;
  category?: string;
  growth_cycle_days?: number;
  water_requirement?: string;
  fertilizer_requirement?: string;
  optimal_temperature?: string;
  optimal_ph?: string;
  description?: string;
  created_at: string;
}

/**
 * 生长模型接口
 */
export interface GrowthModel {
  id: string;
  crop_id: string;
  stage_name: string;
  stage_order: number;
  days_from_planting?: number;
  water_needs_m3_per_mu?: number;
  nitrogen_needs_kg_per_mu?: number;
  phosphorus_needs_kg_per_mu?: number;
  potassium_needs_kg_per_mu?: number;
  description?: string;
}

/**
 * 灌溉施肥方案接口
 */
export interface IrrigationPlan {
  [key: string]: unknown;
  id: string;
  field_id: string;
  field_name: string;
  date: string;
  irrigation_amount: number;
  irrigation_start_time?: string;
  irrigation_end_time?: string;
  fertilizers?: string;
  weather_data?: string;
  soil_data?: string;
  growth_stage?: string;
  status: string;
  approver_id?: string;
  approver_name?: string;
  approval_comments?: string;
  approved_at?: string;
  generated_by: string;
  created_at: string;
  notes?: string;
}

/**
 * 农机信息接口
 */
export interface Machinery {
  [key: string]: unknown;
  id: string;
  code: string;
  name: string;
  type: string;
  model?: string;
  manufacturer?: string;
  purchase_date?: string;
  status: string;
  current_lat?: number;
  current_lng?: number;
  current_field_id?: string;
  running_hours: number;
  last_maintenance_hours: number;
  next_maintenance_hours?: number;
  maintenance_interval: number;
  current_params?: string;
  operator_id?: string;
  operator_name?: string;
  created_at: string;
  updated_at: string;
}

/**
 * 农机遥测数据接口
 */
export interface MachineryTelemetry {
  id: string;
  machinery_id: string;
  engine_temp?: number;
  fuel_level?: number;
  rpm?: number;
  speed?: number;
  direction?: number;
  lat?: number;
  lng?: number;
  is_running: number;
  timestamp: string;
}

/**
 * 维保工单接口
 */
export interface MaintenanceOrder {
  [key: string]: unknown;
  id: string;
  machinery_id: string;
  machinery_name: string;
  type: string;
  priority: string;
  description?: string;
  triggered_by: string;
  threshold_hours?: number;
  status: string;
  assignee_team_id?: string;
  assignee_team_name?: string;
  started_at?: string;
  completed_at?: string;
  result?: string;
  cost?: number;
  created_at: string;
}

/**
 * 维保班组接口
 */
export interface MaintenanceTeam {
  [key: string]: unknown;
  id: string;
  name: string;
  leader?: string;
  members?: string;
  skills?: string;
  status: string;
  created_at: string;
}

/**
 * 库存物料接口
 */
export interface InventoryItem {
  [key: string]: unknown;
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  safety_stock: number;
  location?: string;
  batch_no?: string;
  production_date?: string;
  expiry_date?: string;
  supplier?: string;
  status: string;
  last_inbound_at?: string;
  last_outbound_at?: string;
  created_at: string;
  updated_at: string;
}

/**
 * 库存预警接口
 */
export interface InventoryAlert {
  [key: string]: unknown;
  id: string;
  item_id: string;
  item_name: string;
  type: string;
  level: string;
  current_quantity: number;
  threshold: number;
  message?: string;
  status: string;
  created_at: string;
  resolved_at?: string;
}

/**
 * 出入库记录接口
 */
export interface InventoryTransaction {
  [key: string]: unknown;
  id: string;
  item_id: string;
  item_name: string;
  type: 'inbound' | 'outbound' | 'adjust';
  quantity: number;
  unit: string;
  before_quantity: number;
  after_quantity: number;
  reference_type?: string;
  reference_id?: string;
  operator_id: string;
  operator_name: string;
  remarks?: string;
  created_at: string;
}

/**
 * 采摘员接口
 */
export interface Picker {
  [key: string]: unknown;
  id: string;
  employee_no: string;
  name: string;
  skill_level: string;
  daily_work_hours_limit: number;
  efficiency: number;
  phone?: string;
  status: string;
  created_at: string;
}

/**
 * 采摘计划接口
 */
export interface PickingPlan {
  id: string;
  field_id: string;
  [key: string]: unknown;
  field_name: string;
  crop_id?: string;
  crop_name?: string;
  expected_quantity: number;
  unit: string;
  maturity_date?: string;
  urgent_level: number;
  order_id?: string;
  order_no?: string;
  status: string;
  scheduled_date: string;
  start_time?: string;
  estimated_duration?: number;
  actual_quantity?: number;
  completed_at?: string;
  created_at: string;
}

/**
 * 采摘员分配接口
 */
export interface PickerAssignment {
  [key: string]: unknown;
  id: string;
  plan_id: string;
  picker_id: string;
  picker_name: string;
  assigned_hours: number;
  estimated_quantity?: number;
  actual_quantity?: number;
  status: string;
  created_at: string;
}

/**
 * 调班申请接口
 */
export interface ShiftSwapRequest {
  [key: string]: unknown;
  id: string;
  requester_id: string;
  requester_name: string;
  target_date: string;
  original_shift: string;
  target_shift: string;
  reason?: string;
  status: string;
  approver_id?: string;
  approver_name?: string;
  approval_comments?: string;
  created_at: string;
  approved_at?: string;
}

/**
 * 产品信息接口
 */
export interface Product {
  [key: string]: unknown;
  id: string;
  code: string;
  name: string;
  category?: string;
  spec?: string;
  unit?: string;
  price?: number;
  raw_material_requirements?: string;
  process_flow?: string;
  quality_standard?: string;
  created_at: string;
}

/**
 * 加工设备接口
 */
export interface Equipment {
  [key: string]: unknown;
  id: string;
  code: string;
  name: string;
  type: string;
  model?: string;
  location?: string;
  status: string;
  daily_available_hours: number;
  created_at: string;
}

/**
 * 销售订单接口
 */
export interface SalesOrder {
  [key: string]: unknown;
  id: string;
  order_no: string;
  customer_id?: string;
  customer_name: string;
  items: string;
  total_amount: number;
  status: string;
  order_date: string;
  delivery_date: string;
  shipping_address?: string;
  contact_person?: string;
  contact_phone?: string;
  remarks?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

/**
 * 发货单接口
 */
export interface Shipment {
  [key: string]: unknown;
  id: string;
  shipment_no: string;
  order_id: string;
  order_no: string;
  items: string;
  total_quantity: number;
  status: string;
  shipping_method?: string;
  tracking_no?: string;
  estimated_delivery_date?: string;
  actual_delivery_date?: string;
  driver_name?: string;
  driver_phone?: string;
  shipping_time?: string;
  delivery_proof?: string;
  is_overdue: number;
  created_at: string;
}

/**
 * 加工排产接口
 */
export interface ProductionSchedule {
  [key: string]: unknown;
  id: string;
  order_id: string;
  order_no: string;
  product_id: string;
  product_name: string;
  batch_no: string;
  quantity: number;
  unit: string;
  priority: number;
  raw_material_required?: string;
  process_steps?: string;
  cleaning_switch_time: number;
  total_estimated_time?: number;
  status: string;
  approver_id?: string;
  approver_name?: string;
  approval_comments?: string;
  approved_at?: string;
  planned_start_date?: string;
  planned_end_date?: string;
  actual_start_date?: string;
  actual_end_date?: string;
  resource_conflicts?: string;
  created_at: string;
}

/**
 * 质检记录接口
 */
export interface QualityInspection {
  [key: string]: unknown;
  id: string;
  type: string;
  reference_id: string;
  reference_no: string;
  product_name?: string;
  batch_no?: string;
  quantity?: number;
  sample_quantity?: number;
  inspection_items?: string;
  overall_result: string;
  inspector_id: string;
  inspector_name: string;
  inspection_time: string;
  photos?: string;
  remarks?: string;
  created_at: string;
}

/**
 * 不合格品接口
 */
export interface DefectItem {
  [key: string]: unknown;
  id: string;
  inspection_id: string;
  product_name?: string;
  batch_no?: string;
  quantity: number;
  defect_description?: string;
  defect_type?: string;
  severity: string;
  status: string;
  re_inspection_id?: string;
  re_inspection_result?: string;
  handling_method?: string;
  handler_id?: string;
  handler_name?: string;
  handled_at?: string;
  remarks?: string;
  created_at: string;
}

/**
 * 系统日志接口
 */
export interface SystemLog {
  [key: string]: unknown;
  id: string;
  user_id?: string;
  user_name?: string;
  action: string;
  module?: string;
  description?: string;
  ip_address?: string;
  user_agent?: string;
  request_params?: string;
  response_data?: string;
  status: string;
  error_message?: string;
  created_at: string;
}

/**
 * 系统配置接口
 */
export interface SystemConfig {
  [key: string]: unknown;
  id: string;
  key: string;
  name: string;
  value?: string;
  category: 'system' | 'business' | 'alert' | 'other';
  data_type: 'string' | 'number' | 'boolean' | 'json';
  is_system: boolean;
  description?: string;
  created_at: string;
  updated_at: string;
}

/**
 * 配置修改历史接口
 */
export interface ConfigHistory {
  id: string;
  config_key: string;
  old_value?: string;
  new_value?: string;
  operator_id?: string;
  operator_name?: string;
  change_reason?: string;
  created_at: string;
}

/**
 * API响应格式
 * @template T 响应数据类型
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  total?: number;
  page?: number;
  pageSize?: number;
}

/**
 * 分页参数接口
 */
export interface PaginationParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * 分页结果接口
 * @template T 数据项类型
 */
export interface PaginationResult<T> {
  list: T[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * 角色类型联合类型
 */
export type RoleType =
  | 'admin'
  | 'farm_manager'
  | 'agriculture_specialist'
  | 'machinery_manager'
  | 'inventory_manager'
  | 'production_manager'
  | 'quality_inspector'
  | 'sales_manager';

/**
 * 驾驶舱统计数据接口
 */
export interface DashboardStats {
  totalFields: number;
  totalArea: number;
  activeMachinery: number;
  pendingOrders: number;
  todayPicking: number;
  lowStockItems: number;
  pendingMaintenance: number;
  pendingQuality: number;
  monthlySales: number;
  productionEfficiency: number;
  inventoryTurnover: number;
  alertCount: number;
}

/**
 * WebSocket消息格式接口
 * @template T 消息数据类型
 */
export interface WebSocketMessage<T = unknown> {
  type: string;
  event: string;
  data: T;
  timestamp: string;
}

export type WeatherCondition = '晴' | '多云' | '雨' | '雪' | 'sunny' | 'cloudy' | 'rainy' | 'snowy' | 'stormy'

export interface WeatherForecast {
  date: string
  high_temp: number
  low_temp: number
  temp_max: number
  temp_min: number
  precipitation_probability: number
  humidity: number
  wind_speed: number
  condition: WeatherCondition
  irrigation_suitability?: number
  irrigation_suggestion?: string
}

export interface DateRangeParams {
  start_date?: string
  end_date?: string
}

export interface FieldQueryParams extends PaginationParams {
  status?: string
  crop_id?: string
}

export interface IrrigationPlanQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  field_id?: string
}

export interface TelemetryQueryParams extends PaginationParams {
  startTime?: string
  endTime?: string
}

export interface MaintenanceQueryParams extends PaginationParams {
  status?: string
}

export interface FieldSummary {
  total_fields: number
  idle_fields: number
  planting_fields: number
  harvesting_fields: number
  total_area: number
}

export interface RealtimeTelemetry extends Machinery {
  engine_temp?: number
  fuel_level?: number
  rpm?: number
  speed?: number
  direction?: number
  lat?: number
  lng?: number
  is_running?: number
  telemetry_time?: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface UpdateUserParams {
  real_name?: string
  email?: string
  phone?: string
  avatar?: string
}

// 标签页类型
export interface TabItem {
  id: string
  title: string
  path: string
  closable: boolean
}

// 通知类型
export interface Notification {
  id: string
  type: 'info' | 'success' | 'warning' | 'error'
  title: string
  message: string
  timestamp: number
  read: boolean
}

// 主题类型
export type Theme = 'dark' | 'light'

// 修改密码参数
export interface ChangePasswordParams {
  oldPassword: string
  newPassword: string
}

export interface ShiftSwapQueryParams extends PaginationParams, DateRangeParams {
  status?: string
  requester_id?: string
  keyword?: string
}

export interface PickerListParams extends PaginationParams {
  status?: string
  skill_level?: string
  keyword?: string
}
