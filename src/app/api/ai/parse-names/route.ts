import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { parseNameListText } from "@/lib/ai-parser";
import { aiParseNamesSchema } from "@/lib/validators";

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = aiParseNamesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Daftar nama tidak valid." },
        { status: 400 },
      );
    }

    const rows = parseNameListText(parsed.data.text);
    if (rows.length === 0) {
      return NextResponse.json(
        {
          error:
            "Belum ada baris nama + ukuran/lengan yang dikenali. Contoh format: '1. Lia M pendek'.",
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ rows });
  } catch (error) {
    console.error("POST /api/ai/parse-names error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membaca daftar nama." },
      { status: 500 },
    );
  }
}
