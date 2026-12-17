import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';

// Byte value table: digit -> 0..9, letter (either case) -> 10..35, else 255.
// Non-ASCII bytes are 255, so a multibyte letter can never be a leading
// ASCII letter or match the pattern, exactly as required.
const tbl = new Uint8Array(256).fill(255);
for (let i = 0; i < 10; i++) tbl[48 + i] = i;
for (let i = 0; i < 26; i++) { tbl[65 + i] = 10 + i; tbl[97 + i] = 10 + i; }
const mul = new Uint8Array(36);
for (let i = 0; i < 36; i++) mul[i] = i < 10 ? 10 : 100;
// Pair transition: consuming values a then b maps rem to
// (rem * pm[a*36+b] + pa[a*36+b]) mod 97, one mod per two body chars.
const pm = new Uint8Array(1296), pa = new Uint16Array(1296);
for (let a = 0; a < 36; a++)
  for (let b = 0; b < 36; b++) {
    pm[a * 36 + b] = (mul[a] * mul[b]) % 97;
    pa[a * 36 + b] = a * mul[b] + b;
  }

function run(b) {
  const n = b.length;
  let out = Buffer.allocUnsafe(n + 1024);
  let op = 0, i = 0;
  while (i < n) {
    let len = 0, c0 = 88, c1 = 88, h = 0, ccok = 0, bad = 0, rem = 0;
    // Head: first 4 cleaned chars (spaces may sit between them).
    // h is the head as a digit string: two letters (2 digits each) + 2 digits.
    // Fast path for the usual contiguous head; the loop below handles the rest.
    const v0 = tbl[b[i]], v1 = tbl[b[i + 1]], v2 = tbl[b[i + 2]], v3 = tbl[b[i + 3]];
    if (v0 >= 10 && v0 <= 35 && v1 >= 10 && v1 <= 35 && v2 <= 9 && v3 <= 9) {
      c0 = v0 + 55; c1 = v1 + 55; ccok = 1;
      h = ((v0 * 100 + v1) * 10 + v2) * 10 + v3;
      len = 4; i += 4;
    }
    while (len < 4 && i < n) {
      const c = b[i++];
      if (c === 32) continue;
      if (c === 10) { i--; break; }
      const v = tbl[c];
      if (len === 0) { if (v >= 10 && v <= 35) { c0 = v + 55; h = v; } else bad = 1; }
      else if (len === 1) { if (v >= 10 && v <= 35 && !bad) { c1 = v + 55; ccok = 1; h = h * 100 + v; } else bad = 1; }
      else { if (v <= 9 && !bad) h = h * 10 + v; else bad = 1; }
      len++;
      if (bad) break;
    }
    if (!bad && len === 4) {
      // Body: incremental mod 97 over the rotated tail. The full rotated
      // number is body followed by the 6-digit head, and 10^6 mod 97 = 27,
      // so the final remainder is (rem * 27 + h) mod 97.
      while (i < n) {
        const c = b[i], v = tbl[c];
        if (v <= 35) {
          const w = tbl[b[i + 1]];
          if (w <= 35) {
            const p = v * 36 + w;
            rem = (rem * pm[p] + pa[p]) % 97;
            len += 2; i += 2;
            if (len > 34) { bad = 1; break; }
            continue;
          }
          rem = (rem * mul[v] + v) % 97;
          i++;
          if (++len > 34) { bad = 1; break; }
        } else if (c === 32) i++;
        else if (c === 10) break;
        else { bad = 1; break; }
      }
    }
    if (bad) { const j = b.indexOf(10, i); i = j < 0 ? n : j; }
    if (op + 11 > out.length) {
      const no = Buffer.allocUnsafe(out.length * 2);
      out.copy(no); out = no;
    }
    const valid = ccok && !bad && len >= 15 && len <= 34 && (rem * 27 + h) % 97 === 1;
    out[op] = ccok ? c0 : 88;
    out[op + 1] = ccok ? c1 : 88;
    out[op + 2] = 32;
    if (valid) {
      out[op + 3] = 86; out[op + 4] = 65; out[op + 5] = 76;
      out[op + 6] = 73; out[op + 7] = 68; out[op + 8] = 10; op += 9;
    } else {
      out[op + 3] = 73; out[op + 4] = 78; out[op + 5] = 86; out[op + 6] = 65;
      out[op + 7] = 76; out[op + 8] = 73; out[op + 9] = 68; out[op + 10] = 10; op += 11;
    }
    i++; // skip the LF (or step past end of input)
  }
  return out.subarray(0, op);
}

let name = null;
try {
  for (const f of readdirSync('/input')) if (f.endsWith('.in')) { name = f; break; }
} catch {}
if (name) {
  const out = run(readFileSync('/input/' + name));
  const dest = '/output/' + name.slice(0, -3) + '.out';
  try { writeFileSync(dest, out); }
  catch { mkdirSync('/output', { recursive: true }); writeFileSync(dest, out); }
} else {
  writeFileSync(1, run(readFileSync(0)));
}
