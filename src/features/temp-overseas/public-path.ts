/**
 * Student outreach URL — root of hkhi.pages.dev (no path after host).
 * API routes stay under /api/hk/temp/overseas.
 */
export { TEMP_OVERSEAS_PUBLIC_PATH } from './form-path'

/**
 * Obfuscated login paths — do not advertise on the public form.
 * Guessing /login or /admin/login must not reveal these pages.
 * Keep these out of the outreach-only bundle (import from this file only in apply/manage).
 */
export const STUDENT_LOGIN_PATH = '/hk/s/V4tY8cHb3nJs'
export const STAFF_LOGIN_PATH = '/hk/m/R7nK2pQx9wLm'
