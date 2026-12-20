import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, users, vacancies, vacancyDocuments } from '@/db';
import { parseVacancyDocumentType } from '@/domain/enums';
import { requireSkillApiKey } from '@/lib/http';
import { normalizeCompanyTitle, normalizeUrl } from '@/lib/normalize';

interface RawDocumentPayload {
  docType?: string;
  fileName?: string;
  mimeType?: string;
  contentBase64?: string;
  tailoredHeadline?: string;
  strategySummary?: string;
  studyBeforeInterview?: string;
}

const MAX_DOCUMENT_BASE64_LENGTH = 4 * 1024 * 1024; // ~3 MB binary safety limit

export async function POST(req: NextRequest) {
  const apiKeyError = requireSkillApiKey(req);
  if (apiKeyError) return apiKeyError;

  let body: {
    candidate?: string;
    candidateSlug?: string;
    vacancyUrl?: string;
    company?: string;
    title?: string;
    quickPitch?: string;
    documents?: RawDocumentPayload[];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const slug = String(body.candidate || body.candidateSlug || '').trim().toLowerCase();
  if (!slug) {
    return NextResponse.json({ error: 'Campo candidate requerido' }, { status: 400 });
  }

  const docs = Array.isArray(body.documents) ? body.documents : [];
  if (docs.length === 0) {
    return NextResponse.json({ error: 'Lista documents vacía' }, { status: 400 });
  }

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
  if (!user) {
    return NextResponse.json({ error: `Candidato '${slug}' no encontrado` }, { status: 404 });
  }

  const normUrl = normalizeUrl(body.vacancyUrl || '');
  const normCT = normalizeCompanyTitle(body.company || '', body.title || '');

  let matchedVacancy: { id: number; quickPitch: string } | undefined;

  if (normUrl) {
    const [byUrl] = await db
      .select({ id: vacancies.id, quickPitch: vacancies.quickPitch })
      .from(vacancies)
      .where(and(eq(vacancies.userId, user.id), eq(vacancies.normalizedUrl, normUrl)))
      .limit(1);
    matchedVacancy = byUrl;
  }

  if (!matchedVacancy && normCT && !normCT.endsWith('|||')) {
    const [byCT] = await db
      .select({ id: vacancies.id, quickPitch: vacancies.quickPitch })
      .from(vacancies)
      .where(and(eq(vacancies.userId, user.id), eq(vacancies.normalizedCompanyTitle, normCT)))
      .limit(1);
    matchedVacancy = byCT;
  }

  if (!matchedVacancy) {
    return NextResponse.json(
      { error: 'Vacante correspondiente no encontrada para adjuntar documentos' },
      { status: 404 }
    );
  }

  const nextPitch = String(body.quickPitch || '').trim();
  if (nextPitch && !matchedVacancy.quickPitch) {
    await db
      .update(vacancies)
      .set({ quickPitch: nextPitch, updatedAt: new Date() })
      .where(eq(vacancies.id, matchedVacancy.id));
  }

  const upsertedIds: number[] = [];

  for (const raw of docs) {
    const docType = parseVacancyDocumentType(raw.docType);
    const contentBase64 = String(raw.contentBase64 || '').trim();
    const fileName = String(raw.fileName || '').trim();
    const mimeType = String(raw.mimeType || 'application/octet-stream').trim();

    if (!docType || !contentBase64 || !fileName) {
      continue;
    }
    if (contentBase64.length > MAX_DOCUMENT_BASE64_LENGTH) {
      return NextResponse.json(
        { error: `Documento '${fileName}' excede el tamaño máximo permitido.` },
        { status: 413 }
      );
    }

    const sizeBytes = Buffer.from(contentBase64, 'base64').byteLength;
    const tailoredHeadline = String(raw.tailoredHeadline || '').trim();
    const strategySummary = String(raw.strategySummary || '').trim();
    const studyBeforeInterview = String(raw.studyBeforeInterview || '').trim();

    const [row] = await db
      .insert(vacancyDocuments)
      .values({
        vacancyId: matchedVacancy.id,
        userId: user.id,
        docType,
        fileName,
        mimeType,
        sizeBytes,
        contentBase64,
        tailoredHeadline,
        strategySummary,
        studyBeforeInterview,
      })
      .onConflictDoUpdate({
        target: [vacancyDocuments.vacancyId, vacancyDocuments.docType],
        set: {
          fileName,
          mimeType,
          sizeBytes,
          contentBase64,
          tailoredHeadline,
          strategySummary,
          studyBeforeInterview,
        },
      })
      .returning({ id: vacancyDocuments.id });

    if (row) upsertedIds.push(row.id);
  }

  return NextResponse.json({
    ok: true,
    vacancyId: matchedVacancy.id,
    upsertedCount: upsertedIds.length,
    documentIds: upsertedIds,
  });
}
