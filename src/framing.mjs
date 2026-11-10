// src/framing.mjs — will a tool's page agree to be shown inside the shell's frame? The one judgement the CI tool check
// (tools/check-tools.mjs) makes from a page's response headers, kept pure here so it can be tested and mutation-gated;
// the check itself only fetches.
//
// A page refuses framing in one of two ways, and the browser obeys either:
//   X-Frame-Options: DENY, or SAMEORIGIN when the shell sits on another origin;
//   Content-Security-Policy frame-ancestors that does not name the shell's origin.
// When both are present, frame-ancestors wins (the CSP rule browsers follow), so it is judged first.
//
// Pure, total, deterministic: bad input gives { ok: false, why }, never a throw.

const str = (x) => (typeof x === 'string' ? x : '');

/** the origin of an address ('https://host'), or '' when it is not an http(s) address */
export function originOf(url) {
  try {
    const u = new URL(str(url));
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.origin : '';
  } catch { return ''; }
}

/** the source list of the frame-ancestors directive, lower-cased; null when the policy has no such directive */
export function frameAncestors(csp) {
  try {
    for (const part of str(csp).split(';')) {
      const words = part.trim().toLowerCase().split(/\s+/).filter(Boolean);
      if (words[0] === 'frame-ancestors') return words.slice(1);
    }
    return null;
  } catch { return null; }
}

/** does one frame-ancestors source allow a page on `shell` (an origin) to frame a page on `tool` (an origin)? */
export function sourceAllows(source, shell, tool) {
  try {
    const s = str(source).replace(/\/+$/, '');
    if (s === '*') return true;
    if (s === '\x27self\x27') return shell === tool;
    if (s === 'https:') return shell.startsWith('https://');
    if (s === shell) return true;
    const m = s.match(/^(https?):\/\/\*\.([a-z0-9.-]+)$/);
    if (m) return shell.startsWith(m[1] + '://') && shell.endsWith('.' + m[2]);
    return false;
  } catch { return false; }
}

/**
 * the verdict for one tool page. headers: its response headers (any case); shellUrl and toolUrl: the two addresses.
 * { ok: true } when the browser will show it in the frame; { ok: false, why } when it will not or cannot be judged.
 */
export function framing(headers, shellUrl, toolUrl) {
  try {
    const shell = originOf(shellUrl);
    const tool = originOf(toolUrl);
    if (shell === '' || tool === '') return { ok: false, why: 'the shell and the tool each need an http(s) address' };
    const h = {};
    for (const [k, v] of Object.entries(headers || {})) h[k.toLowerCase()] = str(v);
    const fa = frameAncestors(h['content-security-policy']);
    if (fa !== null) {
      if (fa.some((s) => sourceAllows(s, shell, tool))) return { ok: true };
      return { ok: false, why: 'its Content-Security-Policy frame-ancestors does not allow ' + shell };
    }
    const xfo = str(h['x-frame-options']).trim().toLowerCase();
    if (xfo === 'deny') return { ok: false, why: 'it sends X-Frame-Options: DENY' };
    if (xfo === 'sameorigin' && shell !== tool) return { ok: false, why: 'it sends X-Frame-Options: SAMEORIGIN and the shell is on ' + shell };
    return { ok: true };
  } catch { return { ok: false, why: 'the headers could not be read' }; }
}

export default { originOf, frameAncestors, sourceAllows, framing };
