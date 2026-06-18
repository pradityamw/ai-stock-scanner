import { NextResponse } from "next/server";
import {
  sendTelegramNotification,
  formatTestMessage,
} from "@/lib/telegram";

/**
 * POST /api/alerts/test
 * Kirim pesan test ke Telegram untuk verifikasi koneksi bot.
 */
export async function POST() {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const chatId   = process.env.TELEGRAM_CHAT_ID;

  if (
    !botToken || !chatId ||
    botToken === "your-telegram-bot-token-here" ||
    chatId   === "your-telegram-chat-id-here"
  ) {
    return NextResponse.json({
      success: false,
      error:   "Telegram belum dikonfigurasi. Tambahkan TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di .env.local",
    }, { status: 400 });
  }

  const text = formatTestMessage();
  const sent = await sendTelegramNotification(text);

  if (sent) {
    return NextResponse.json({ success: true, message: "Pesan test berhasil dikirim ke Telegram!" });
  } else {
    return NextResponse.json({
      success: false,
      error:   "Gagal mengirim pesan. Cek TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID.",
    }, { status: 500 });
  }
}

export const dynamic = "force-dynamic";
