import './config.js';
import pg from 'pg';

const { Pool } = pg;
const isDatabaseConfigured = Boolean(process.env.PGHOST || process.env.DATABASE_URL);
const pool = isDatabaseConfigured
  ? new Pool(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {})
  : null;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('PostgreSQL is not configured. Copy .env.example to .env and set the database values.');
    this.name = 'DatabaseNotConfiguredError';
  }
}

export function getPool() {
  if (!pool) {
    throw new DatabaseNotConfiguredError();
  }
  return pool;
}

export { isDatabaseConfigured };
