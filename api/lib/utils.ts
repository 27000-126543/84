import { v4 as uuidv4 } from 'uuid';
import { PaginationParams } from './types.js';

export function generateId(): string {
  return uuidv4();
}

export function formatDate(date: Date | string = new Date()): string {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateTime(date: Date | string = new Date()): string {
  const d = new Date(date);
  return d.toISOString().replace('T', ' ').substring(0, 19);
}

export function buildPaginationQuery(
  baseSql: string,
  params: PaginationParams,
  defaultSortBy: string = 'created_at',
  defaultSortOrder: 'asc' | 'desc' = 'desc'
): { sql: string; countSql: string; limit: number; offset: number } {
  const page = params.page || 1;
  const pageSize = params.pageSize || 20;
  const sortBy = params.sortBy || defaultSortBy;
  const sortOrder = params.sortOrder || defaultSortOrder;

  const limit = pageSize;
  const offset = (page - 1) * pageSize;

  const sql = `${baseSql} ORDER BY ${sortBy} ${sortOrder} LIMIT ? OFFSET ?`;
  const countSql = baseSql.replace(/SELECT.*FROM/, 'SELECT COUNT(*) as count FROM').replace(/ORDER BY.*/, '');

  return { sql, countSql, limit, offset };
}

export function parseJSON<T = unknown>(data: string | null | undefined): T | null {
  if (!data) return null;
  try {
    return JSON.parse(data) as T;
  } catch {
    return null;
  }
}

export function stringifyJSON(data: unknown): string {
  return JSON.stringify(data);
}

export function calculatePaginationResult<T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number
) {
  return {
    data,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  };
}

export function getDaysDifference(date1: string | Date, date2: string | Date): number {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  const diffTime = Math.abs(d2.getTime() - d1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

export function addDays(date: string | Date, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

export function generateOrderNo(prefix: string): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  return `${prefix}${year}${month}${day}${random}`;
}

export function validateRequired<T extends Record<string, unknown>>(
  obj: T,
  requiredFields: (keyof T)[]
): { valid: boolean; missing: string[] } {
  const missing: string[] = [];
  for (const field of requiredFields) {
    if (obj[field] === undefined || obj[field] === null || obj[field] === '') {
      missing.push(field as string);
    }
  }
  return { valid: missing.length === 0, missing };
}

export function isToday(dateStr: string): boolean {
  const today = formatDate();
  return dateStr.startsWith(today);
}

export function isOverdue(dateStr: string): boolean {
  const today = new Date(formatDate());
  const date = new Date(dateStr);
  return date < today;
}

export default {
  generateId,
  formatDate,
  formatDateTime,
  buildPaginationQuery,
  parseJSON,
  stringifyJSON,
  calculatePaginationResult,
  getDaysDifference,
  addDays,
  generateOrderNo,
  validateRequired,
  isToday,
  isOverdue,
};
