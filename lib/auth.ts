// ============================================================
// Authentication Utilities (Web Crypto API)
// Standard HMAC-SHA256 JWT signature for Next.js Edge Runtime
// ============================================================

const encoder = new TextEncoder();

/**
 * Mendapatkan CryptoKey untuk penandatanganan HMAC-SHA256
 */
async function getCryptoKey(secret: string): Promise<CryptoKey> {
  const keyData = encoder.encode(secret);
  return crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Membuat JWT ditandatangani HMAC-SHA256
 */
export async function signToken(payload: Record<string, any>, secret: string): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  
  // Safe base64url encoding
  const headerStr = btoa(JSON.stringify(header))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
    
  const payloadStr = btoa(JSON.stringify(payload))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
    
  const signInput = `${headerStr}.${payloadStr}`;
  
  const key = await getCryptoKey(secret);
  const signatureBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(signInput));
  
  const signatureArray = Array.from(new Uint8Array(signatureBuffer));
  const signatureStr = btoa(String.fromCharCode(...signatureArray))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
    
  return `${signInput}.${signatureStr}`;
}

/**
 * Memverifikasi JWT dan mengembalikan payload jika valid
 */
export async function verifyToken(token: string, secret: string): Promise<Record<string, any> | null> {
  if (!token) return null;
  
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    
    const [headerStr, payloadStr, signatureStr] = parts;
    const signInput = `${headerStr}.${payloadStr}`;
    
    const key = await getCryptoKey(secret);
    
    // Decode base64url signature back to bytes
    const signatureBinary = atob(signatureStr.replace(/-/g, "+").replace(/_/g, "/"));
    const signatureBytes = new Uint8Array(signatureBinary.length);
    for (let i = 0; i < signatureBinary.length; i++) {
      signatureBytes[i] = signatureBinary.charCodeAt(i);
    }
    
    const isValid = await crypto.subtle.verify("HMAC", key, signatureBytes, encoder.encode(signInput));
    if (!isValid) return null;
    
    const payload = JSON.parse(atob(payloadStr.replace(/-/g, "+").replace(/_/g, "/")));
    
    // Validasi masa kadaluwarsa (exp)
    if (payload.exp && Date.now() > payload.exp) {
      console.warn("⚠️ JWT Token has expired");
      return null;
    }
    
    return payload;
  } catch (err) {
    console.error("❌ JWT verify error:", err);
    return null;
  }
}

/**
 * Konfigurasi Autentikasi Pemilik (Owner Credentials)
 */
export function getAuthConfig() {
  return {
    email: process.env.OWNER_EMAIL || "ownertrade@trade.com",
    password: process.env.OWNER_PASSWORD || "OwnerTrade123",
    secret: process.env.AUTH_SECRET || "ai-stock-hunter-indonesia-super-secret-key-2026-xyz",
    cronSecret: process.env.CRON_SECRET || "cron-secret-api-key-bypass-12345",
  };
}
