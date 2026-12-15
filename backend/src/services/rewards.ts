import { query } from '../db/pool';

export async function awardRewardPoints(userId: string, eventKey: string, referenceId: string, points: number) {
  const [result] = await query(
    `WITH inserted AS (
       INSERT INTO reward_point_events (user_id,event_key,reference_id,points)
       VALUES ($1,$2,$3,$4) ON CONFLICT (user_id,event_key,reference_id) DO NOTHING
       RETURNING user_id,points
     )
     UPDATE users u SET reward_points=u.reward_points+inserted.points
       FROM inserted WHERE u.id=inserted.user_id RETURNING u.reward_points`,
    [userId,eventKey,referenceId,points]);
  return result?.reward_points;
}

export async function awardRequiredDocumentPoints(userId: string) {
  const [docs] = await query(
    `SELECT COUNT(DISTINCT document_type)=2 AS complete FROM (
       SELECT lower(trim(document_type)) AS document_type FROM profile_documents WHERE user_id=$1
       UNION ALL
       SELECT lower(trim(document_type)) AS document_type FROM tenant_documents WHERE tenant_id=$1
     ) uploaded WHERE document_type IN ('identity proof','address proof')`, [userId]);
  if (docs?.complete) return awardRewardPoints(userId,'required-documents','complete',100);
  return undefined;
}

export async function applyLatePaymentDeductions(userId: string) {
  await query(
    `WITH inserted AS (
       INSERT INTO reward_point_events (user_id,event_key,reference_id,points)
       SELECT p.tenant_id,'payment',p.id::text,-10
         FROM payments p
        WHERE p.tenant_id=$1 AND p.removed_at IS NULL
          AND p.status IN ('overdue','upcoming','pending','awaiting_approval')
          AND CURRENT_DATE > COALESCE(p.due_on,p.created_at::date)
       ON CONFLICT (user_id,event_key,reference_id) DO NOTHING
       RETURNING user_id,points
     ), totals AS (
       SELECT user_id,SUM(points)::int AS points FROM inserted GROUP BY user_id
     )
     UPDATE users u SET reward_points=u.reward_points+totals.points
       FROM totals WHERE u.id=totals.user_id`, [userId]);
}
