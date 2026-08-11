/** Express query values are `string | string[] | ParsedQs | ParsedQs[]`; routes only want scalars. */
export function queryString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function queryInt(value: unknown, fallback: number): number {
  const parsed = Number.parseInt(typeof value === 'string' ? value : '', 10);

  return Number.isNaN(parsed) ? fallback : parsed;
}
