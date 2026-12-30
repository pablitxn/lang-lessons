import { Pool } from 'pg';
import { databaseConnection } from './data/connection';
import { migrateLearningDatabase } from './data/migrations';
// A migration needs the owner connection, never the application's signing key.
const pool = new Pool({ connectionString: databaseConnection(process.env, 'migration'), connectionTimeoutMillis: 5000 });
try {
  const applied = await migrateLearningDatabase(pool, process.env.LEARNING_RUNTIME_ROLE);
  console.log(`Applied ${applied.length} learning schema versions.`);
} catch { throw new Error('Learning migration failed; inspect the configured database with authorized tooling.'); }
finally { await pool.end(); }
