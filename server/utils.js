/**
 * utils.js — URL 유효성 검사 (ESM)
 */

const LOCALHOST_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
];

export function validateUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return { valid: false, message: 'URL을 입력해주세요.' };

  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = 'http://' + url;

  let parsed;
  try { parsed = new URL(url); } catch { return { valid: false, message: '올바른 URL 형식이 아닙니다.' }; }

  const host = parsed.hostname.toLowerCase();
  const isLocal = LOCALHOST_PATTERNS.some(p => p.test(host));

  return { valid: true, normalizedUrl: url, isLocal, host };
}