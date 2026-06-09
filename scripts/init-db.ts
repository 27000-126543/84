import { initDatabase, query, saveDatabase } from '../api/lib/database.js'
import logger from '../api/lib/logger.js'

async function main() {
  try {
    logger.info('开始初始化数据库...')
    
    const db = await initDatabase()
    
    logger.info('数据库初始化完成，开始验证数据...')
    
    const userCount = query<{ count: number }>('SELECT COUNT(*) as count FROM users')
    logger.info(`用户表记录数: ${userCount[0].count}`)
    
    const fieldCount = query<{ count: number }>('SELECT COUNT(*) as count FROM fields')
    logger.info(`地块表记录数: ${fieldCount[0].count}`)
    
    const cropCount = query<{ count: number }>('SELECT COUNT(*) as count FROM crops')
    logger.info(`作物表记录数: ${cropCount[0].count}`)
    
    const machineryCount = query<{ count: number }>('SELECT COUNT(*) as count FROM machinery')
    logger.info(`农机表记录数: ${machineryCount[0].count}`)
    
    const inventoryCount = query<{ count: number }>('SELECT COUNT(*) as count FROM inventory_items')
    logger.info(`库存表记录数: ${inventoryCount[0].count}`)
    
    const users = query<{ id: string; username: string; real_name: string; role: string }>(
      'SELECT id, username, real_name, role FROM users'
    )
    logger.info('用户列表:')
    users.forEach(u => {
      logger.info(`  - ${u.username} (${u.real_name}) - 角色: ${u.role}`)
    })
    
    const fields = query<{ id: string; code: string; name: string; area: number; crop_name: string }>(
      'SELECT id, code, name, area, crop_name FROM fields'
    )
    logger.info('地块列表:')
    fields.forEach(f => {
      logger.info(`  - ${f.code} ${f.name} - 面积: ${f.area}亩 - 作物: ${f.crop_name || '未种植'}`)
    })
    
    const plans = query<{ id: string; date: string; field_name: string; status: string }>(
      'SELECT id, date, field_name, status FROM irrigation_plans ORDER BY date DESC'
    )
    logger.info('灌溉施肥方案:')
    plans.forEach(p => {
      logger.info(`  - ${p.date} - ${p.field_name} - 状态: ${p.status}`)
    })
    
    await saveDatabase()
    logger.info('数据库已保存到文件')
    
    logger.info('✅ 数据库初始化和验证完成!')
    
  } catch (error) {
    logger.error('❌ 数据库初始化失败:', error)
    process.exit(1)
  }
}

main()
