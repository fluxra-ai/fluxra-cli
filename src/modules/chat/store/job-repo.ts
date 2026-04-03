/**
 * Job repository - manage scheduler_jobs table for background sync
 */

import Database from 'better-sqlite3';

export interface SchedulerJob {
  id: string;
  job_type: string;
  payload: string | null;
  status: 'pending' | 'running' | 'completed' | 'failed';
  scheduled_at: string;
  executed_at: string | null;
  last_error: string | null;
  retry_count: number;
  created_at: string;
}

export interface JobStats {
  total: number;
  pending: number;
  running: number;
  completed: number;
  failed: number;
}

/**
 * Upsert a job (insert or update)
 */
export function upsertJob(
  db: Database.Database,
  job: {
    id: string;
    jobType: string;
    payload?: Record<string, any>;
    scheduledAt?: string;
  }
): void {
  db.prepare(`
    INSERT INTO scheduler_jobs (id, job_type, payload, status, scheduled_at)
    VALUES (?, ?, ?, 'pending', ?)
    ON CONFLICT(id) DO UPDATE SET
      job_type = excluded.job_type,
      payload = excluded.payload,
      scheduled_at = excluded.scheduled_at,
      status = CASE WHEN status = 'failed' THEN 'pending' ELSE status END
  `).run(
    job.id,
    job.jobType,
    job.payload ? JSON.stringify(job.payload) : null,
    job.scheduledAt || new Date().toISOString()
  );
}

/**
 * Get a job by ID
 */
export function getJob(db: Database.Database, jobId: string): SchedulerJob | undefined {
  return db.prepare(`
    SELECT * FROM scheduler_jobs WHERE id = ?
  `).get(jobId) as SchedulerJob | undefined;
}

/**
 * Get jobs by type
 */
export function getJobsByType(
  db: Database.Database,
  jobType: string,
  status?: string
): SchedulerJob[] {
  if (status) {
    return db.prepare(`
      SELECT * FROM scheduler_jobs WHERE job_type = ? AND status = ? ORDER BY created_at DESC
    `).all(jobType, status) as SchedulerJob[];
  }
  return db.prepare(`
    SELECT * FROM scheduler_jobs WHERE job_type = ? ORDER BY created_at DESC
  `).all(jobType) as SchedulerJob[];
}

/**
 * List all jobs, optionally filter by status
 */
export function listJobs(
  db: Database.Database,
  status?: string
): SchedulerJob[] {
  if (status) {
    return db.prepare(`
      SELECT * FROM scheduler_jobs WHERE status = ? ORDER BY created_at DESC
    `).all(status) as SchedulerJob[];
  }
  return db.prepare(`
    SELECT * FROM scheduler_jobs ORDER BY created_at DESC
  `).all() as SchedulerJob[];
}

/**
 * Update job status
 */
export function updateJobStatus(
  db: Database.Database,
  jobId: string,
  status: 'pending' | 'running' | 'completed' | 'failed',
  error?: string
): void {
  if (status === 'running') {
    db.prepare(`
      UPDATE scheduler_jobs SET status = ?, executed_at = datetime('now'), last_error = NULL
      WHERE id = ?
    `).run(status, jobId);
  } else if (status === 'failed' && error) {
    db.prepare(`
      UPDATE scheduler_jobs SET status = ?, last_error = ?, retry_count = retry_count + 1
      WHERE id = ?
    `).run(status, error, jobId);
  } else {
    db.prepare(`
      UPDATE scheduler_jobs SET status = ?
      WHERE id = ?
    `).run(status, jobId);
  }
}

/**
 * Record job success
 */
export function recordJobSuccess(
  db: Database.Database,
  jobId: string
): void {
  db.prepare(`
    UPDATE scheduler_jobs SET status = 'completed', last_error = NULL
    WHERE id = ?
  `).run(jobId);
}

/**
 * Record job failure
 */
export function recordJobFailure(
  db: Database.Database,
  jobId: string,
  error: string
): void {
  db.prepare(`
    UPDATE scheduler_jobs SET status = 'failed', last_error = ?, retry_count = retry_count + 1
    WHERE id = ?
  `).run(error, jobId);
}

/**
 * Delete a job
 */
export function deleteJob(
  db: Database.Database,
  jobId: string
): void {
  db.prepare(`
    DELETE FROM scheduler_jobs WHERE id = ?
  `).run(jobId);
}

/**
 * Get job statistics
 */
export function getJobStats(db: Database.Database): JobStats {
  const row = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) as running,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
      SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
    FROM scheduler_jobs
  `).get() as { total: number | null; pending: number | null; running: number | null; completed: number | null; failed: number | null };

  return {
    total: row.total || 0,
    pending: row.pending || 0,
    running: row.running || 0,
    completed: row.completed || 0,
    failed: row.failed || 0,
  };
}

/**
 * Get latest job by type
 */
export function getLatestJobByType(
  db: Database.Database,
  jobType: string
): SchedulerJob | undefined {
  return db.prepare(`
    SELECT * FROM scheduler_jobs WHERE job_type = ? ORDER BY created_at DESC LIMIT 1
  `).get(jobType) as SchedulerJob | undefined;
}

/**
 * Clean up old completed jobs (older than specified days)
 */
export function cleanupOldJobs(
  db: Database.Database,
  olderThanDays: number = 7
): number {
  const result = db.prepare(`
    DELETE FROM scheduler_jobs
    WHERE status = 'completed' AND created_at < datetime('now', ?)
  `).run(`-${olderThanDays} days`);

  return result.changes;
}
