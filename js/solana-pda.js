/**
 * Zero-dependency Solana Base58 + Ed25519 off-curve PDA / ATA derivation
 * Works identically in modern browsers (WebCrypto) and Node.js 22+.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SolanaPDA = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const ALPHABET_MAP = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]));

  // Ed25519 prime p = 2^255 - 19 and twisted Edwards constant d = -121665/121666 mod p
  const P = (1n << 255n) - 19n;
  const P_MINUS_1_HALF = (P - 1n) >> 1n;
  const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
  const PDA_MARKER = new TextEncoder().encode('ProgramDerivedAddress');

  function mod(a, m = P) {
    const r = a % m;
    return r >= 0n ? r : r + m;
  }

  function modPow(base, exp, m = P) {
    let result = 1n;
    let b = mod(base, m);
    let e = exp;
    while (e > 0n) {
      if (e & 1n) result = (result * b) % m;
      b = (b * b) % m;
      e >>= 1n;
    }
    return result;
  }

  function decodeBase58(str) {
    if (typeof str !== 'string' || !str.length) throw new Error('Invalid Base58 string');
    let num = 0n;
    for (const ch of str) {
      const val = ALPHABET_MAP[ch];
      if (val === undefined) throw new Error('Invalid Base58 character: ' + ch);
      num = num * 58n + BigInt(val);
    }
    const bytes = [];
    while (num > 0n) {
      bytes.push(Number(num & 0xffn));
      num >>= 8n;
    }
    bytes.reverse();
    let leadingZeros = 0;
    for (const ch of str) {
      if (ch === '1') leadingZeros++;
      else break;
    }
    const out = new Uint8Array(leadingZeros + bytes.length);
    out.set(bytes, leadingZeros);
    return out;
  }

  function encodeBase58(bytes) {
    let num = 0n;
    for (const b of bytes) num = (num << 8n) | BigInt(b);
    let out = '';
    while (num > 0n) {
      out = ALPHABET[Number(num % 58n)] + out;
      num /= 58n;
    }
    let zeros = '';
    for (const b of bytes) {
      if (b === 0) zeros += '1';
      else break;
    }
    return zeros + out;
  }

  /**
   * Returns true iff 32-byte compressed point decompresses to a valid Ed25519 curve point.
   * Mirrors tweetnacl / curve25519-dalek CompressedEdwardsY decompression check.
   */
  function isOnEd25519Curve(bytes32) {
    if (!(bytes32 instanceof Uint8Array) || bytes32.length !== 32) return false;
    const signBit = (bytes32[31] >> 7) & 1;
    let y = 0n;
    for (let i = 31; i >= 0; i--) {
      const b = i === 31 ? (bytes32[i] & 0x7f) : bytes32[i];
      y = (y << 8n) | BigInt(b);
    }
    if (y >= P) return false;
    const y2 = mod(y * y);
    const u = mod(y2 - 1n);
    const v = mod(D * y2 + 1n);
    if (v === 0n) return false;
    const vInv = modPow(v, P - 2n);
    const x2 = mod(u * vInv);
    if (x2 === 0n) return signBit === 0;
    // Euler's criterion: x2 is a quadratic residue mod P iff x2^((P-1)/2) === 1 (mod P)
    return modPow(x2, P_MINUS_1_HALF) === 1n;
  }

  async function sha256(bytes) {
    const subtle = (typeof crypto !== 'undefined' && crypto.subtle)
      ? crypto.subtle
      : require('node:crypto').webcrypto.subtle;
    const buf = await subtle.digest('SHA-256', bytes);
    return new Uint8Array(buf);
  }

  function concatBytes(parts) {
    const total = parts.reduce((sum, p) => sum + p.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      out.set(p, offset);
      offset += p.length;
    }
    return out;
  }

  async function findProgramAddress(seeds, programIdBase58) {
    const programBytes = decodeBase58(programIdBase58);
    if (programBytes.length !== 32) throw new Error('Invalid program ID');
    for (let bump = 255; bump >= 0; bump--) {
      const payload = concatBytes([...seeds, new Uint8Array([bump]), programBytes, PDA_MARKER]);
      const hash = await sha256(payload);
      if (!isOnEd25519Curve(hash)) {
        return { address: encodeBase58(hash), bump };
      }
    }
    throw new Error('Unable to find viable program address bump');
  }

  async function deriveAssociatedTokenAddress(ownerBase58, mintBase58, tokenProgramIdBase58, ataProgramIdBase58) {
    const owner = decodeBase58(ownerBase58);
    const tokenProg = decodeBase58(tokenProgramIdBase58);
    const mint = decodeBase58(mintBase58);
    if (owner.length !== 32 || tokenProg.length !== 32 || mint.length !== 32) {
      throw new Error('Invalid 32-byte Solana public key');
    }
    const { address } = await findProgramAddress([owner, tokenProg, mint], ataProgramIdBase58);
    return address;
  }

  return {
    decodeBase58,
    encodeBase58,
    isOnEd25519Curve,
    findProgramAddress,
    deriveAssociatedTokenAddress
  };
});
