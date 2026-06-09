import { query } from '../lib/database.js';
import logger from '../lib/logger.js';
import * as utils from '../lib/utils.js';
import type {
  Crop,
  GrowthModel,
  Field,
  SoilData,
  InventoryItem,
  SalesOrder,
  Equipment,
  ProductionSchedule,
  Picker,
  PickingPlan,
  PickerAssignment,
  InventoryAlert,
} from '../lib/types.js';

/**
 * 土壤养分数据结构
 */
interface SoilNutrients {
  nitrogen?: number;
  phosphorus?: number;
  potassium?: number;
}

/**
 * 生长阶段信息
 */
interface GrowthStageInfo {
  stage: GrowthModel;
  daysInStage: number;
  progress: number;
}

/**
 * 需水量计算结果
 */
interface WaterRequirementResult {
  baseRequirement: number;
  adjustedRequirement: number;
  currentMoisture: number;
  optimalMoisture: number;
  unit: string;
}

/**
 * 施肥量计算结果
 */
interface FertilizerRequirementResult {
  nitrogen: number;
  phosphorus: number;
  potassium: number;
  unit: string;
  soilLevels: SoilNutrients;
}

/**
 * 排产资源冲突信息
 */
interface ResourceConflict {
  type: string;
  equipmentId?: string;
  equipmentName?: string;
  orderId?: string;
  orderNo?: string;
  message: string;
}

/**
 * 排产计划生成结果
 */
interface ProductionScheduleResult {
  schedules: ProductionSchedule[];
  conflicts: ResourceConflict[];
}

/**
 * 采摘员分配建议
 */
interface PickerAssignmentSuggestion {
  pickerId: string;
  pickerName: string;
  assignedHours: number;
  estimatedQuantity: number;
  efficiency: number;
}

/**
 * 采摘计划生成结果
 */
interface PickingPlanResult {
  plans: PickingPlan[];
  assignments: PickerAssignmentSuggestion[];
  warnings: string[];
}

/**
 * 库存预警结果
 */
interface InventoryAlertResult {
  level: 'normal' | 'warning' | 'critical';
  currentQuantity: number;
  safetyStock: number;
  threshold: number;
  recommendedReplenishment: number;
  message: string;
}

/**
 * 设备利用率结果
 */
interface EquipmentUtilizationResult {
  utilizationRate: number;
  actualRunningHours: number;
  availableHours: number;
  unit: string;
}

/**
 * 成本明细项
 */
interface CostDetail {
  category: string;
  description: string;
  amount: number;
}

/**
 * 成本核算结果
 */
interface CostResult {
  totalCost: number;
  details: CostDetail[];
  unit: string;
}

/**
 * 获取作物生长模型
 * @param cropId 作物ID
 * @returns 生长模型列表
 */
async function getCropGrowthModels(cropId: string): Promise<GrowthModel[]> {
  try {
    return query<GrowthModel>(
      'SELECT * FROM growth_models WHERE crop_id = ? ORDER BY stage_order ASC',
      [cropId]
    );
  } catch (error) {
    logger.error(`获取作物生长模型失败: ${cropId}`, error);
    throw new Error(`获取作物生长模型失败: ${(error as Error).message}`);
  }
}

/**
 * 获取作物信息
 * @param cropId 作物ID
 * @returns 作物信息
 */
async function getCropInfo(cropId: string): Promise<Crop | null> {
  try {
    const results = query<Crop>('SELECT * FROM crops WHERE id = ?', [cropId]);
    return results[0] || null;
  } catch (error) {
    logger.error(`获取作物信息失败: ${cropId}`, error);
    return null;
  }
}

/**
 * 获取最新土壤数据
 * @param fieldId 地块ID
 * @returns 最新土壤数据
 */
async function getLatestSoilData(fieldId: string): Promise<SoilData | null> {
  try {
    const results = query<SoilData>(
      'SELECT * FROM soil_data WHERE field_id = ? ORDER BY measured_at DESC LIMIT 1',
      [fieldId]
    );
    return results[0] || null;
  } catch (error) {
    logger.error(`获取土壤数据失败: ${fieldId}`, error);
    return null;
  }
}

/**
 * 获取地块信息
 * @param fieldId 地块ID
 * @returns 地块信息
 */
async function getFieldInfo(fieldId: string): Promise<Field | null> {
  try {
    const results = query<Field>('SELECT * FROM fields WHERE id = ?', [fieldId]);
    return results[0] || null;
  } catch (error) {
    logger.error(`获取地块信息失败: ${fieldId}`, error);
    return null;
  }
}

/**
 * 根据种植日期和生长模型计算当前生长阶段
 * @param cropId 作物ID
 * @param plantingDate 种植日期 (YYYY-MM-DD)
 * @returns 生长阶段信息，包含阶段详情、已生长天数和进度百分比
 */
export async function getGrowthStage(
  cropId: string,
  plantingDate: string
): Promise<GrowthStageInfo | null> {
  try {
    if (!cropId || !plantingDate) {
      throw new Error('作物ID和种植日期不能为空');
    }

    const growthModels = await getCropGrowthModels(cropId);
    if (growthModels.length === 0) {
      logger.warn(`作物 ${cropId} 没有配置生长模型`);
      return null;
    }

    const daysSincePlanting = utils.getDaysDifference(plantingDate, utils.formatDate());
    let cumulativeDays = 0;
    let currentStage: GrowthModel | null = null;
    let daysInStage = 0;

    for (let i = 0; i < growthModels.length; i++) {
      const model = growthModels[i];
      const stageDays = model.days_from_planting || 0;

      if (daysSincePlanting < cumulativeDays + stageDays) {
        currentStage = model;
        daysInStage = daysSincePlanting - cumulativeDays;
        break;
      }

      cumulativeDays += stageDays;

      if (i === growthModels.length - 1) {
        currentStage = model;
        daysInStage = stageDays;
      }
    }

    if (!currentStage) {
      return null;
    }

    const stageDuration = currentStage.days_from_planting || 1;
    const progress = Math.min((daysInStage / stageDuration) * 100, 100);

    return {
      stage: currentStage,
      daysInStage,
      progress: Math.round(progress * 100) / 100,
    };
  } catch (error) {
    logger.error(`计算生长阶段失败: cropId=${cropId}, plantingDate=${plantingDate}`, error);
    throw new Error(`计算生长阶段失败: ${(error as Error).message}`);
  }
}

/**
 * 计算灌溉需水量，结合土壤湿度调整
 * @param cropId 作物ID
 * @param growthStage 生长阶段信息
 * @param soilMoisture 当前土壤湿度 (%)
 * @param fieldArea 地块面积 (亩)
 * @returns 需水量计算结果，包含基础需水量、调整后需水量、当前湿度、最佳湿度和单位
 */
export async function getWaterRequirement(
  cropId: string,
  growthStage: GrowthModel,
  soilMoisture: number,
  fieldArea: number = 1
): Promise<WaterRequirementResult | null> {
  try {
    if (!cropId || !growthStage) {
      throw new Error('作物ID和生长阶段不能为空');
    }

    if (soilMoisture < 0 || soilMoisture > 100) {
      throw new Error('土壤湿度必须在0-100之间');
    }

    const baseWaterNeeds = growthStage.water_needs_m3_per_mu || 0;
    const baseRequirement = baseWaterNeeds * fieldArea;

    const optimalMoisture = 70;
    const moistureDeficit = Math.max(0, (optimalMoisture - soilMoisture) / 100);

    const adjustedRequirement = baseRequirement * (1 + moistureDeficit * 0.5);

    return {
      baseRequirement: Math.round(baseRequirement * 100) / 100,
      adjustedRequirement: Math.round(adjustedRequirement * 100) / 100,
      currentMoisture: soilMoisture,
      optimalMoisture,
      unit: 'm³',
    };
  } catch (error) {
    logger.error(`计算灌溉需水量失败: cropId=${cropId}`, error);
    return null;
  }
}

/**
 * 计算施肥量，结合土壤养分调整
 * @param cropId 作物ID
 * @param growthStage 生长阶段信息
 * @param soilNutrients 土壤养分数据 (氮磷钾含量 mg/kg)
 * @param fieldArea 地块面积 (亩)
 * @returns 施肥量计算结果，包含氮磷钾施肥量、单位和土壤养分水平
 */
export async function getFertilizerRequirement(
  cropId: string,
  growthStage: GrowthModel,
  soilNutrients: SoilNutrients,
  fieldArea: number = 1
): Promise<FertilizerRequirementResult | null> {
  try {
    if (!cropId || !growthStage) {
      throw new Error('作物ID和生长阶段不能为空');
    }

    const baseNitrogen = growthStage.nitrogen_needs_kg_per_mu || 0;
    const basePhosphorus = growthStage.phosphorus_needs_kg_per_mu || 0;
    const basePotassium = growthStage.potassium_needs_kg_per_mu || 0;

    const optimalNitrogen = 150;
    const optimalPhosphorus = 80;
    const optimalPotassium = 200;

    const nitrogenRatio = Math.max(0, 1 - ((soilNutrients.nitrogen || 0) / optimalNitrogen) * 0.5);
    const phosphorusRatio = Math.max(0, 1 - ((soilNutrients.phosphorus || 0) / optimalPhosphorus) * 0.5);
    const potassiumRatio = Math.max(0, 1 - ((soilNutrients.potassium || 0) / optimalPotassium) * 0.5);

    return {
      nitrogen: Math.round(baseNitrogen * fieldArea * nitrogenRatio * 100) / 100,
      phosphorus: Math.round(basePhosphorus * fieldArea * phosphorusRatio * 100) / 100,
      potassium: Math.round(basePotassium * fieldArea * potassiumRatio * 100) / 100,
      unit: 'kg',
      soilLevels: {
        nitrogen: soilNutrients.nitrogen || 0,
        phosphorus: soilNutrients.phosphorus || 0,
        potassium: soilNutrients.potassium || 0,
      },
    };
  } catch (error) {
    logger.error(`计算施肥量失败: cropId=${cropId}`, error);
    return null;
  }
}

/**
 * 计算预计收获日期
 * @param cropId 作物ID
 * @param plantingDate 种植日期 (YYYY-MM-DD)
 * @returns 预计收获日期 (YYYY-MM-DD)
 */
export async function getExpectedHarvestDate(
  cropId: string,
  plantingDate: string
): Promise<string | null> {
  try {
    if (!cropId || !plantingDate) {
      throw new Error('作物ID和种植日期不能为空');
    }

    const crop = await getCropInfo(cropId);
    if (!crop) {
      logger.warn(`作物不存在: ${cropId}`);
      return null;
    }

    if (crop.growth_cycle_days) {
      return utils.addDays(plantingDate, crop.growth_cycle_days);
    }

    const growthModels = await getCropGrowthModels(cropId);
    if (growthModels.length === 0) {
      logger.warn(`作物 ${cropId} 没有配置生长模型`);
      return null;
    }

    const totalDays = growthModels.reduce((sum, model) => {
      return sum + (model.days_from_planting || 0);
    }, 0);

    return utils.addDays(plantingDate, totalDays);
  } catch (error) {
    logger.error(`计算预计收获日期失败: cropId=${cropId}, plantingDate=${plantingDate}`, error);
    return null;
  }
}

/**
 * 计算两个产品间的清洗切换时间
 * @param prevProduct 上一个产品ID
 * @param currProduct 当前产品ID
 * @returns 清洗切换时间 (分钟)
 */
export function calculateCleaningTime(
  prevProduct: string | null | undefined,
  currProduct: string
): number {
  if (!prevProduct || prevProduct === currProduct) {
    return 0;
  }
  return 30;
}

/**
 * 自动生成加工排产计划
 * @param orders 销售订单列表
 * @param inventory 库存列表
 * @param equipment 设备列表
 * @param existingSchedules 已有排产计划
 * @returns 排产计划列表和资源冲突信息
 */
export async function generateProductionSchedules(
  orders: SalesOrder[],
  inventory: InventoryItem[],
  equipment: Equipment[],
  existingSchedules: ProductionSchedule[]
): Promise<ProductionScheduleResult> {
  const schedules: ProductionSchedule[] = [];
  const conflicts: ResourceConflict[] = [];

  try {
    const sortedOrders = [...orders].sort((a, b) => {
      const priorityA = a.status === 'urgent' ? 0 : a.status === 'pending' ? 1 : 2;
      const priorityB = b.status === 'urgent' ? 0 : b.status === 'pending' ? 1 : 2;
      if (priorityA !== priorityB) return priorityA - priorityB;
      return new Date(a.delivery_date).getTime() - new Date(b.delivery_date).getTime();
    });

    const equipmentSchedules = new Map<string, ProductionSchedule[]>();
    for (const eq of equipment) {
      equipmentSchedules.set(eq.id, [...existingSchedules.filter(s => s.id)]);
    }

    let lastProductId: string | null = null;
    let currentTime = new Date();

    for (const order of sortedOrders) {
      if (order.status !== 'pending' && order.status !== 'urgent') {
        continue;
      }

      const orderItems = utils.parseJSON<Array<{ product_id: string; product_name: string; quantity: number; unit: string }>>(order.items) || [];

      for (const item of orderItems) {
        const inventoryItem = inventory.find(inv => inv.id === item.product_id);
        const availableQuantity = inventoryItem?.available_quantity || 0;

        if (availableQuantity >= item.quantity) {
          continue;
        }

        const requiredQuantity = item.quantity - availableQuantity;

        const availableEquipment = equipment.filter(eq => eq.status === 'available');
        if (availableEquipment.length === 0) {
          conflicts.push({
            type: 'equipment',
            orderId: order.id,
            orderNo: order.order_no,
            message: `订单 ${order.order_no} 没有可用设备进行生产`,
          });
          continue;
        }

        let selectedEquipment = availableEquipment[0];
        let earliestStartTime = new Date(currentTime);

        for (const eq of availableEquipment) {
          const eqSchedules = equipmentSchedules.get(eq.id) || [];
          const eqBusyUntil = eqSchedules.reduce((latest, s) => {
            const endTime = s.planned_end_date ? new Date(s.planned_end_date) : new Date();
            return endTime > latest ? endTime : latest;
          }, new Date());

          if (eqBusyUntil < earliestStartTime) {
            earliestStartTime = eqBusyUntil;
            selectedEquipment = eq;
          }
        }

        const cleaningTime = calculateCleaningTime(lastProductId, item.product_id);
        const processTimeMinutes = requiredQuantity * 5;
        const inspectionTimeMinutes = 30;
        const totalTimeMinutes = cleaningTime + processTimeMinutes + inspectionTimeMinutes;

        const plannedStart = new Date(earliestStartTime.getTime() + cleaningTime * 60 * 1000);
        const plannedEnd = new Date(plannedStart.getTime() + (processTimeMinutes + inspectionTimeMinutes) * 60 * 1000);

        const rawMaterialRequirements: Array<{ item_id: string; item_name: string; quantity: number }> = [];
        const rawMaterials = utils.parseJSON<Array<{ item_id: string; quantity: number }>>((inventoryItem as any)?.raw_material_requirements) || [];

        for (const rm of rawMaterials) {
          const rmInventory = inventory.find(inv => inv.id === rm.item_id);
          const requiredRmQty = rm.quantity * requiredQuantity;

          if (rmInventory && rmInventory.available_quantity < requiredRmQty) {
            conflicts.push({
              type: 'inventory',
              orderId: order.id,
              orderNo: order.order_no,
              message: `订单 ${order.order_no} 原料不足: ${rmInventory.name} 需要 ${requiredRmQty}，现有 ${rmInventory.available_quantity}`,
            });
          }

          rawMaterialRequirements.push({
            item_id: rm.item_id,
            item_name: rmInventory?.name || '',
            quantity: requiredRmQty,
          });
        }

        const schedule: ProductionSchedule = {
          id: utils.generateId(),
          order_id: order.id,
          order_no: order.order_no,
          product_id: item.product_id,
          product_name: item.product_name,
          batch_no: utils.generateOrderNo('BATCH'),
          quantity: requiredQuantity,
          unit: item.unit,
          priority: order.status === 'urgent' ? 1 : 2,
          raw_material_required: utils.stringifyJSON(rawMaterialRequirements),
          cleaning_switch_time: cleaningTime,
          total_estimated_time: totalTimeMinutes,
          status: 'pending',
          planned_start_date: plannedStart.toISOString(),
          planned_end_date: plannedEnd.toISOString(),
          resource_conflicts: conflicts.length > 0 ? utils.stringifyJSON(conflicts) : undefined,
          created_at: utils.formatDateTime(),
        };

        schedules.push(schedule);

        const eqSchedules = equipmentSchedules.get(selectedEquipment.id) || [];
        eqSchedules.push(schedule);
        equipmentSchedules.set(selectedEquipment.id, eqSchedules);

        currentTime = plannedEnd;
        lastProductId = item.product_id;
      }
    }

    return { schedules, conflicts };
  } catch (error) {
    logger.error('生成生产排产计划失败', error);
    throw new Error(`生成生产排产计划失败: ${(error as Error).message}`);
  }
}

/**
 * 计算采摘员当日已分配工时
 * @param pickerId 采摘员ID
 * @param date 查询日期 (YYYY-MM-DD)
 * @returns 已分配工时 (小时)
 */
export async function calculatePickerWorkload(
  pickerId: string,
  date: string
): Promise<number> {
  try {
    if (!pickerId || !date) {
      throw new Error('采摘员ID和日期不能为空');
    }

    const assignments = query<PickerAssignment>(
      `SELECT pa.* FROM picker_assignments pa
       JOIN picking_plans pp ON pa.plan_id = pp.id
       WHERE pa.picker_id = ? AND DATE(pp.scheduled_date) = ? AND pa.status != 'cancelled'`,
      [pickerId, date]
    );

    return assignments.reduce((total, a) => total + (a.assigned_hours || 0), 0);
  } catch (error) {
    logger.error(`计算采摘员工作量失败: pickerId=${pickerId}, date=${date}`, error);
    return 0;
  }
}

/**
 * 自动生成采摘计划
 * @param fields 地块列表
 * @param orders 销售订单列表
 * @param pickers 采摘员列表
 * @returns 采摘计划列表和采摘员分配建议
 */
export async function generatePickingPlans(
  fields: Field[],
  orders: SalesOrder[],
  pickers: Picker[]
): Promise<PickingPlanResult> {
  const plans: PickingPlan[] = [];
  const assignments: PickerAssignmentSuggestion[] = [];
  const warnings: string[] = [];

  try {
    const pendingOrders = orders.filter(o => o.status === 'pending' || o.status === 'urgent');
    const fieldCrops = fields.filter(f => f.crop_id && f.planting_date && f.status === 'active');

    const fieldOrderDemand = new Map<string, { order: SalesOrder; quantity: number; urgentLevel: number }[]>();

    for (const order of pendingOrders) {
      const orderItems = utils.parseJSON<Array<{ product_id: string; product_name: string; quantity: number }>>(order.items) || [];
      const urgentLevel = order.status === 'urgent' ? 3 : order.status === 'pending' ? 2 : 1;

      for (const item of orderItems) {
        const matchingFields = fieldCrops.filter(f => f.crop_id === item.product_id);

        for (const field of matchingFields) {
          if (!fieldOrderDemand.has(field.id)) {
            fieldOrderDemand.set(field.id, []);
          }
          fieldOrderDemand.get(field.id)!.push({
            order,
            quantity: item.quantity,
            urgentLevel,
          });
        }
      }
    }

    const availablePickers = pickers.filter(p => p.status === 'active');
    const pickerDailyWorkload = new Map<string, number>();

    for (const picker of availablePickers) {
      pickerDailyWorkload.set(picker.id, 0);
    }

    const today = utils.formatDate();

    for (const field of fieldCrops) {
      const demands = fieldOrderDemand.get(field.id) || [];
      if (demands.length === 0) {
        continue;
      }

      const maxUrgentDemand = demands.reduce((max, d) => d.urgentLevel > max.urgentLevel ? d : max, demands[0]);

      const harvestDate = field.expected_harvest_date || await getExpectedHarvestDate(field.crop_id!, field.planting_date!);
      if (!harvestDate) {
        warnings.push(`地块 ${field.name} 无法计算收获日期`);
        continue;
      }

      const daysToHarvest = utils.getDaysDifference(today, harvestDate);
      const isReady = daysToHarvest <= 2;

      const expectedQuantity = field.area * 500;
      const totalDemand = demands.reduce((sum, d) => sum + d.quantity, 0);
      const pickingQuantity = Math.min(expectedQuantity, totalDemand);

      const plan: PickingPlan = {
        id: utils.generateId(),
        field_id: field.id,
        field_name: field.name,
        crop_id: field.crop_id,
        crop_name: field.crop_name,
        expected_quantity: pickingQuantity,
        unit: 'kg',
        maturity_date: harvestDate,
        urgent_level: isReady ? maxUrgentDemand.urgentLevel : 1,
        order_id: maxUrgentDemand.order.id,
        order_no: maxUrgentDemand.order.order_no,
        status: 'pending',
        scheduled_date: isReady ? today : harvestDate,
        estimated_duration: 0,
        created_at: utils.formatDateTime(),
      };

      const totalWorkHours = pickingQuantity / 50;
      plan.estimated_duration = Math.round(totalWorkHours * 100) / 100;

      let remainingHours = totalWorkHours;
      const sortedPickers = [...availablePickers].sort((a, b) => {
        const workloadA = pickerDailyWorkload.get(a.id) || 0;
        const workloadB = pickerDailyWorkload.get(b.id) || 0;
        return workloadA - workloadB;
      });

      for (const picker of sortedPickers) {
        if (remainingHours <= 0) break;

        const currentWorkload = pickerDailyWorkload.get(picker.id) || 0;
        const availableHours = picker.daily_work_hours_limit - currentWorkload;

        if (availableHours <= 0) continue;

        const assignedHours = Math.min(remainingHours, availableHours);
        const estimatedQuantity = Math.round(assignedHours * 50 * picker.efficiency);

        assignments.push({
          pickerId: picker.id,
          pickerName: picker.name,
          assignedHours: Math.round(assignedHours * 100) / 100,
          estimatedQuantity,
          efficiency: picker.efficiency,
        });

        pickerDailyWorkload.set(picker.id, currentWorkload + assignedHours);
        remainingHours -= assignedHours;
      }

      if (remainingHours > 0.1) {
        warnings.push(`地块 ${field.name} 采摘员不足，剩余 ${Math.round(remainingHours * 100) / 100} 工时未分配`);
      }

      plans.push(plan);
    }

    return { plans, assignments, warnings };
  } catch (error) {
    logger.error('生成采摘计划失败', error);
    throw new Error(`生成采摘计划失败: ${(error as Error).message}`);
  }
}

/**
 * 检查库存是否需要预警
 * @param item 库存项
 * @returns 预警结果，包含预警级别、当前库存、安全库存、阈值和建议补货量
 */
export function checkInventoryAlert(item: InventoryItem): InventoryAlertResult {
  const { available_quantity, safety_stock, name, sku } = item;

  const criticalThreshold = safety_stock * 0.5;
  const warningThreshold = safety_stock;

  let level: 'normal' | 'warning' | 'critical' = 'normal';
  let threshold = safety_stock;
  let message = '';

  if (available_quantity <= criticalThreshold) {
    level = 'critical';
    threshold = criticalThreshold;
    message = `库存 ${name} (${sku}) 严重不足，已低于安全库存的50%`;
  } else if (available_quantity <= warningThreshold) {
    level = 'warning';
    threshold = warningThreshold;
    message = `库存 ${name} (${sku}) 不足，已低于安全库存`;
  } else {
    message = `库存 ${name} (${sku}) 充足`;
  }

  const recommendedReplenishment = level === 'normal'
    ? 0
    : Math.max(0, safety_stock * 1.5 - available_quantity);

  return {
    level,
    currentQuantity: available_quantity,
    safetyStock: safety_stock,
    threshold: Math.round(threshold * 100) / 100,
    recommendedReplenishment: Math.round(recommendedReplenishment * 100) / 100,
    message,
  };
}

/**
 * 计算设备在指定时间段的利用率
 * @param equipmentId 设备ID
 * @param startDate 开始日期 (YYYY-MM-DD)
 * @param endDate 结束日期 (YYYY-MM-DD)
 * @returns 设备利用率结果，包含利用率、实际运行时长、可用时长和单位
 */
export async function calculateEquipmentUtilization(
  equipmentId: string,
  startDate: string,
  endDate: string
): Promise<EquipmentUtilizationResult | null> {
  try {
    if (!equipmentId || !startDate || !endDate) {
      throw new Error('设备ID、开始日期和结束日期不能为空');
    }

    const equipmentResults = query<Equipment>('SELECT * FROM equipment WHERE id = ?', [equipmentId]);
    if (equipmentResults.length === 0) {
      logger.warn(`设备不存在: ${equipmentId}`);
      return null;
    }

    const equipment = equipmentResults[0];
    const days = utils.getDaysDifference(startDate, endDate) + 1;
    const availableHours = days * (equipment.daily_available_hours || 8);

    const telemetryData = query<{ timestamp: string; is_running: number }>(
      `SELECT timestamp, is_running FROM machinery_telemetry
       WHERE machinery_id = ? AND DATE(timestamp) BETWEEN ? AND ?
       ORDER BY timestamp ASC`,
      [equipmentId, startDate, endDate]
    );

    let actualRunningHours = 0;

    if (telemetryData.length >= 2) {
      for (let i = 1; i < telemetryData.length; i++) {
        const prev = telemetryData[i - 1];
        const curr = telemetryData[i];

        if (prev.is_running === 1) {
          const diffMs = new Date(curr.timestamp).getTime() - new Date(prev.timestamp).getTime();
          actualRunningHours += diffMs / (1000 * 60 * 60);
        }
      }
    } else {
      const schedules = query<ProductionSchedule>(
        `SELECT planned_start_date, planned_end_date, actual_start_date, actual_end_date
         FROM production_schedules
         WHERE id LIKE ? AND DATE(COALESCE(actual_start_date, planned_start_date)) BETWEEN ? AND ?`,
        [`%${equipmentId}%`, startDate, endDate]
      );

      for (const schedule of schedules) {
        const start = schedule.actual_start_date || schedule.planned_start_date;
        const end = schedule.actual_end_date || schedule.planned_end_date;

        if (start && end) {
          const diffMs = new Date(end).getTime() - new Date(start).getTime();
          actualRunningHours += diffMs / (1000 * 60 * 60);
        }
      }
    }

    actualRunningHours = Math.min(actualRunningHours, availableHours);
    const utilizationRate = availableHours > 0
      ? Math.round((actualRunningHours / availableHours) * 10000) / 100
      : 0;

    return {
      utilizationRate,
      actualRunningHours: Math.round(actualRunningHours * 100) / 100,
      availableHours: Math.round(availableHours * 100) / 100,
      unit: '%',
    };
  } catch (error) {
    logger.error(`计算设备利用率失败: equipmentId=${equipmentId}, startDate=${startDate}, endDate=${endDate}`, error);
    return null;
  }
}

/**
 * 计算地块生产成本
 * @param fieldId 地块ID
 * @param startDate 开始日期 (YYYY-MM-DD)
 * @param endDate 结束日期 (YYYY-MM-DD)
 * @returns 成本核算结果，包含总成本和各项明细
 */
export async function calculateFieldCost(
  fieldId: string,
  startDate: string,
  endDate: string
): Promise<CostResult | null> {
  try {
    if (!fieldId || !startDate || !endDate) {
      throw new Error('地块ID、开始日期和结束日期不能为空');
    }

    const field = await getFieldInfo(fieldId);
    if (!field) {
      logger.warn(`地块不存在: ${fieldId}`);
      return null;
    }

    const details: CostDetail[] = [];
    let totalCost = 0;

    const irrigationPlans = query(
      `SELECT * FROM irrigation_plans
       WHERE field_id = ? AND date BETWEEN ? AND ? AND status = 'completed'`,
      [fieldId, startDate, endDate]
    );

    for (const plan of irrigationPlans) {
      const fertilizers = utils.parseJSON<Array<{ name: string; quantity: number; cost: number }>>((plan as any).fertilizers) || [];
      for (const fert of fertilizers) {
        const cost = fert.cost || fert.quantity * 5;
        details.push({
          category: '化肥',
          description: `${plan.date} 灌溉施肥 - ${fert.name}`,
          amount: Math.round(cost * 100) / 100,
        });
        totalCost += cost;
      }

      const waterCost = (plan as any).irrigation_amount * 2;
      if (waterCost > 0) {
        details.push({
          category: '灌溉',
          description: `${plan.date} 灌溉用水`,
          amount: Math.round(waterCost * 100) / 100,
        });
        totalCost += waterCost;
      }
    }

    const seedCost = field.area * 100;
    details.push({
      category: '种子',
      description: `${field.crop_name || '作物'} 种子费用`,
      amount: Math.round(seedCost * 100) / 100,
    });
    totalCost += seedCost;

    const pesticideCost = field.area * 50;
    details.push({
      category: '农药',
      description: '病虫害防治费用',
      amount: Math.round(pesticideCost * 100) / 100,
    });
    totalCost += pesticideCost;

    const laborCost = field.area * 200;
    details.push({
      category: '人工',
      description: '田间管理人工费用',
      amount: Math.round(laborCost * 100) / 100,
    });
    totalCost += laborCost;

    const machineryCost = field.area * 80;
    details.push({
      category: '农机',
      description: '农机作业费用',
      amount: Math.round(machineryCost * 100) / 100,
    });
    totalCost += machineryCost;

    return {
      totalCost: Math.round(totalCost * 100) / 100,
      details,
      unit: '元',
    };
  } catch (error) {
    logger.error(`计算地块生产成本失败: fieldId=${fieldId}, startDate=${startDate}, endDate=${endDate}`, error);
    return null;
  }
}

/**
 * 计算产品加工成本
 * @param batchNo 生产批次号
 * @returns 成本核算结果，包含总成本和各项明细
 */
export async function calculateProductCost(
  batchNo: string
): Promise<CostResult | null> {
  try {
    if (!batchNo) {
      throw new Error('批次号不能为空');
    }

    const schedules = query<ProductionSchedule>(
      'SELECT * FROM production_schedules WHERE batch_no = ?',
      [batchNo]
    );

    if (schedules.length === 0) {
      logger.warn(`生产批次不存在: ${batchNo}`);
      return null;
    }

    const schedule = schedules[0];
    const details: CostDetail[] = [];
    let totalCost = 0;

    const rawMaterials = utils.parseJSON<Array<{ item_id: string; item_name: string; quantity: number }>>(schedule.raw_material_required) || [];

    for (const rm of rawMaterials) {
      const inventoryItems = query<InventoryItem>(
        'SELECT * FROM inventory_items WHERE id = ?',
        [rm.item_id]
      );

      const unitPrice = (inventoryItems[0] as any)?.price || 10;
      const cost = rm.quantity * unitPrice;

      details.push({
        category: '原料',
        description: rm.item_name,
        amount: Math.round(cost * 100) / 100,
      });
      totalCost += cost;
    }

    const processTimeHours = (schedule.total_estimated_time || 0) / 60;
    const laborCost = processTimeHours * 50;
    details.push({
      category: '人工',
      description: '生产人工成本',
      amount: Math.round(laborCost * 100) / 100,
    });
    totalCost += laborCost;

    const equipmentDepreciation = processTimeHours * 30;
    details.push({
      category: '设备折旧',
      description: '生产设备折旧费用',
      amount: Math.round(equipmentDepreciation * 100) / 100,
    });
    totalCost += equipmentDepreciation;

    const energyCost = processTimeHours * 20;
    details.push({
      category: '能耗',
      description: '水电能耗费用',
      amount: Math.round(energyCost * 100) / 100,
    });
    totalCost += energyCost;

    const qualityCost = schedule.quantity * 2;
    details.push({
      category: '质检',
      description: '质量检验费用',
      amount: Math.round(qualityCost * 100) / 100,
    });
    totalCost += qualityCost;

    if (schedule.cleaning_switch_time > 0) {
      const cleaningCost = (schedule.cleaning_switch_time / 60) * 40;
      details.push({
        category: '清洗',
        description: '设备清洗切换费用',
        amount: Math.round(cleaningCost * 100) / 100,
      });
      totalCost += cleaningCost;
    }

    return {
      totalCost: Math.round(totalCost * 100) / 100,
      details,
      unit: '元',
    };
  } catch (error) {
    logger.error(`计算产品加工成本失败: batchNo=${batchNo}`, error);
    return null;
  }
}

export default {
  getGrowthStage,
  getWaterRequirement,
  getFertilizerRequirement,
  getExpectedHarvestDate,
  calculateCleaningTime,
  generateProductionSchedules,
  calculatePickerWorkload,
  generatePickingPlans,
  checkInventoryAlert,
  calculateEquipmentUtilization,
  calculateFieldCost,
  calculateProductCost,
};
