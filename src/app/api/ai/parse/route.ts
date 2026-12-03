import { NextResponse } from "next/server";
import { AiParseStatus, MessageIntent, OrderChannel } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseOrderWithAi } from "@/lib/ai-parser";
import { aiParseSchema } from "@/lib/validators";
import type { AiParseResponse } from "@/lib/types";

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = aiParseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Teks tidak valid untuk diproses AI." },
        { status: 400 },
      );
    }

    const result = await parseOrderWithAi(parsed.data.text);
    const isOrder = result.intentCode === MessageIntent.PEMESANAN;

    const log = await prisma.aiParseLog.create({
      data: {
        sourceChannel: parsed.data.sourceChannel as OrderChannel,
        rawText: parsed.data.text,
        intent: result.intentCode,
        intentConfidence: result.intentConfidence,
        extractedData: {
          ...result.extracted,
          detailsCount: result.details.length,
          uncertainFields: result.uncertainFields,
        },
        needsReview: isOrder,
        status: isOrder ? AiParseStatus.DRAFT : AiParseStatus.REVIEWED,
        modelName: result.modelName,
        createdById: auth.user.id,
        reviewedAt: isOrder ? null : new Date(),
      },
    });

    const payload: AiParseResponse = {
      aiParseLogId: log.id,
      intent: result.intent,
      intentCode: result.intentCode,
      intentConfidence: result.intentConfidence,
      modelName: result.modelName,
      needsReview: result.needsReview,
      summary: result.summary,
      extracted: result.extracted,
      details: result.details,
      uncertainFields: result.uncertainFields,
    };

    return NextResponse.json(payload);
  } catch (error) {
    console.error("POST /api/ai/parse error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses teks dengan AI." },
      { status: 500 },
    );
  }
}
