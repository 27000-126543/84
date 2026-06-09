import { createServer } from 'http'
import { Server as SocketIOServer } from 'socket.io'
import app from './app.js'
import logger from './lib/logger.js'
import { initDatabase } from './lib/database.js'
import { initCronJobs, stopCronJobs } from './services/cronService.js'

const PORT = process.env.PORT || 3001

const server = createServer(app)

const io = new SocketIOServer(server, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  },
})

io.on('connection', (socket) => {
  logger.info(`WebSocket连接: ${socket.id}`)
  
  socket.on('machinery:subscribe', (machineryId) => {
    socket.join(`machinery:${machineryId}`)
    logger.info(`设备 ${machineryId} 订阅成功`)
  })

  socket.on('machinery:unsubscribe', (machineryId) => {
    socket.leave(`machinery:${machineryId}`)
    logger.info(`设备 ${machineryId} 取消订阅`)
  })

  socket.on('field:subscribe', (fieldId) => {
    socket.join(`field:${fieldId}`)
    logger.info(`地块 ${fieldId} 订阅成功`)
  })

  socket.on('field:unsubscribe', (fieldId) => {
    socket.leave(`field:${fieldId}`)
    logger.info(`地块 ${fieldId} 取消订阅`)
  })

  socket.on('disconnect', () => {
    logger.info(`WebSocket断开: ${socket.id}`)
  })
})

async function startServer() {
  try {
    logger.info('正在初始化数据库...')
    await initDatabase()
    logger.info('数据库初始化完成')

    logger.info('正在启动定时任务...')
    initCronJobs()
    logger.info('定时任务启动完成')

    server.listen(PORT, () => {
      logger.info(`服务器启动成功，端口: ${PORT}`)
      logger.info(`API地址: http://localhost:${PORT}/api`)
      logger.info(`健康检查: http://localhost:${PORT}/api/health`)
    })
  } catch (error) {
    logger.error('服务器启动失败:', error)
    process.exit(1)
  }
}

process.on('SIGTERM', () => {
  logger.info('收到SIGTERM信号，正在关闭服务器...')
  logger.info('正在停止定时任务...')
  stopCronJobs()
  logger.info('定时任务已停止')
  server.close(() => {
    logger.info('服务器已关闭')
    process.exit(0)
  })
})

process.on('SIGINT', () => {
  logger.info('收到SIGINT信号，正在关闭服务器...')
  logger.info('正在停止定时任务...')
  stopCronJobs()
  logger.info('定时任务已停止')
  server.close(() => {
    logger.info('服务器已关闭')
    process.exit(0)
  })
})

startServer()

export { io }
export default app
