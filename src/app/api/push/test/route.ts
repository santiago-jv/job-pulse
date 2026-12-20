import { NotificationKind } from '@/domain/enums';
import { jsonWithRefreshedSession, requireAuthenticatedUser } from '@/lib/http';
import { sendPushToUser } from '@/lib/push';

export async function POST() {
  const { auth, errorResponse } = await requireAuthenticatedUser();
  if (errorResponse) return errorResponse;

  const result = await sendPushToUser(
    auth.user.id,
    {
      title: `🔔 ¡Alertas activas en JobPulse, ${auth.user.shortName}!`,
      body: 'Desde ahora recibirás aviso apenas lleguen nuevas vacantes y recordatorios para aplicar.',
      url: '/?filter=pendiente',
      tag: 'jobpulse-test-welcome',
    },
    {
      kind: NotificationKind.Test,
      dedupeKey: `test:${auth.user.id}:${Date.now()}`,
    }
  );

  return jsonWithRefreshedSession(
    {
      ok: result.sent > 0,
      ...result,
    },
    auth.refreshedTokens
  );
}
