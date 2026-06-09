import { Request, Response, NextFunction } from 'express';
import logger from '../lib/logger.js';
import { execute } from '../lib/database.js';
import { v4 as uuidv4 } from 'uuid';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const { method, originalUrl, ip, headers } = req;
  
  logger.info(`请求开始: ${method} ${originalUrl}`, {
    ip,
    userAgent: headers['user-agent'],
  });

  res.on('finish', () => {
    const duration = Date.now() - start;
    const { statusCode } = res;
    
    logger.info(`请求完成: ${method} ${originalUrl} ${statusCode} (${duration}ms)`, {
      duration,
      statusCode,
    });
  });

  res.on('error', (error) => {
    const duration = Date.now() - start;
    logger.error(`请求错误: ${method} ${originalUrl}`, {
      error: error.message,
      duration,
    });
  });

  next();
}

export async function logSystemAction(
  userId: string | undefined,
  userName: string | undefined,
  action: string,
  module: string,
  description: string,
  ip: string,
  userAgent: string,
  requestParams?: string,
  responseData?: string,
  status: string = 'success',
  errorMessage?: string
): Promise<void> {
  try {
    const id = uuidv4();
    execute(
      `INSERT INTO system_logs (
        id, user_id, user_name, action, module, description, 
        ip_address, user_agent, request_params, response_data, 
        status, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
      [
        id,
        userId || null,
        userName || null,
        action,
        module,
        description,
        ip,
        userAgent,
        requestParams || null,
        responseData || null,
        status,
        errorMessage || null,
      ]
    );
  } catch (error) {
    logger.error('记录系统日志失败:', error);
  }
}
