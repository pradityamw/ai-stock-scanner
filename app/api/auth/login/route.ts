import { NextResponse } from "next/server";
import { signToken, getAuthConfig } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { email, password } = await request.json();
    const config = getAuthConfig();

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email dan password harus diisi." },
        { status: 400 }
      );
    }

    // Validasi kredensial (case-insensitive email, case-sensitive password)
    if (
      email.toLowerCase() === config.email.toLowerCase() &&
      password === config.password
    ) {
      const oneDay = 24 * 60 * 60 * 1000;
      const expiresAt = Date.now() + oneDay;

      // Buat token JWT
      const token = await signToken(
        { email: config.email, exp: expiresAt },
        config.secret
      );

      const response = NextResponse.json({
        success: true,
        message: "Login berhasil!",
      });

      // Simpan di HTTP-only cookie
      response.cookies.set("session", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 24 * 60 * 60, // 24 jam (dalam detik)
      });

      return response;
    }

    return NextResponse.json(
      { success: false, error: "Email atau password salah." },
      { status: 401 }
    );
  } catch (err) {
    console.error("Login API Error:", err);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan internal server." },
      { status: 500 }
    );
  }
}

export const dynamic = "force-dynamic";
