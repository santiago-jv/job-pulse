/**
 * Single Source of Truth for adoption rate and candidate ranking score math.
 */

export interface CandidateScoreInput {
  applied: number;
  entrevista: number;
  ofertas: number;
  withFeedback: number;
  descartadoInaccion: number;
}

export function computeAdoptionRate(
  applied: number,
  noAplico: number,
  totalSent: number
): number {
  if (totalSent <= 0) return 0;
  return Math.round(((applied + noAplico) / totalSent) * 100);
}

export function computeCandidateScore(input: CandidateScoreInput): number {
  return (
    input.applied * 3 +
    input.entrevista * 5 +
    input.ofertas * 8 +
    input.withFeedback * 2 -
    input.descartadoInaccion
  );
}
