/** MySQL-backed API versions have returned both boolean and numeric flags. */
export function isPagePublished(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}
