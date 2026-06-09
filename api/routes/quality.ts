import { Router, type Response } from 'express';
import { z } from 'zod';
import { query, execute, beginTransaction, commitTransaction, rollbackTransaction } from '../lib/database.js';
import { authenticateToken, requireRoles, type AuthRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/logger.js';
import { generateId, buildPaginationQuery } from '../lib/utils.js';
import { QualityInspection, DefectItem, ApiResponse } from '../lib/types.js';

const router = Router();

const createInspectionSchema = z.object({
  type: z.string().min(1, '质检类型不能为空'),
  reference_id: z.string().min(1, '关联ID不能为空'),
  reference_no: z.string().min(1, '关联编号不能为空'),
  product_name: z.string().optional(),
  batch_no: z.string().optional(),
  quantity: z.number().min(0, '数量不能为负数').optional(),
  sample_quantity: z.number().min(0, '抽检数量不能为负数').optional(),
  inspection_items: z.string().optional(),
  overall_result: z.string().min(1, '质检结果不能为空'),
  inspector_id: z.string().min(1, '质检员ID不能为空'),
  inspector_name: z.string().min(1, '质检员姓名不能为空'),
  inspection_time: z.string().min(1, '质检时间不能为空'),
  photos: z.string().optional(),
  remarks: z.string().optional(),
  defect_quantity: z.number().min(0, '不合格品数量不能为负数').default(0),
  defect_description: z.string().optional(),
  defect_type: z.string().optional(),
  defect_severity: z.string().default('minor'),
});

const updateInspectionSchema = z.object({
  type: z.string().min(1, '质检类型不能为空').optional(),
  reference_id: z.string().min(1, '关联ID不能为空').optional(),
  reference_no: z.string().min(1, '关联编号不能为空').optional(),
  product_name: z.string().optional(),
  batch_no: z.string().optional(),
  quantity: z.number().min(0, '数量不能为负数').optional(),
  sample_quantity: z.number().min(0, '抽检数量不能为负数').optional(),
  inspection_items: z.string().optional(),
  overall_result: z.string().min(1, '质检结果不能为空').optional(),
  inspection_time: z.string().min(1, '质检时间不能为空').optional(),
  photos: z.string().optional(),
  remarks: z.string().optional(),
});

const reInspectSchema = z.object({
  inspector_id: z.string().min(1, '质检员ID不能为空'),
  inspector_name: z.string().min(1, '质检员姓名不能为空'),
  inspection_time: z.string().min(1, '质检时间不能为空'),
  overall_result: z.string().min(1, '复检结果不能为空'),
  inspection_items: z.string().optional(),
  remarks: z.string().optional(),
});

const handleDefectSchema = z.object({
  handling_method: z.string().min(1, '处理方式不能为空'),
  handler_id: z.string().min(1, '处理人ID不能为空'),
  handler_name: z.string().min(1, '处理人姓名不能为空'),
  remarks: z.string().optional(),
});

router.get('/inspections', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { type, result, startDate, endDate, page, pageSize, sortBy, sortOrder } = req.query;

    let baseSql = 'SELECT * FROM quality_inspections WHERE 1=1';
    const params: unknown[] = [];

    if (type) {
      baseSql += ' AND type = ?';
      params.push(type);
    }
    if (result) {
      baseSql += ' AND overall_result = ?';
      params.push(result);
    }
    if (startDate) {
      baseSql += ' AND inspection_time >= ?';
      params.push(startDate);
    }
    if (endDate) {
      baseSql += ' AND inspection_time <= ?';
      params.push(endDate);
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? Number(page) : 1,
        pageSize: pageSize ? Number(pageSize) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'inspection_time',
      'desc'
    );

    const countResult = query<{ count: number }>(countSql, params);
    const total = countResult[0]?.count || 0;

    const data = query<QualityInspection>(sql, [...params, limit, offset]);

    await logSystemAction(
      user.id,
      user.real_name,
      'query_inspection_list',
      'quality',
      `查询质检记录列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    );

    res.json({
      success: true,
      data,
      total,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    } as ApiResponse<QualityInspection[]>);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询质检记录列表失败',
    });
  }
});

router.get('/inspections/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const inspections = query<QualityInspection>(
      'SELECT * FROM quality_inspections WHERE id = ?',
      [id]
    );

    if (inspections.length === 0) {
      res.status(404).json({
        success: false,
        error: '质检记录不存在',
      });
      return;
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'query_inspection_detail',
      'quality',
      `查询质检记录详情: ${id}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    );

    res.json({
      success: true,
      data: inspections[0],
    } as ApiResponse<QualityInspection>);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取质检记录详情失败',
    });
  }
});

router.post('/inspections', authenticateToken, requireRoles('admin', 'quality_inspector'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const validation = createInspectionSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      });
      return;
    }

    const {
      type,
      reference_id,
      reference_no,
      product_name,
      batch_no,
      quantity,
      sample_quantity,
      inspection_items,
      overall_result,
      inspector_id,
      inspector_name,
      inspection_time,
      photos,
      remarks,
      defect_quantity,
      defect_description,
      defect_type,
      defect_severity,
    } = validation.data;

    beginTransaction();

    const inspectionId = generateId();

    execute(
      `INSERT INTO quality_inspections (
        id, type, reference_id, reference_no, product_name, batch_no,
        quantity, sample_quantity, inspection_items, overall_result,
        inspector_id, inspector_name, inspection_time, photos, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        inspectionId,
        type,
        reference_id,
        reference_no,
        product_name || null,
        batch_no || null,
        quantity || null,
        sample_quantity || null,
        inspection_items || null,
        overall_result,
        inspector_id,
        inspector_name,
        inspection_time,
        photos || null,
        remarks || null,
      ]
    );

    let defectId: string | null = null;
    if (defect_quantity > 0) {
      defectId = generateId();
      execute(
        `INSERT INTO defect_items (
          id, inspection_id, product_name, batch_no, quantity, defect_description,
          defect_type, severity, status, remarks, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          defectId,
          inspectionId,
          product_name || null,
          batch_no || null,
          defect_quantity,
          defect_description || null,
          defect_type || null,
          defect_severity,
          'pending',
          remarks || null,
        ]
      );
    }

    commitTransaction();

    await logSystemAction(
      user.id,
      user.real_name,
      'create_inspection',
      'quality',
      `录入质检记录: ${inspectionId}${defectId ? `，关联不合格品: ${defectId}` : ''}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    );

    res.status(201).json({
      success: true,
      data: { id: inspectionId, defect_id: defectId },
      message: '质检记录录入成功',
    } as ApiResponse<{ id: string; defect_id: string | null }>);
  } catch (error) {
    rollbackTransaction();
    res.status(500).json({
      success: false,
      error: '质检记录录入失败',
    });
  }
});

router.put('/inspections/:id', authenticateToken, requireRoles('admin', 'quality_inspector'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const existingInspections = query<QualityInspection>(
      'SELECT * FROM quality_inspections WHERE id = ?',
      [id]
    );

    if (existingInspections.length === 0) {
      res.status(404).json({
        success: false,
        error: '质检记录不存在',
      });
      return;
    }

    const validation = updateInspectionSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      });
      return;
    }

    const updateFields: string[] = [];
    const updateParams: unknown[] = [];

    Object.entries(validation.data).forEach(([key, value]) => {
      if (value !== undefined) {
        updateFields.push(`${key} = ?`);
        updateParams.push(value);
      }
    });

    if (updateFields.length > 0) {
      execute(
        `UPDATE quality_inspections SET ${updateFields.join(', ')} WHERE id = ?`,
        [...updateParams, id]
      );
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'update_inspection',
      'quality',
      `更新质检记录: ${id}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    );

    res.json({
      success: true,
      message: '质检记录更新成功',
    } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '质检记录更新失败',
    });
  }
});

router.delete('/inspections/:id', authenticateToken, requireRoles('admin', 'quality_inspector'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const existingInspections = query<QualityInspection>(
      'SELECT * FROM quality_inspections WHERE id = ?',
      [id]
    );

    if (existingInspections.length === 0) {
      res.status(404).json({
        success: false,
        error: '质检记录不存在',
      });
      return;
    }

    beginTransaction();

    execute('DELETE FROM defect_items WHERE inspection_id = ?', [id]);
    execute('DELETE FROM quality_inspections WHERE id = ?', [id]);

    commitTransaction();

    await logSystemAction(
      user.id,
      user.real_name,
      'delete_inspection',
      'quality',
      `删除质检记录: ${id}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    );

    res.json({
      success: true,
      message: '质检记录删除成功',
    } as ApiResponse);
  } catch (error) {
    rollbackTransaction();
    res.status(500).json({
      success: false,
      error: '质检记录删除失败',
    });
  }
});

router.get('/defects', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { severity, status, page, pageSize, sortBy, sortOrder } = req.query;

    let baseSql = 'SELECT * FROM defect_items WHERE 1=1';
    const params: unknown[] = [];

    if (severity) {
      baseSql += ' AND severity = ?';
      params.push(severity);
    }
    if (status) {
      baseSql += ' AND status = ?';
      params.push(status);
    }

    const { sql, countSql, limit, offset } = buildPaginationQuery(
      baseSql,
      {
        page: page ? Number(page) : 1,
        pageSize: pageSize ? Number(pageSize) : 20,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
      },
      'created_at',
      'desc'
    );

    const countResult = query<{ count: number }>(countSql, params);
    const total = countResult[0]?.count || 0;

    const data = query<DefectItem>(sql, [...params, limit, offset]);

    await logSystemAction(
      user.id,
      user.real_name,
      'query_defect_list',
      'quality',
      `查询不合格品列表，共${total}条记录`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    );

    res.json({
      success: true,
      data,
      total,
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 20,
    } as ApiResponse<DefectItem[]>);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '查询不合格品列表失败',
    });
  }
});

router.get('/defects/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const defects = query<DefectItem>(
      'SELECT * FROM defect_items WHERE id = ?',
      [id]
    );

    if (defects.length === 0) {
      res.status(404).json({
        success: false,
        error: '不合格品记录不存在',
      });
      return;
    }

    await logSystemAction(
      user.id,
      user.real_name,
      'query_defect_detail',
      'quality',
      `查询不合格品详情: ${id}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify({ id })
    );

    res.json({
      success: true,
      data: defects[0],
    } as ApiResponse<DefectItem>);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取不合格品详情失败',
    });
  }
});

router.post('/defects/:id/re-inspect', authenticateToken, requireRoles('admin', 'quality_inspector'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const defects = query<DefectItem>(
      'SELECT * FROM defect_items WHERE id = ?',
      [id]
    );

    if (defects.length === 0) {
      res.status(404).json({
        success: false,
        error: '不合格品记录不存在',
      });
      return;
    }

    const defect = defects[0];

    const validation = reInspectSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      });
      return;
    }

    const {
      inspector_id,
      inspector_name,
      inspection_time,
      overall_result,
      inspection_items,
      remarks,
    } = validation.data;

    beginTransaction();

    const inspectionId = generateId();

    execute(
      `INSERT INTO quality_inspections (
        id, type, reference_id, reference_no, product_name, batch_no,
        quantity, sample_quantity, inspection_items, overall_result,
        inspector_id, inspector_name, inspection_time, remarks, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        inspectionId,
        're_inspection',
        defect.id,
        defect.id,
        defect.product_name || null,
        defect.batch_no || null,
        defect.quantity,
        defect.quantity,
        inspection_items || null,
        overall_result,
        inspector_id,
        inspector_name,
        inspection_time,
        remarks || null,
      ]
    );

    execute(
      `UPDATE defect_items SET 
        re_inspection_id = ?, 
        re_inspection_result = ?, 
        status = ?
      WHERE id = ?`,
      [
        inspectionId,
        overall_result,
        overall_result === 'qualified' ? 'resolved' : 'rejected',
        id,
      ]
    );

    commitTransaction();

    await logSystemAction(
      user.id,
      user.real_name,
      're_inspect_defect',
      'quality',
      `申请复检不合格品: ${id}，复检记录: ${inspectionId}，结果: ${overall_result}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    );

    res.json({
      success: true,
      data: { id: inspectionId },
      message: '复检记录创建成功',
    } as ApiResponse<{ id: string }>);
  } catch (error) {
    rollbackTransaction();
    res.status(500).json({
      success: false,
      error: '复检申请失败',
    });
  }
});

router.post('/defects/:id/handle', authenticateToken, requireRoles('admin', 'quality_inspector'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { id } = req.params;

    const defects = query<DefectItem>(
      'SELECT * FROM defect_items WHERE id = ?',
      [id]
    );

    if (defects.length === 0) {
      res.status(404).json({
        success: false,
        error: '不合格品记录不存在',
      });
      return;
    }

    const validation = handleDefectSchema.safeParse(req.body);
    if (!validation.success) {
      res.status(400).json({
        success: false,
        error: validation.error.errors[0].message,
      });
      return;
    }

    const { handling_method, handler_id, handler_name, remarks } = validation.data;

    execute(
      `UPDATE defect_items SET 
        handling_method = ?, 
        handler_id = ?, 
        handler_name = ?, 
        handled_at = CURRENT_TIMESTAMP, 
        status = 'handled',
        remarks = ?
      WHERE id = ?`,
      [
        handling_method,
        handler_id,
        handler_name,
        remarks || defects[0].remarks || null,
        id,
      ]
    );

    await logSystemAction(
      user.id,
      user.real_name,
      'handle_defect',
      'quality',
      `处理不合格品: ${id}，处理方式: ${handling_method}`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.body)
    );

    res.json({
      success: true,
      message: '不合格品处理成功',
    } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '不合格品处理失败',
    });
  }
});

router.get('/statistics', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { startDate, endDate } = req.query;

    let sqlCondition = 'WHERE 1=1';
    const params: unknown[] = [];

    if (startDate) {
      sqlCondition += ' AND inspection_time >= ?';
      params.push(startDate);
    }
    if (endDate) {
      sqlCondition += ' AND inspection_time <= ?';
      params.push(endDate);
    }

    const totalResult = query<{ count: number }>(
      `SELECT COUNT(*) as count FROM quality_inspections ${sqlCondition}`,
      params
    );
    const totalInspections = totalResult[0]?.count || 0;

    const qualifiedResult = query<{ count: number }>(
      `SELECT COUNT(*) as count FROM quality_inspections ${sqlCondition} AND overall_result = 'qualified'`,
      params
    );
    const qualifiedCount = qualifiedResult[0]?.count || 0;

    const unqualifiedResult = query<{ count: number }>(
      `SELECT COUNT(*) as count FROM quality_inspections ${sqlCondition} AND overall_result = 'unqualified'`,
      params
    );
    const unqualifiedCount = unqualifiedResult[0]?.count || 0;

    const defectTypeResult = query<{ defect_type: string | null; count: number }>(
      `SELECT di.defect_type, COUNT(*) as count 
       FROM defect_items di
       JOIN quality_inspections qi ON di.inspection_id = qi.id
       ${sqlCondition.replace('WHERE ', 'WHERE qi.')}
       GROUP BY di.defect_type`,
      params
    );

    const severityResult = query<{ severity: string; count: number }>(
      `SELECT di.severity, COUNT(*) as count 
       FROM defect_items di
       JOIN quality_inspections qi ON di.inspection_id = qi.id
       ${sqlCondition.replace('WHERE ', 'WHERE qi.')}
       GROUP BY di.severity`,
      params
    );

    const passRate = totalInspections > 0 ? ((qualifiedCount / totalInspections) * 100).toFixed(2) : '0.00';
    const failRate = totalInspections > 0 ? ((unqualifiedCount / totalInspections) * 100).toFixed(2) : '0.00';

    const defectTypeDistribution = defectTypeResult.map(item => ({
      type: item.defect_type || '其他',
      count: item.count,
    }));

    const severityDistribution = severityResult.map(item => ({
      severity: item.severity,
      count: item.count,
    }));

    await logSystemAction(
      user.id,
      user.real_name,
      'query_quality_statistics',
      'quality',
      `查询质检统计数据`,
      req.ip || '',
      req.headers['user-agent'] || '',
      JSON.stringify(req.query)
    );

    res.json({
      success: true,
      data: {
        total_inspections: totalInspections,
        qualified_count: qualifiedCount,
        unqualified_count: unqualifiedCount,
        pass_rate: parseFloat(passRate),
        fail_rate: parseFloat(failRate),
        defect_type_distribution: defectTypeDistribution,
        severity_distribution: severityDistribution,
      },
    } as ApiResponse);
  } catch (error) {
    res.status(500).json({
      success: false,
      error: '获取质检统计数据失败',
    });
  }
});

export default router;
