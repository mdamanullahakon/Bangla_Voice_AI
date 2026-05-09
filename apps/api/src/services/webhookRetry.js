import { query, shouldUseMemoryFallback } from "../db.js";

const retryQueue = [];

export async function processWebhookRetries() {
  if (shouldUseMemoryFallback()) {
    if (retryQueue.length === 0) return 0;
    const count = retryQueue.length;
    console.log(`[retry] processing ${count} in-memory events.`);
    retryQueue.length = 0;
    return count;
  }

  try {
    const result = await query(
      `select id, event_type, payload, retry_count
       from webhook_events
       where status = 'failed'
       and (next_retry_at is null or next_retry_at <= now())
       limit 10`
    );

    for (const row of result.rows) {
      console.log(`[retry] retrying event ${row.id} (attempt ${row.retry_count + 1})`);
      // Logic to retry specific event types would go here
      // For now, we just mark it as 'received' again to re-process via normal routes
      await query(
        `update webhook_events
         set status = 'received', retry_count = retry_count + 1, next_retry_at = now() + interval '5 minutes'
         where id = $1`,
        [row.id]
      );
    }

    return result.rowCount;
  } catch (error) {
    console.error(`[retry] failed to process retries: ${error.message}`);
    return 0;
  }
}

export function scheduleWebhookRetry(eventId) {
  if (shouldUseMemoryFallback()) {
    retryQueue.push({ id: eventId, retryCount: 0 });
    return;
  }

  query(
    `update webhook_events
     set status = 'failed', next_retry_at = now() + interval '1 minute'
     where id = $1`,
    [eventId]
  ).catch(console.error);
}
