-- 用户表
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  real_name TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  avatar TEXT,
  permissions TEXT,
  status TEXT DEFAULT 'active',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT
);

-- 地块表
CREATE TABLE IF NOT EXISTS fields (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  area REAL NOT NULL,
  unit TEXT DEFAULT 'mu',
  soil_fertility TEXT NOT NULL,
  soil_type TEXT,
  ph_value REAL,
  crop_id TEXT,
  crop_name TEXT,
  planting_date TEXT,
  expected_harvest_date TEXT,
  status TEXT DEFAULT 'idle',
  location_lat REAL,
  location_lng REAL,
  location_polygon TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 土壤墒情数据表
CREATE TABLE IF NOT EXISTS soil_data (
  id TEXT PRIMARY KEY,
  field_id TEXT NOT NULL,
  moisture REAL NOT NULL,
  temperature REAL,
  conductivity REAL,
  nitrogen REAL,
  phosphorus REAL,
  potassium REAL,
  measured_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (field_id) REFERENCES fields(id)
);

-- 作物表
CREATE TABLE IF NOT EXISTS crops (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  growth_cycle_days INTEGER,
  water_requirement TEXT,
  fertilizer_requirement TEXT,
  optimal_temperature TEXT,
  optimal_ph TEXT,
  description TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 生长模型表
CREATE TABLE IF NOT EXISTS growth_models (
  id TEXT PRIMARY KEY,
  crop_id TEXT NOT NULL,
  stage_name TEXT NOT NULL,
  stage_order INTEGER NOT NULL,
  days_from_planting INTEGER,
  water_needs_m3_per_mu REAL,
  nitrogen_needs_kg_per_mu REAL,
  phosphorus_needs_kg_per_mu REAL,
  potassium_needs_kg_per_mu REAL,
  description TEXT,
  FOREIGN KEY (crop_id) REFERENCES crops(id)
);

-- 灌溉施肥方案表
CREATE TABLE IF NOT EXISTS irrigation_plans (
  id TEXT PRIMARY KEY,
  field_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  date TEXT NOT NULL,
  irrigation_amount REAL NOT NULL,
  irrigation_start_time TEXT,
  irrigation_end_time TEXT,
  fertilizers TEXT,
  weather_data TEXT,
  soil_data TEXT,
  growth_stage TEXT,
  status TEXT DEFAULT 'pending',
  approver_id TEXT,
  approver_name TEXT,
  approval_comments TEXT,
  approved_at TEXT,
  generated_by TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (field_id) REFERENCES fields(id),
  FOREIGN KEY (approver_id) REFERENCES users(id)
);

-- 农机表
CREATE TABLE IF NOT EXISTS machinery (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  model TEXT,
  manufacturer TEXT,
  purchase_date TEXT,
  status TEXT DEFAULT 'offline',
  current_lat REAL,
  current_lng REAL,
  current_field_id TEXT,
  running_hours REAL DEFAULT 0,
  last_maintenance_hours REAL DEFAULT 0,
  next_maintenance_hours REAL,
  maintenance_interval REAL DEFAULT 100,
  current_params TEXT,
  operator_id TEXT,
  operator_name TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 农机遥测数据表
CREATE TABLE IF NOT EXISTS machinery_telemetry (
  id TEXT PRIMARY KEY,
  machinery_id TEXT NOT NULL,
  engine_temp REAL,
  fuel_level REAL,
  rpm REAL,
  speed REAL,
  direction REAL,
  lat REAL,
  lng REAL,
  is_running INTEGER DEFAULT 0,
  timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (machinery_id) REFERENCES machinery(id)
);

-- 维保工单表
CREATE TABLE IF NOT EXISTS maintenance_orders (
  id TEXT PRIMARY KEY,
  machinery_id TEXT NOT NULL,
  machinery_name TEXT NOT NULL,
  type TEXT NOT NULL,
  priority TEXT DEFAULT 'medium',
  description TEXT,
  triggered_by TEXT DEFAULT 'manual',
  threshold_hours REAL,
  status TEXT DEFAULT 'pending',
  assignee_team_id TEXT,
  assignee_team_name TEXT,
  started_at TEXT,
  completed_at TEXT,
  result TEXT,
  cost REAL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (machinery_id) REFERENCES machinery(id)
);

-- 维保班组表
CREATE TABLE IF NOT EXISTS maintenance_teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  leader TEXT,
  members TEXT,
  skills TEXT,
  status TEXT DEFAULT 'active',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 库存表
CREATE TABLE IF NOT EXISTS inventory_items (
  id TEXT PRIMARY KEY,
  sku TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  quantity REAL DEFAULT 0,
  reserved_quantity REAL DEFAULT 0,
  available_quantity REAL DEFAULT 0,
  safety_stock REAL DEFAULT 0,
  location TEXT,
  batch_no TEXT,
  production_date TEXT,
  expiry_date TEXT,
  supplier TEXT,
  status TEXT DEFAULT 'normal',
  last_inbound_at TEXT,
  last_outbound_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 库存预警表
CREATE TABLE IF NOT EXISTS inventory_alerts (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  type TEXT NOT NULL,
  level TEXT DEFAULT 'warning',
  current_quantity REAL NOT NULL,
  threshold REAL NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  resolved_at TEXT,
  FOREIGN KEY (item_id) REFERENCES inventory_items(id)
);

-- 出入库记录表
CREATE TABLE IF NOT EXISTS inventory_transactions (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  type TEXT NOT NULL,
  quantity REAL NOT NULL,
  before_quantity REAL NOT NULL,
  after_quantity REAL NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  operator_id TEXT,
  operator_name TEXT,
  remarks TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES inventory_items(id)
);

-- 采摘员表
CREATE TABLE IF NOT EXISTS pickers (
  id TEXT PRIMARY KEY,
  employee_no TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  skill_level TEXT DEFAULT 'intermediate',
  daily_work_hours_limit REAL DEFAULT 8,
  efficiency REAL DEFAULT 1,
  phone TEXT,
  status TEXT DEFAULT 'available',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 采摘计划表
CREATE TABLE IF NOT EXISTS picking_plans (
  id TEXT PRIMARY KEY,
  field_id TEXT NOT NULL,
  field_name TEXT NOT NULL,
  crop_id TEXT,
  crop_name TEXT,
  expected_quantity REAL NOT NULL,
  unit TEXT DEFAULT 'kg',
  maturity_date TEXT,
  urgent_level INTEGER DEFAULT 3,
  order_id TEXT,
  order_no TEXT,
  status TEXT DEFAULT 'draft',
  scheduled_date TEXT NOT NULL,
  start_time TEXT,
  estimated_duration REAL,
  actual_quantity REAL,
  completed_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (field_id) REFERENCES fields(id)
);

-- 采摘员分配表
CREATE TABLE IF NOT EXISTS picker_assignments (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  picker_id TEXT NOT NULL,
  picker_name TEXT NOT NULL,
  assigned_hours REAL NOT NULL,
  estimated_quantity REAL,
  actual_quantity REAL,
  status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id) REFERENCES picking_plans(id),
  FOREIGN KEY (picker_id) REFERENCES pickers(id)
);

-- 调班申请表
CREATE TABLE IF NOT EXISTS shift_swap_requests (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  requester_name TEXT NOT NULL,
  target_date TEXT NOT NULL,
  original_shift TEXT NOT NULL,
  target_shift TEXT NOT NULL,
  reason TEXT,
  status TEXT DEFAULT 'pending',
  approver_id TEXT,
  approver_name TEXT,
  approval_comments TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  approved_at TEXT,
  FOREIGN KEY (requester_id) REFERENCES pickers(id)
);

-- 产品表
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  spec TEXT,
  unit TEXT,
  price REAL,
  raw_material_requirements TEXT,
  process_flow TEXT,
  quality_standard TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 设备表
CREATE TABLE IF NOT EXISTS equipment (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  model TEXT,
  location TEXT,
  status TEXT DEFAULT 'available',
  daily_available_hours REAL DEFAULT 24,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 销售订单表
CREATE TABLE IF NOT EXISTS sales_orders (
  id TEXT PRIMARY KEY,
  order_no TEXT UNIQUE NOT NULL,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  items TEXT NOT NULL,
  total_amount REAL NOT NULL,
  status TEXT DEFAULT 'draft',
  order_date TEXT NOT NULL,
  delivery_date TEXT NOT NULL,
  shipping_address TEXT,
  contact_person TEXT,
  contact_phone TEXT,
  remarks TEXT,
  created_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 发货单表
CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY,
  shipment_no TEXT UNIQUE NOT NULL,
  order_id TEXT NOT NULL,
  order_no TEXT NOT NULL,
  items TEXT NOT NULL,
  total_quantity REAL NOT NULL,
  status TEXT DEFAULT 'pending',
  shipping_method TEXT,
  tracking_no TEXT,
  estimated_delivery_date TEXT,
  actual_delivery_date TEXT,
  driver_name TEXT,
  driver_phone TEXT,
  shipping_time TEXT,
  delivery_proof TEXT,
  is_overdue INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES sales_orders(id)
);

-- 加工排产表
CREATE TABLE IF NOT EXISTS production_schedules (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  order_no TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  batch_no TEXT UNIQUE NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  priority INTEGER DEFAULT 3,
  raw_material_required TEXT,
  process_steps TEXT,
  cleaning_switch_time REAL DEFAULT 0,
  total_estimated_time REAL,
  status TEXT DEFAULT 'draft',
  approver_id TEXT,
  approver_name TEXT,
  approval_comments TEXT,
  approved_at TEXT,
  planned_start_date TEXT,
  planned_end_date TEXT,
  actual_start_date TEXT,
  actual_end_date TEXT,
  resource_conflicts TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 质检记录表
CREATE TABLE IF NOT EXISTS quality_inspections (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  reference_no TEXT NOT NULL,
  product_name TEXT,
  batch_no TEXT,
  quantity REAL,
  sample_quantity REAL,
  inspection_items TEXT,
  overall_result TEXT DEFAULT 'pending',
  inspector_id TEXT NOT NULL,
  inspector_name TEXT NOT NULL,
  inspection_time TEXT NOT NULL,
  photos TEXT,
  remarks TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 不合格品表
CREATE TABLE IF NOT EXISTS defect_items (
  id TEXT PRIMARY KEY,
  inspection_id TEXT NOT NULL,
  product_name TEXT,
  batch_no TEXT,
  quantity REAL NOT NULL,
  defect_description TEXT,
  defect_type TEXT,
  severity TEXT DEFAULT 'minor',
  status TEXT DEFAULT 'pending',
  re_inspection_id TEXT,
  re_inspection_result TEXT,
  handling_method TEXT,
  handler_id TEXT,
  handler_name TEXT,
  handled_at TEXT,
  remarks TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 系统日志表
CREATE TABLE IF NOT EXISTS system_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  action TEXT NOT NULL,
  module TEXT,
  description TEXT,
  ip_address TEXT,
  user_agent TEXT,
  request_params TEXT,
  response_data TEXT,
  status TEXT DEFAULT 'success',
  error_message TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 系统配置表
CREATE TABLE IF NOT EXISTS system_configs (
  id TEXT PRIMARY KEY,
  key TEXT UNIQUE NOT NULL,
  value TEXT,
  description TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_field_status ON fields(status);
CREATE INDEX IF NOT EXISTS idx_irrigation_plan_date ON irrigation_plans(date);
CREATE INDEX IF NOT EXISTS idx_irrigation_plan_status ON irrigation_plans(status);
CREATE INDEX IF NOT EXISTS idx_machinery_status ON machinery(status);
CREATE INDEX IF NOT EXISTS idx_maintenance_order_status ON maintenance_orders(status);
CREATE INDEX IF NOT EXISTS idx_inventory_status ON inventory_items(status);
CREATE INDEX IF NOT EXISTS idx_inventory_alert_status ON inventory_alerts(status);
CREATE INDEX IF NOT EXISTS idx_picking_plan_date ON picking_plans(scheduled_date);
CREATE INDEX IF NOT EXISTS idx_picking_plan_status ON picking_plans(status);
CREATE INDEX IF NOT EXISTS idx_production_schedule_status ON production_schedules(status);
CREATE INDEX IF NOT EXISTS idx_sales_order_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_shipment_status ON shipments(status);
CREATE INDEX IF NOT EXISTS idx_shipment_overdue ON shipments(is_overdue);
CREATE INDEX IF NOT EXISTS idx_quality_inspection_type ON quality_inspections(type);
CREATE INDEX IF NOT EXISTS idx_defect_status ON defect_items(status);
CREATE INDEX IF NOT EXISTS idx_system_logs_user ON system_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_action ON system_logs(action);
CREATE INDEX IF NOT EXISTS idx_system_logs_date ON system_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_telemetry_machinery_time ON machinery_telemetry(machinery_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_soil_data_field_time ON soil_data(field_id, measured_at);
