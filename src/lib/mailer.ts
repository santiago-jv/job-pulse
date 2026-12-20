import nodemailer from 'nodemailer';
import { PasswordTokenPurpose, type PasswordTokenPurposeValue } from '@/domain/enums';

function getTransport() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    return null;
  }
  return {
    user,
    transporter: nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
    }),
  };
}

export async function sendPasswordSetupEmail(params: {
  to: string;
  shortName: string;
  activationUrl: string;
  purpose: PasswordTokenPurposeValue;
}): Promise<boolean> {
  const t = getTransport();
  if (!t) return false;

  const isReset = params.purpose === PasswordTokenPurpose.Reset;
  const subject = isReset
    ? `🔐 ${params.shortName}, enlace para restablecer tu contraseña en JobPulse`
    : `🔑 ${params.shortName}, activa tu acceso a JobPulse`;

  const heading = isReset
    ? `Restablece tu contraseña, ${params.shortName}`
    : `¡Bienvenido a JobPulse, ${params.shortName}!`;

  const intro = isReset
    ? 'Recibimos una solicitud para restablecer tu contraseña de JobPulse. Toca el botón de abajo para elegir una nueva contraseña e iniciar sesión automáticamente.'
    : 'Tu cuenta en JobPulse ya está lista para recibir tus vacantes diarias, hacer seguimiento a tus postulaciones y dejar comentarios. Toca el botón de abajo para crear tu contraseña — entrarás automáticamente con sesión permanente.';

  const fontStack =
    "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif";

  const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f5f5f7;font-family:${fontStack};color:#1d1d1f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:28px 14px;background-color:#f5f5f7;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e5ea;border-radius:20px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.02);">
          <tr>
            <td style="padding:28px 24px 8px;font-family:${fontStack};">
              <div style="display:inline-block;background-color:#eff6ff;border:1px solid #bfdbfe;border-radius:980px;padding:4px 12px;font-size:11px;font-weight:600;color:#0071e3;letter-spacing:0.06em;text-transform:uppercase;">
                JobPulse · Acceso Personal
              </div>
              <h1 style="margin:14px 0 0;font-size:24px;line-height:1.2;font-weight:600;color:#1d1d1f;letter-spacing:-0.022em;">
                ${heading}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px 26px;font-family:${fontStack};font-size:15px;line-height:1.55;color:#6e6e73;">
              <p style="margin:0 0 18px;color:#1d1d1f;">${intro}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
                <tr>
                  <td align="center" style="background-color:#0071e3;border-radius:980px;text-align:center;">
                    <a href="${params.activationUrl}" target="_blank" style="display:block;width:100%;box-sizing:border-box;padding:14px 22px;font-family:${fontStack};font-size:15px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:980px;letter-spacing:-0.015em;">
                      ${isReset ? 'Cambiar contraseña y entrar →' : 'Crear contraseña y entrar →'}
                    </a>
                  </td>
                </tr>
              </table>
              <div style="background-color:#fbfbfd;border:1px solid #e5e5ea;border-radius:14px;padding:14px 16px;font-size:13px;color:#6e6e73;margin-bottom:16px;">
                <strong style="color:#1d1d1f;">📱 Instálala en tu celular:</strong><br/>
                • <strong style="color:#1d1d1f;">Android (Chrome):</strong> menú ⋮ → <em>"Agregar a pantalla principal"</em>.<br/>
                • <strong style="color:#1d1d1f;">iPhone (Safari):</strong> botón Compartir ↑ → <em>"Agregar a inicio"</em>.
              </div>
              <p style="margin:0;font-size:12px;color:#86868b;">Si el botón no abre, copia este enlace en tu navegador:<br/>
                <span style="word-break:break-all;color:#0071e3;">${params.activationUrl}</span>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  await t.transporter.sendMail({
    from: `JobPulse · Búsqueda de Empleo <${t.user}>`,
    to: params.to,
    subject,
    text: `${heading}\n\n${intro}\n\nEnlace: ${params.activationUrl}`,
    html,
  });

  return true;
}

export async function sendReminderEmail(params: {
  to: string;
  shortName: string;
  title: string;
  body: string;
  appUrl: string;
  pendingCount: number;
}): Promise<boolean> {
  const t = getTransport();
  if (!t) return false;

  const fontStack =
    "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'SF Pro Display', 'Helvetica Neue', Helvetica, Arial, sans-serif";
  const targetUrl = `${params.appUrl.replace(/\/+$/, '')}/?filter=pendiente`;

  const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#f5f5f7;font-family:${fontStack};color:#1d1d1f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="padding:28px 14px;background-color:#f5f5f7;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e5e5ea;border-radius:20px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.02);">
          <tr>
            <td style="padding:28px 24px 8px;font-family:${fontStack};">
              <div style="display:inline-block;background-color:#fff8ec;border:1px solid #fde6c4;border-radius:980px;padding:4px 12px;font-size:11px;font-weight:600;color:#b45309;letter-spacing:0.06em;text-transform:uppercase;">
                JobPulse · Recordatorio de Postulación
              </div>
              <h1 style="margin:14px 0 0;font-size:22px;line-height:1.25;font-weight:600;color:#1d1d1f;letter-spacing:-0.02em;">
                ${params.title}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:12px 24px 26px;font-family:${fontStack};font-size:15px;line-height:1.55;color:#6e6e73;">
              <p style="margin:0 0 18px;color:#1d1d1f;">Hola ${params.shortName}, ${params.body}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
                <tr>
                  <td align="center" style="background-color:#0071e3;border-radius:980px;text-align:center;">
                    <a href="${targetUrl}" target="_blank" style="display:block;width:100%;box-sizing:border-box;padding:14px 22px;font-family:${fontStack};font-size:15px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:980px;letter-spacing:-0.015em;">
                      Ver mis ${params.pendingCount} vacante${params.pendingCount === 1 ? '' : 's'} pendientes →
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12.5px;color:#86868b;">Tip: Activa la campana 🔔 dentro de JobPulse para recibir alertas instantáneas en tu celular apenas lleguen vacantes nuevas.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  await t.transporter.sendMail({
    from: `JobPulse · Búsqueda de Empleo <${t.user}>`,
    to: params.to,
    subject: `${params.title} (${params.shortName})`,
    text: `Hola ${params.shortName},\n\n${params.body}\n\nEntra a ver tus pendientes: ${targetUrl}`,
    html,
  });

  return true;
}
