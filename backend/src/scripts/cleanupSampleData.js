import { pool, closeDatabase } from '../db.js';
import { SAMPLE_CLEANUP_QUERIES, runSampleCleanup } from '../sampleCleanup.js';

const dryRun = process.argv.includes('--dry-run');

try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await runSampleCleanup(client);
    if (dryRun) await client.query('ROLLBACK');
    else await client.query('COMMIT');
    for (const step of SAMPLE_CLEANUP_QUERIES) {
      console.log(`${step.key}: ${result.counts[step.key]} sample/placeholder row(s) ${dryRun ? 'would be removed' : 'removed'}`);
    }
    console.log(
      dryRun
        ? `Dry run complete. ${result.total} sample/placeholder row(s) would be removed. No changes were saved.`
        : `Sample data cleanup complete. ${result.total} sample/placeholder row(s) removed.`,
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error('Sample data cleanup failed:', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => {});
}
