import { handleSchedule } from '@vercel/schedules';
import { ReminderSlot } from '@/domain/enums';
import { runApplyReminders } from '@/lib/reminders';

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
});
