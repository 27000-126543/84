-- 插入系统管理员 (密码: admin123)
INSERT INTO users (id, username, password_hash, real_name, role, permissions)
VALUES (
  'user_000000000000001',
  'admin',
  '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W',
  '系统管理员',
  'admin',
  '["*"]'
);

-- 插入示例用户 (密码: admin123)
INSERT INTO users (id, username, password_hash, real_name, role, phone) VALUES
('user_000000000000002', 'sales01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '销售员小李', 'sales', '13800138000'),
('user_000000000000003', 'manager01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '农技主管老王', 'tech_manager', '13900139000'),
('user_000000000000004', 'machinery01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '农机管理员小张', 'machinery_manager', '13700137000'),
('user_000000000000005', 'picking01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '采摘组长小刘', 'picking_leader', '13600136000'),
('user_000000000000006', 'production01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '生产厂长老陈', 'production_manager', '13500135000'),
('user_000000000000007', 'quality01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '质检员小周', 'quality_inspector', '13400134000'),
('user_000000000000008', 'inventory01', '$2a$10$.lsYTCsXPgNOcfpTUF2jl.5OEM33d0wLs3We.0gu.hwrV/Ljuf3.W', '仓管员小吴', 'inventory_manager', '13300133000');

-- 插入示例作物
INSERT INTO crops (id, code, name, category, growth_cycle_days, water_requirement) VALUES
('crop_001', 'RICE_001', '水稻', '粮食作物', 120, '中等'),
('crop_002', 'WHEAT_001', '小麦', '粮食作物', 110, '较低'),
('crop_003', 'CORN_001', '玉米', '粮食作物', 100, '中等'),
('crop_004', 'VEG_001', '西红柿', '蔬菜', 90, '较高'),
('crop_005', 'VEG_002', '黄瓜', '蔬菜', 60, '较高'),
('crop_006', 'FRUIT_001', '苹果', '水果', 180, '中等');

-- 插入生长模型数据
INSERT INTO growth_models (id, crop_id, stage_name, stage_order, days_from_planting, water_needs_m3_per_mu, nitrogen_needs_kg_per_mu, phosphorus_needs_kg_per_mu, potassium_needs_kg_per_mu) VALUES
('gm_001', 'crop_001', '播种期', 1, 0, 15, 5, 3, 4),
('gm_002', 'crop_001', '分蘖期', 2, 20, 25, 8, 4, 6),
('gm_003', 'crop_001', '拔节期', 3, 50, 30, 12, 6, 8),
('gm_004', 'crop_001', '抽穗期', 4, 80, 35, 6, 4, 10),
('gm_005', 'crop_001', '成熟期', 5, 100, 20, 0, 2, 6),
('gm_006', 'crop_004', '苗期', 1, 0, 10, 3, 2, 3),
('gm_007', 'crop_004', '开花期', 2, 30, 20, 6, 3, 5),
('gm_008', 'crop_004', '结果期', 3, 60, 25, 4, 2, 8);

-- 插入示例产品
INSERT INTO products (id, code, name, category, spec, unit, price) VALUES
('prod_001', 'RICE_P_001', '有机大米', '粮食加工品', '5kg/袋', '袋', 128),
('prod_002', 'RICE_P_002', '精制大米', '粮食加工品', '10kg/袋', '袋', 88),
('prod_003', 'VEG_P_001', '有机西红柿', '鲜蔬', '500g/盒', '盒', 12.8),
('prod_004', 'VEG_P_002', '水果黄瓜', '鲜蔬', '1kg/盒', '盒', 8.8),
('prod_005', 'FRUIT_P_001', '红富士苹果', '鲜果', '5kg/箱', '箱', 68);

-- 插入示例农机
INSERT INTO machinery (id, code, name, type, model, manufacturer, status, running_hours, last_maintenance_hours, maintenance_interval, current_lat, current_lng) VALUES
('mach_001', 'SEEDER_001', '一号播种机', 'seeder', '约翰迪尔1775', '约翰迪尔', 'online', 450, 400, 100, 39.9042, 116.4074),
('mach_002', 'SEEDER_002', '二号播种机', 'seeder', '久保田KUBOTA', '久保田', 'online', 320, 300, 100, 39.9050, 116.4080),
('mach_003', 'HARV_001', '一号收割机', 'harvester', '久保田PRO100', '久保田', 'working', 780, 700, 100, 39.9060, 116.4090),
('mach_004', 'HARV_002', '二号收割机', 'harvester', '沃得锐龙', '沃得', 'online', 560, 500, 100, 39.9070, 116.4100),
('mach_005', 'TRAC_001', '一号拖拉机', 'tractor', '东方红LX804', '东方红', 'online', 920, 900, 150, 39.9080, 116.4110),
('mach_006', 'IRRI_001', '喷灌系统A区', 'irrigation', '定制指针式', '定制', 'online', 200, 200, 200, 39.9045, 116.4075);

-- 插入农机遥测模拟数据
INSERT INTO machinery_telemetry (id, machinery_id, engine_temp, fuel_level, rpm, speed, direction, lat, lng, is_running) VALUES
('tele_001', 'mach_001', 75, 85, 0, 0, 0, 39.9042, 116.4074, 0),
('tele_002', 'mach_003', 88, 62, 2200, 12.5, 45, 39.9060, 116.4090, 1),
('tele_003', 'mach_005', 65, 90, 800, 0, 0, 39.9080, 116.4110, 0);

-- 插入示例设备
INSERT INTO equipment (id, code, name, type, status, daily_available_hours) VALUES
('equip_001', 'CLEAN_001', '清洗机1号线', 'cleaning', 'available', 24),
('equip_002', 'CLEAN_002', '清洗机2号线', 'cleaning', 'available', 24),
('equip_003', 'SORT_001', '分级机', 'sorting', 'available', 24),
('equip_004', 'PACK_001', '包装机1号线', 'packaging', 'available', 24),
('equip_005', 'PACK_002', '包装机2号线', 'packaging', 'maintenance', 24),
('equip_006', 'QC_001', '质检台', 'quality', 'available', 24);

-- 插入示例库存
INSERT INTO inventory_items (id, sku, name, category, unit, quantity, reserved_quantity, available_quantity, safety_stock, status) VALUES
('inv_001', 'RAW_RICE_001', '水稻原料', 'raw-material', 'kg', 50000, 10000, 40000, 20000, 'normal'),
('inv_002', 'RAW_TOMATO_001', '西红柿原料', 'raw-material', 'kg', 8000, 0, 8000, 3000, 'normal'),
('inv_003', 'RAW_CUCUMBER_001', '黄瓜原料', 'raw-material', 'kg', 5000, 0, 5000, 2000, 'normal'),
('inv_004', 'FIN_RICE_001', '有机大米', 'finished-good', '袋', 2000, 500, 1500, 1000, 'normal'),
('inv_005', 'FIN_TOMATO_001', '有机西红柿', 'finished-good', '盒', 3000, 0, 3000, 500, 'normal'),
('inv_006', 'FERT_N_001', '尿素', 'fertilizer', 'kg', 5000, 0, 5000, 8000, 'low-stock'),
('inv_007', 'FERT_P_001', '磷肥', 'fertilizer', 'kg', 3000, 0, 3000, 1500, 'normal'),
('inv_008', 'FERT_K_001', '钾肥', 'fertilizer', 'kg', 200, 0, 200, 1500, 'low-stock');

-- 插入示例库存预警
INSERT INTO inventory_alerts (id, item_id, item_name, type, level, current_quantity, threshold, message, status) VALUES
('alert_001', 'inv_006', '尿素', 'low-stock', 'warning', 5000, 8000, '尿素库存接近安全线，请及时采购', 'pending'),
('alert_002', 'inv_008', '钾肥', 'low-stock', 'danger', 200, 1500, '钾肥库存严重不足，可能影响施肥计划', 'pending');

-- 插入示例地块
INSERT INTO fields (id, code, name, area, unit, soil_fertility, soil_type, ph_value, crop_id, crop_name, planting_date, status, location_lat, location_lng, location_polygon, created_by) VALUES
('field_001', 'FIELD_A_001', 'A区1号地', 50, 'mu', 'good', '壤土', 6.5, 'crop_001', '水稻', '2026-04-01', 'growing', 39.9042, 116.4074, '[[39.9030,116.4060],[39.9050,116.4060],[39.9050,116.4090],[39.9030,116.4090]]', 'user_000000000000001'),
('field_002', 'FIELD_A_002', 'A区2号地', 60, 'mu', 'good', '壤土', 6.8, 'crop_001', '水稻', '2026-04-05', 'growing', 39.9060, 116.4095, '[[39.9050,116.4090],[39.9070,116.4090],[39.9070,116.4120],[39.9050,116.4120]]', 'user_000000000000001'),
('field_003', 'FIELD_B_001', 'B区1号地', 40, 'mu', 'medium', '砂壤土', 6.2, 'crop_004', '西红柿', '2026-05-01', 'growing', 39.9080, 116.4130, '[[39.9070,116.4120],[39.9090,116.4120],[39.9090,116.4150],[39.9070,116.4150]]', 'user_000000000000001'),
('field_004', 'FIELD_B_002', 'B区2号地', 35, 'mu', 'medium', '砂壤土', 6.3, 'crop_005', '黄瓜', '2026-05-10', 'growing', 39.9095, 116.4160, '[[39.9090,116.4150],[39.9100,116.4150],[39.9100,116.4180],[39.9090,116.4180]]', 'user_000000000000001'),
('field_005', 'FIELD_C_001', 'C区1号地', 80, 'mu', 'excellent', '黑土', 6.0, 'crop_002', '小麦', '2026-03-15', 'growing', 39.9110, 116.4190, '[[39.9100,116.4180],[39.9130,116.4180],[39.9130,116.4220],[39.9100,116.4220]]', 'user_000000000000001');

-- 插入土壤墒情数据
INSERT INTO soil_data (id, field_id, moisture, temperature, conductivity, nitrogen, phosphorus, potassium, measured_at) VALUES
('soil_001', 'field_001', 68, 22, 1.2, 85, 45, 60, datetime('now', '-1 day')),
('soil_002', 'field_001', 65, 23, 1.1, 82, 42, 58, 'now'),
('soil_003', 'field_002', 70, 21, 1.3, 88, 48, 65, 'now'),
('soil_004', 'field_003', 55, 25, 1.5, 70, 35, 50, 'now'),
('soil_005', 'field_004', 58, 26, 1.4, 65, 32, 48, 'now'),
('soil_006', 'field_005', 45, 18, 0.9, 95, 55, 70, 'now');

-- 插入示例采摘员
INSERT INTO pickers (id, employee_no, name, skill_level, daily_work_hours_limit, efficiency, phone, status) VALUES
('picker_001', 'PK001', '张三', 'senior', 8, 1.2, '13811110001', 'available'),
('picker_002', 'PK002', '李四', 'intermediate', 8, 1.0, '13811110002', 'available'),
('picker_003', 'PK003', '王五', 'expert', 8, 1.5, '13811110003', 'available'),
('picker_004', 'PK004', '赵六', 'junior', 6, 0.8, '13811110004', 'available'),
('picker_005', 'PK005', '钱七', 'intermediate', 8, 1.0, '13811110005', 'available');

-- 插入示例维保班组
INSERT INTO maintenance_teams (id, name, leader, members, skills) VALUES
('team_001', '农机维修一班', '王师傅', '["李师傅","张师傅"]', '["播种机","收割机","拖拉机"]'),
('team_002', '农机维修二班', '刘师傅', '["陈师傅","杨师傅"]', '["灌溉设备","电气系统"]'),
('team_003', '设备维修班', '赵师傅', '["孙师傅","周师傅"]', '["加工设备","包装设备"]');

-- 插入示例销售订单
INSERT INTO sales_orders (id, order_no, customer_id, customer_name, items, total_amount, status, order_date, delivery_date, shipping_address, contact_person, contact_phone, created_by) VALUES
('order_001', 'SO202606001', 'cust_001', '北京生鲜超市', '[{"id":"item_001","productId":"prod_003","productName":"有机西红柿","spec":"500g/盒","quantity":1000,"unit":"盒","unitPrice":12.8,"amount":12800,"deliveredQuantity":0,"remainingQuantity":1000}]', 12800, 'confirmed', '2026-06-01', '2026-06-15', '北京市朝阳区建国路88号', '刘经理', '13800138001', 'user_000000000000002'),
('order_002', 'SO202606002', 'cust_002', '上海电商平台', '[{"id":"item_002","productId":"prod_001","productName":"有机大米","spec":"5kg/袋","quantity":500,"unit":"袋","unitPrice":128,"amount":64000,"deliveredQuantity":0,"remainingQuantity":500},{"id":"item_003","productId":"prod_004","productName":"水果黄瓜","spec":"1kg/盒","quantity":2000,"unit":"盒","unitPrice":8.8,"amount":17600,"deliveredQuantity":0,"remainingQuantity":2000}]', 81600, 'confirmed', '2026-06-05', '2026-06-20', '上海市浦东新区张江路100号', '陈总', '13900139002', 'user_000000000000002'),
('order_003', 'SO202606003', 'cust_003', '广州连锁餐饮', '[{"id":"item_004","productId":"prod_003","productName":"有机西红柿","spec":"500g/盒","quantity":2000,"unit":"盒","unitPrice":12.8,"amount":25600,"deliveredQuantity":0,"remainingQuantity":2000}]', 25600, 'confirmed', '2026-06-08', '2026-06-18', '广州市天河区珠江新城', '王总监', '13700137003', 'user_000000000000002');

-- 插入示例灌溉施肥方案
INSERT INTO irrigation_plans (id, field_id, field_name, date, irrigation_amount, irrigation_start_time, irrigation_end_time, fertilizers, weather_data, soil_data, growth_stage, status, generated_by) VALUES
('plan_001', 'field_001', 'A区1号地', date('now'), 25, '06:00', '09:00', '[{"name":"尿素","amount":8,"unit":"kg","ratio":"N"}]', '{"temperature":25,"humidity":65,"rainfall":0,"forecast":"晴"}', '{"moisture":65,"temperature":23,"conductivity":1.1}', '分蘖期', 'pending', 'system'),
('plan_002', 'field_002', 'A区2号地', date('now'), 28, '09:30', '13:00', '[{"name":"尿素","amount":10,"unit":"kg","ratio":"N"}]', '{"temperature":25,"humidity":65,"rainfall":0,"forecast":"晴"}', '{"moisture":70,"temperature":21,"conductivity":1.3}', '分蘖期', 'approved', 'system'),
('plan_003', 'field_003', 'B区1号地', date('now'), 20, '14:00', '16:00', '[{"name":"复合肥","amount":15,"unit":"kg","ratio":"NPK"}]', '{"temperature":25,"humidity":65,"rainfall":0,"forecast":"晴"}', '{"moisture":55,"temperature":25,"conductivity":1.5}', '开花期', 'pending', 'system');

-- 插入示例加工排产
INSERT INTO production_schedules (id, order_id, order_no, product_id, product_name, batch_no, quantity, unit, priority, raw_material_required, process_steps, cleaning_switch_time, total_estimated_time, status, planned_start_date, planned_end_date) VALUES
('schedule_001', 'order_001', 'SO202606001', 'prod_003', '有机西红柿', 'BATCH20260609001', 1000, '盒', 4, '[{"itemId":"inv_002","itemName":"西红柿原料","quantity":500,"available":true}]', '[{"id":"step_001","name":"清洗筛选","duration":120,"setupTime":30,"equipmentId":"equip_001","equipmentName":"清洗机1号线","status":"pending","qualityCheckRequired":true,"qualityCheckTime":30},{"id":"step_002","name":"分级包装","duration":180,"setupTime":20,"equipmentId":"equip_004","equipmentName":"包装机1号线","status":"pending","qualityCheckRequired":true,"qualityCheckTime":20}]', 30, 410, 'pending-approval', '2026-06-09 08:00', '2026-06-09 15:00');

-- 插入系统配置
INSERT INTO system_configs (id, key, value, description) VALUES
('config_001', 'weather_api_key', 'demo_api_key_12345', '气象数据API密钥'),
('config_002', 'maintenance_check_interval', '3600', '维保检查间隔（秒）'),
('config_003', 'irrigation_generate_time', '06:00', '每日灌溉方案生成时间'),
('config_004', 'overdue_alert_hours', '24', '发货超时预警时间（小时）'),
('config_005', 'auto_generate_report_day', '1', '月度报告自动生成日'),
('config_006', 'jwt_secret', 'your-super-secret-jwt-key-change-in-production', 'JWT签名密钥'),
('config_007', 'jwt_expires_in', '24h', 'JWT过期时间');
