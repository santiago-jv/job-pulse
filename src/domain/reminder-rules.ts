import { ReminderSlot, type ReminderSlotValue } from './enums';

export interface PendingVacancyRow {
  userId: number;
  batchDate: string;
}

export interface PendingVacancyStats {
  pendingCount: number;
  freshCount: number;
  expiringSoonCount: number;
}

export function diffDaysBetweenIso(todayIso: string, batchDateIso: string): number {
  const a = new Date(`${todayIso}T12:00:00Z`).getTime();
  const b = new Date(`${batchDateIso}T12:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.round((a - b) / (24 * 60 * 60 * 1000)));
}

export function classifyPendingVacancies(
  rows: PendingVacancyRow[],
  todayIso: string,
  inactivityDays: number
): Map<number, PendingVacancyStats> {
  const byUser = new Map<number, PendingVacancyStats>();

  for (const row of rows) {
    const age = diffDaysBetweenIso(todayIso, row.batchDate);
    const current = byUser.get(row.userId) ?? {
      pendingCount: 0,
      freshCount: 0,
      expiringSoonCount: 0,
    };
    current.pendingCount += 1;
    if (age <= 3) current.freshCount += 1;
    if (age >= 10 && age < inactivityDays) current.expiringSoonCount += 1;
    byUser.set(row.userId, current);
  }

  return byUser;
}

export function buildReminderMessage(stats: PendingVacancyStats): {
  title: string;
  body: string;
} {
  if (stats.expiringSoonCount > 0) {
    return {
      title: `⏰ ¡No pierdas ${stats.expiringSoonCount} vacante${stats.expiringSoonCount === 1 ? '' : 's'} por vencer!`,
      body: `Tienes ${stats.pendingCount} pendiente${stats.pendingCount === 1 ? '' : 's'} (${stats.expiringSoonCount} próxima${stats.expiringSoonCount === 1 ? '' : 's'} a cerrar). Entra a JobPulse y aplica en 1 toque.`,
    };
  }
  if (stats.freshCount > 0) {
    return {
      title: `🚀 Tienes ${stats.freshCount} vacante${stats.freshCount === 1 ? '' : 's'} reciente${stats.freshCount === 1 ? '' : 's'} por ver`,
      body: `Aplicar a tiempo aumenta tus entrevistas. Revisa tus ${stats.pendingCount} pendiente${stats.pendingCount === 1 ? '' : 's'} ahora en JobPulse.`,
    };
  }
  return {
    title: `📋 Recordatorio: ${stats.pendingCount} vacante${stats.pendingCount === 1 ? '' : 's'} pendiente${stats.pendingCount === 1 ? '' : 's'}`,
    body: `Dedica 5 minutos hoy a postularte y registrar tu avance en JobPulse.`,
  };
}

export function buildReminderDedupeKey(params: {
  slot: ReminderSlotValue;
  userId: number;
  todayIso: string;
  executionId?: string;
  nonce?: string;
}): string {
  if (params.slot === ReminderSlot.Manual) {
    const suffix = params.nonce ?? `${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
    return `reminder_manual:${params.userId}:${suffix}`;
  }
  if (params.executionId) {
    return `reminder_exec:${params.executionId}:${params.userId}`;
  }
  return `reminder_slot:${params.userId}:${params.todayIso}:${params.slot}`;
}
