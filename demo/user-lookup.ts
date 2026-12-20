// L07 CI demo — intentionally vulnerable code for the DevDigest Security Reviewer.
// DO NOT MERGE. This file exists only to make the CI review report a CRITICAL finding.
import type { Pool } from 'pg';

export async function findUserByEmail(db: Pool, email: string) {
  // SQL injection: untrusted input is concatenated straight into the query.
  const sql = "SELECT id, email, role FROM users WHERE email = '" + email + "'";
  const { rows } = await db.query(sql);
  return rows[0] ?? null;
}

export async function deleteUser(db: Pool, idFromQueryString: string) {
  // Same problem: attacker controls the whole WHERE clause (e.g. "1 OR 1=1").
  return db.query(`DELETE FROM users WHERE id = ${idFromQueryString}`);
}

// L07 demo: re-run trigger (synchronize) for the video.
// L07 demo: second re-run trigger for the final video take.
