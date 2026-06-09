import initSqlJs, { Database, SqlJsStatic } from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let SQL: SqlJsStatic | null = null;
let db: Database | null = null;

const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'agriculture.db');
const MIGRATIONS_DIR = path.resolve(__dirname, '../../migrations');

export async function initDatabase(): Promise<Database> {
  if (db) return db;

  if (!SQL) {
    SQL = await initSqlJs({
      locateFile: (file: string) => 
        path.join(__dirname, '../../node_modules/sql.js/dist', file)
    });
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    const buffer = fs.readFileSync(DB_FILE);
    db = new SQL.Database(buffer);
    console.log('Database loaded from file');
  } else {
    db = new SQL.Database();
    console.log('New database created');
    await runMigrations(db);
    await saveDatabase(db);
  }

  return db;
}

export function getDatabase(): Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

export async function saveDatabase(database?: Database): Promise<void> {
  const targetDb = database || db;
  if (!targetDb) {
    throw new Error('Database not initialized');
  }

  const data = targetDb.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(DB_FILE, buffer);
}

async function runMigrations(database: Database): Promise<void> {
  console.log('Running migrations...');

  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const filePath = path.join(MIGRATIONS_DIR, file);
    const sql = fs.readFileSync(filePath, 'utf-8');
    
    console.log(`Applying migration: ${file}`);
    
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const stmt of statements) {
      try {
        database.run(stmt);
      } catch (error) {
        console.error(`Error in migration ${file}:`, error);
        console.error('Statement:', stmt);
        throw error;
      }
    }
  }

  console.log('Migrations completed successfully');
}

export function query<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): T[] {
  const database = getDatabase();
  const stmt = database.prepare(sql);
  stmt.bind(params as (string | number | null)[]);
  
  const results: T[] = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject() as T);
  }
  stmt.free();
  
  return results;
}

export function execute(sql: string, params: unknown[] = []): number {
  const database = getDatabase();
  database.run(sql, params as (string | number | null)[]);
  return database.getRowsModified();
}

export function executeAndGetId(
  sql: string,
  params: unknown[] = []
): string | number {
  const database = getDatabase();
  database.run(sql, params as (string | number | null)[]);
  const result = database.exec('SELECT last_insert_rowid() as id');
  return result[0]?.values[0]?.[0] as string | number;
}

export function beginTransaction(): void {
  const database = getDatabase();
  database.run('BEGIN TRANSACTION');
}

export function commitTransaction(): void {
  const database = getDatabase();
  database.run('COMMIT');
}

export function rollbackTransaction(): void {
  const database = getDatabase();
  database.run('ROLLBACK');
}

export async function resetDatabase(): Promise<void> {
  if (fs.existsSync(DB_FILE)) {
    fs.unlinkSync(DB_FILE);
  }
  db = null;
  await initDatabase();
}

export default {
  initDatabase,
  getDatabase,
  saveDatabase,
  query,
  execute,
  executeAndGetId,
  beginTransaction,
  commitTransaction,
  rollbackTransaction,
  resetDatabase,
};
