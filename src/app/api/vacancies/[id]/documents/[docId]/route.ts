import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, vacancyDocuments } from '@/db';
import { VacancyDocumentType } from '@/domain/enums';
import { attachSessionCookies } from '@/lib/auth';
import {
  canAccessUserResource,
  parsePositiveIntId,
  requireAuthenticatedUser,
} from '@/lib/http';

function sanitizeDownloadName(name: string): string {
  return name.replace(/["\r\n\\]/g, '_').slice(0, 140) || 'documento';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string; docId: string }> }
) {
  const { auth, errorResponse } = await requireAuthenticatedUser();
  if (errorResponse) return errorResponse;

  const { id, docId } = await context.params;
  const vacancyId = parsePositiveIntId(id);
  const documentId = parsePositiveIntId(docId);

  if (!vacancyId || !documentId) {
    return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
  }

  const db = getDb();
  const [doc] = await db
    .select()
    .from(vacancyDocuments)
    .where(
      and(
        eq(vacancyDocuments.id, documentId),
        eq(vacancyDocuments.vacancyId, vacancyId)
      )
    )
    .limit(1);

  if (!doc) {
    return NextResponse.json({ error: 'Documento no encontrado' }, { status: 404 });
  }

  if (!canAccessUserResource(auth.user, doc.userId)) {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
  }

  const forceDownload = req.nextUrl.searchParams.get('download') === '1';
  const isDocx = doc.docType === VacancyDocumentType.CvDocx;
  const disposition = forceDownload || isDocx ? 'attachment' : 'inline';
  const safeName = sanitizeDownloadName(doc.fileName);
  const buffer = Buffer.from(doc.contentBase64, 'base64');

  const res = new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': doc.mimeType || 'application/octet-stream',
      'Content-Disposition': `${disposition}; filename="${safeName}"`,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'private, max-age=3600',
    },
  });

  if (auth.refreshedTokens) {
    attachSessionCookies(res, auth.refreshedTokens);
  }
  return res;
}
