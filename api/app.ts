import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import helmet from 'helmet'
import morgan from 'morgan'
import { initDatabase } from './lib/database.js'
import logger from './lib/logger.js'
import { requestLogger } from './middleware/logger.js'
import authRoutes from './routes/auth.js'
import commonRoutes from './routes/common.js'
import fieldRoutes from './routes/fields.js'
import irrigationRoutes from './routes/irrigation.js'
import machineryRoutes from './routes/machinery.js'
import inventoryRoutes from './routes/inventory.js'
import pickingRoutes from './routes/picking.js'
import productionRoutes from './routes/production.js'
import qualityRoutes from './routes/quality.js'
import salesRoutes from './routes/sales.js'
import statisticsRoutes from './routes/statistics.js'
import systemRoutes from './routes/system.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config()

const app: express.Application = express()

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}))

app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  credentials: true,
}))

app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

app.use(morgan('combined', {
  stream: {
    write: (message: string) => logger.info(message.trim()),
  },
}))

app.use(requestLogger)

let dbInitialized = false

app.use(async (req: Request, res: Response, next: NextFunction) => {
  if (!dbInitialized) {
    try {
      await initDatabase()
      dbInitialized = true
      logger.info('数据库初始化完成')
    } catch (error) {
      logger.error('数据库初始化失败:', error)
      res.status(500).json({
        success: false,
        error: '数据库初始化失败',
      })
      return
    }
  }
  next()
})

app.use('/api/auth', authRoutes)
app.use('/api/common', commonRoutes)
app.use('/api/fields', fieldRoutes)
app.use('/api/irrigation', irrigationRoutes)
app.use('/api/machinery', machineryRoutes)
app.use('/api/inventory', inventoryRoutes)
app.use('/api/picking', pickingRoutes)
app.use('/api/production', productionRoutes)
app.use('/api/quality', qualityRoutes)
app.use('/api/sales', salesRoutes)
app.use('/api/statistics', statisticsRoutes)
app.use('/api/system', systemRoutes)

app.use(
  '/api/health',
  (req: Request, res: Response): void => {
    res.status(200).json({
      success: true,
      message: 'ok',
      timestamp: new Date().toISOString(),
      dbInitialized,
    })
  },
)

app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('服务器错误:', error)
  res.status(500).json({
    success: false,
    error: '服务器内部错误',
    message: error.message,
  })
})

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API不存在',
    path: req.path,
  })
})

export default app
