import { handleSchedule } from '@vercel/schedules';
import { ReminderSlot } from '@/domain/enums';
import { runApplyReminders } from '@/lib/reminders';
import { runHistoryRetentionCleanup } from '@/lib/retention';

export const POST = handleSchedule(async (metadata) => {
  const slot = metadata.name.includes(ReminderSlot.Evening)
    ? ReminderSlot.Evening
    : ReminderSlot.Morning;
  const res = await runApplyReminders({
    slot,
    executionId: metadata.executionId,
    sendEmailFallback: false,
  });
  console.log(
    `[JobPulse Schedule:${metadata.name}] exec=${metadata.executionId} users=${res.processedUsers} pushSent=${res.totalPushSent}`
  );

  if (slot === ReminderSlot.Morning) {
    try {
      const cleanup = await runHistoryRetentionCleanup();
      console.log(
        `[JobPulse Retention] cutoff=${cleanup.cutoffIso} docsCutoff=${cleanup.docsCutoffIso} deleted=${JSON.stringify(cleanup.deleted)}`
      );
    } catch (err) {
      console.error('[JobPulse Retention] Error during cleanup:', err);
    }
  }
});
