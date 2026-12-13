import axios from "axios";
import { Router, type Request } from "express";
import {
  AiParseStatus,
  MessageIntent,
  OrderChannel,
  Prisma,
  WhatsappDeliveryStatus,
  WhatsappDirection,
} from "@prisma/client";
import { generateChatbotReplyWithAi } from "../lib/ai-service";
import { normalizePhoneNumber, resolveOrCreateCustomer } from "../lib/customer-service";
import { badRequest } from "../lib/http-error";
import { INTENT_TO_LABEL, STATUS_TO_LABEL } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { WhatsappMessageItem } from "../lib/types";
import { searchKnowledgeByVector } from "../lib/vector-search";
import {
  getWhatsappConfig,
  maskSecret,
  saveWhatsappConfig,
  verifyMetaWebhookSignature,
  type ResolvedWhatsappConfig,
} from "../lib/whatsapp-config";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  whatsappConfigSchema,
  whatsappMessagesQuerySchema,
  whatsappReplySchema,
  whatsappTestSendSchema,
} from "../validators/schemas";

const router = Router();
const META_GRAPH_VERSION = "v21.0";

function extractGraphError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const graphErr = (err.response?.data as { error?: { message?: string; code?: number } } | null)
      ?.error;
    if (graphErr?.message) return graphErr.message;
    return err.message;
  }
  return err instanceof Error ? err.message : "Gagal menghubungi Meta WhatsApp Cloud API.";
}

async function markWhatsappMessageRead(
  cfg: ResolvedWhatsappConfig,
  waMessageId: string | null | undefined,
): Promise<void> {
  if (!cfg.isConfigured || !waMessageId) return;
  await axios
    .post(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${cfg.phoneNumberId}/messages`,
      {
        messaging_product: "whatsapp",
        status: "read",
        message_id: waMessageId,
      },
      {
        timeout: 8000,
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          "Content-Type": "application/json",
        },
      },
    )
    .catch(() => {
      // non-blocking read receipt
    });
}

async function dispatchWhatsappCloudMessage(
  cfg: ResolvedWhatsappConfig,
  toPhone: string,
  body: string,
): Promise<{ status: WhatsappDeliveryStatus; waMessageId: string | null; detail?: string }> {
  if (!cfg.isConfigured) {
    return {
      status: WhatsappDeliveryStatus.FAILED,
      waMessageId: null,
      detail: "WhatsApp Business Cloud API belum terhubung (Phone Number ID / Access Token kosong).",
    };
  }

  try {
    const response = await axios.post<{ messages?: Array<{ id?: string }> }>(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${cfg.phoneNumberId}/messages`,
      {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: toPhone,
        type: "text",
        text: { preview_url: false, body },
      },
      {
        timeout: 12000,
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          "Content-Type": "application/json",
        },
      },
    );
    const waMessageId = response.data?.messages?.[0]?.id ?? null;
    return { status: WhatsappDeliveryStatus.SENT, waMessageId };
  } catch (err) {
    const detail = extractGraphError(err);
    console.error("[WhatsApp Cloud API Error]", detail);
    return { status: WhatsappDeliveryStatus.FAILED, waMessageId: null, detail };
  }
}

type PrismaWhatsappRecord = Prisma.WhatsappMessageGetPayload<{
  include: {
    customer: { select: { name: true } };
    order: { select: { orderCode: true } };
  };
}>;

function mapWhatsappMessage(row: PrismaWhatsappRecord): WhatsappMessageItem {
  return {
    id: row.id,
    waMessageId: row.waMessageId,
    customerId: row.customerId,
    customerName: row.customer?.name ?? row.senderName ?? null,
    orderId: row.orderId,
    orderCode: row.order?.orderCode ?? null,
    aiParseLogId: row.aiParseLogId,
    phoneNumber: row.phoneNumber,
    senderName: row.senderName,
    direction: row.direction,
    body: row.body,
    intent: row.intent ? INTENT_TO_LABEL[row.intent] : null,
    intentCode: row.intent ?? null,
    intentConfidence: row.intentConfidence,
    isAutoReply: row.isAutoReply,
    handoffRequired: row.handoffRequired,
    deliveryStatus: row.deliveryStatus,
    modelName: row.modelName,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Pipeline nyata Webhook WhatsApp Business -> AI Chatbot Terpadu -> Balasan Otomatis di WhatsApp Business.
 */
async function processRealInboundWebhookMessage(
  cfg: ResolvedWhatsappConfig,
  params: {
    phoneNumber: string;
    senderName?: string | null;
    text: string;
    waMessageId?: string | null;
  },
) {
  const normalizedPhone = normalizePhoneNumber(params.phoneNumber) || params.phoneNumber.trim();
  const displaySender = params.senderName?.trim() || `Customer WA ${normalizedPhone.slice(-4)}`;

  await markWhatsappMessageRead(cfg, params.waMessageId);

  const customer = await resolveOrCreateCustomer(prisma, {
    name: displaySender,
    phone: normalizedPhone,
  });

  const [recentOrderRecords, vectorSearch] = await Promise.all([
    prisma.order.findMany({
      where: { customerId: customer.id },
      include: { product: { select: { name: true } } },
      orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
      take: 3,
    }),
    searchKnowledgeByVector(params.text, { limit: 3, minScore: 0.05 }),
  ]);

  const chatbot = await generateChatbotReplyWithAi({
    rawText: params.text,
    senderName: customer.name,
    recentOrders: recentOrderRecords.map((o) => ({
      orderCode: o.orderCode,
      product: o.product.name,
      quantity: o.quantity,
      shippedQty: o.shippedQty,
      status: STATUS_TO_LABEL[o.status],
      deadline: o.deadlineAt.toISOString().slice(0, 10),
    })),
    knowledgeContext: vectorSearch.results.map((r) => ({
      title: r.title,
      category: r.category,
      content: r.content,
      similarity: r.similarity,
    })),
  });

  const parseLog = await prisma.aiParseLog.create({
    data: {
      customerId: customer.id,
      sourceChannel: OrderChannel.WHATSAPP,
      rawText: params.text,
      intent: chatbot.intentCode,
      intentConfidence: chatbot.intentConfidence,
      extractedData: chatbot.parsedOrder
        ? ({
            ...chatbot.parsedOrder.extracted,
            customer: chatbot.parsedOrder.extracted.customer || customer.name,
            customerId: customer.id,
            customerContact: normalizedPhone,
            details: chatbot.parsedOrder.details as unknown as Prisma.InputJsonValue,
            uncertainFields: chatbot.parsedOrder.uncertainFields,
            summary: chatbot.parsedOrder.summary,
            serviceMode: chatbot.serviceMode,
          } as Prisma.InputJsonValue)
        : ({
            customer: customer.name,
            customerId: customer.id,
            autoReply: chatbot.replyText,
            knowledgeEngine: vectorSearch.engine,
          } as Prisma.InputJsonValue),
      needsReview: chatbot.shouldHandoffToAdmin,
      status: chatbot.shouldHandoffToAdmin ? AiParseStatus.DRAFT : AiParseStatus.REVIEWED,
      modelName: chatbot.modelName,
      reviewedAt: chatbot.shouldHandoffToAdmin ? null : new Date(),
    },
  });

  await prisma.whatsappMessage.create({
    data: {
      waMessageId: params.waMessageId || null,
      customerId: customer.id,
      aiParseLogId: parseLog.id,
      phoneNumber: normalizedPhone,
      senderName: customer.name,
      direction: WhatsappDirection.INBOUND,
      body: params.text,
      intent: chatbot.intentCode,
      intentConfidence: chatbot.intentConfidence,
      isAutoReply: false,
      handoffRequired: chatbot.shouldHandoffToAdmin,
      deliveryStatus: WhatsappDeliveryStatus.RECEIVED,
      modelName: chatbot.modelName,
      metadata: {
        knowledgeMatches: vectorSearch.results.map((r) => ({
          title: r.title,
          similarity: r.similarity,
        })),
        vectorEngine: vectorSearch.engine,
      },
    },
  });

  if (cfg.autoReplyEnabled) {
    const dispatch = await dispatchWhatsappCloudMessage(cfg, normalizedPhone, chatbot.replyText);
    await prisma.whatsappMessage.create({
      data: {
        waMessageId: dispatch.waMessageId,
        customerId: customer.id,
        aiParseLogId: parseLog.id,
        phoneNumber: normalizedPhone,
        senderName: cfg.verifiedName || "GSP Apparel AI Chatbot",
        direction: WhatsappDirection.OUTBOUND,
        body: chatbot.replyText,
        intent: chatbot.intentCode,
        intentConfidence: chatbot.intentConfidence,
        isAutoReply: true,
        handoffRequired: chatbot.shouldHandoffToAdmin,
        deliveryStatus: dispatch.status,
        modelName: chatbot.modelName,
        metadata: {
          suggestedActions: chatbot.suggestedActions,
          dispatchDetail: dispatch.detail ?? null,
        },
      },
    });
  }
}

// Meta WhatsApp Business Cloud API Webhook Verification (Public)
router.get("/webhook", async (req, res) => {
  const cfg = await getWhatsappConfig();
  const mode = String(req.query["hub.mode"] ?? "");
  const token = String(req.query["hub.verify_token"] ?? "");
  const challenge = String(req.query["hub.challenge"] ?? "");

  if (mode === "subscribe" && token === cfg.verifyToken) {
    res.status(200).send(challenge);
    return;
  }
  res.status(403).json({ success: false, error: "Verify token WhatsApp Business tidak valid." });
});

// Meta WhatsApp Business Cloud API Incoming Webhook (Public)
router.post("/webhook", async (req, res) => {
  try {
    const cfg = await getWhatsappConfig();
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header("x-hub-signature-256");

    if (!verifyMetaWebhookSignature(rawBody, signature, cfg.appSecret)) {
      res.status(401).json({ success: false, error: "Signature webhook Meta tidak valid." });
      return;
    }

    const body = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              id?: string;
              from?: string;
              type?: string;
              text?: { body?: string };
            }>;
          };
        }>;
      }>;
    };

    const processed: string[] = [];
    for (const entry of body?.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        const contacts = value?.contacts ?? [];
        for (const msg of value?.messages ?? []) {
          if (msg.type !== "text" || !msg.text?.body || !msg.from) continue;
          if (msg.id) {
            const exists = await prisma.whatsappMessage.findUnique({
              where: { waMessageId: msg.id },
              select: { id: true },
            });
            if (exists) continue;
          }
          const contact = contacts.find((c) => c.wa_id === msg.from) ?? contacts[0];
          await processRealInboundWebhookMessage(cfg, {
            phoneNumber: msg.from,
            senderName: contact?.profile?.name ?? null,
            text: msg.text.body,
            waMessageId: msg.id ?? null,
          });
          processed.push(msg.id || msg.from);
        }
      }
    }

    res.status(200).json({ success: true, processedCount: processed.length });
  } catch (err) {
    console.error("[WhatsApp Webhook Error]", err);
    res.status(200).json({ success: false, received: true });
  }
});

// Status & Konfigurasi Koneksi WhatsApp Business Cloud API (Admin)
router.get("/status", requireAdmin, async (_req, res, next) => {
  try {
    const [cfg, totalMessages, autoReplies, handoffCount] = await Promise.all([
      getWhatsappConfig(),
      prisma.whatsappMessage.count(),
      prisma.whatsappMessage.count({ where: { isAutoReply: true } }),
      prisma.whatsappMessage.count({
        where: { direction: WhatsappDirection.INBOUND, handoffRequired: true },
      }),
    ]);

    res.json({
      success: true,
      connected: cfg.isConfigured && Boolean(cfg.verifiedName || cfg.lastVerifiedAt),
      cloudApiConfigured: cfg.isConfigured,
      autoReplyEnabled: cfg.autoReplyEnabled,
      webhookPath: "/api/v1/whatsapp/webhook",
      config: {
        phoneNumberId: cfg.phoneNumberId,
        businessAccountId: cfg.businessAccountId,
        verifyToken: cfg.verifyToken,
        hasAccessToken: Boolean(cfg.accessToken),
        accessTokenMasked: maskSecret(cfg.accessToken),
        hasAppSecret: Boolean(cfg.appSecret),
        verifiedName: cfg.verifiedName,
        displayPhoneNumber: cfg.displayPhoneNumber,
        qualityRating: cfg.qualityRating,
        lastVerifiedAt: cfg.lastVerifiedAt,
        source: cfg.source,
      },
      stats: {
        totalMessages,
        autoReplies,
        handoffCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Simpan Kredensial & Toggle Balas Otomatis WhatsApp Business (Admin)
router.put(
  "/config",
  requireAdmin,
  validateBody(whatsappConfigSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        phoneNumberId?: string;
        businessAccountId?: string;
        accessToken?: string;
        verifyToken?: string;
        appSecret?: string;
        autoReplyEnabled?: boolean;
      };

      const saved = await saveWhatsappConfig(body);
      res.json({
        success: true,
        cloudApiConfigured: saved.isConfigured,
        autoReplyEnabled: saved.autoReplyEnabled,
        config: {
          phoneNumberId: saved.phoneNumberId,
          businessAccountId: saved.businessAccountId,
          verifyToken: saved.verifyToken,
          hasAccessToken: Boolean(saved.accessToken),
          accessTokenMasked: maskSecret(saved.accessToken),
          hasAppSecret: Boolean(saved.appSecret),
          verifiedName: saved.verifiedName,
          displayPhoneNumber: saved.displayPhoneNumber,
          qualityRating: saved.qualityRating,
          lastVerifiedAt: saved.lastVerifiedAt,
          source: saved.source,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// Verifikasi Koneksi Langsung ke Meta Graph API (Admin)
router.post("/test-connection", requireAdmin, async (_req, res, next) => {
  try {
    const cfg = await getWhatsappConfig();
    if (!cfg.phoneNumberId || !cfg.accessToken) {
      next(badRequest("Isi Phone Number ID dan Access Token Meta terlebih dahulu."));
      return;
    }

    try {
      const response = await axios.get<{
        verified_name?: string;
        display_phone_number?: string;
        quality_rating?: string;
      }>(`https://graph.facebook.com/${META_GRAPH_VERSION}/${cfg.phoneNumberId}`, {
        params: { fields: "verified_name,display_phone_number,quality_rating" },
        timeout: 10000,
        headers: { Authorization: `Bearer ${cfg.accessToken}` },
      });

      const updated = await saveWhatsappConfig({
        verifiedName: response.data.verified_name || "WhatsApp Business",
        displayPhoneNumber: response.data.display_phone_number || cfg.phoneNumberId,
        qualityRating: response.data.quality_rating || null,
        lastVerifiedAt: new Date(),
      });

      res.json({
        success: true,
        verifiedName: updated.verifiedName,
        displayPhoneNumber: updated.displayPhoneNumber,
        qualityRating: updated.qualityRating,
        lastVerifiedAt: updated.lastVerifiedAt,
      });
    } catch (err) {
      next(badRequest(`Koneksi Meta gagal: ${extractGraphError(err)}`));
    }
  } catch (err) {
    next(err);
  }
});

// Kirim Pesan Uji Nyata ke Nomor WhatsApp melalui Meta Cloud API (Admin)
router.post(
  "/test-send",
  requireAdmin,
  validateBody(whatsappTestSendSchema),
  async (req, res, next) => {
    try {
      const cfg = await getWhatsappConfig();
      if (!cfg.isConfigured) {
        next(badRequest("Hubungkan WhatsApp Business Cloud API terlebih dahulu."));
        return;
      }

      const body = req.body as { phoneNumber: string; text?: string };
      const normalizedPhone = normalizePhoneNumber(body.phoneNumber) || body.phoneNumber.trim();
      const text =
        body.text?.trim() ||
        "Halo! Ini pesan uji koneksi otomatis dari GSP Apparel WhatsApp Business AI Chatbot.";

      const dispatch = await dispatchWhatsappCloudMessage(cfg, normalizedPhone, text);
      if (dispatch.status !== WhatsappDeliveryStatus.SENT) {
        next(badRequest(`Gagal mengirim ke WhatsApp: ${dispatch.detail || "Periksa token/nomor."}`));
        return;
      }

      const saved = await prisma.whatsappMessage.create({
        data: {
          waMessageId: dispatch.waMessageId,
          phoneNumber: normalizedPhone,
          senderName: cfg.verifiedName || req.user!.name,
          direction: WhatsappDirection.OUTBOUND,
          body: text,
          isAutoReply: false,
          deliveryStatus: WhatsappDeliveryStatus.SENT,
          sentById: req.user!.id,
        },
        include: {
          customer: { select: { name: true } },
          order: { select: { orderCode: true } },
        },
      });

      res.status(201).json({
        success: true,
        message: mapWhatsappMessage(saved),
      });
    } catch (err) {
      next(err);
    }
  },
);

// Log Pesan Masuk & Balasan Otomatis WhatsApp Business (Admin)
router.get(
  "/messages",
  requireAdmin,
  validateQuery(whatsappMessagesQuerySchema),
  async (req, res, next) => {
    try {
      const phoneNumber = String(req.query.phoneNumber ?? "").trim();
      const customerId = String(req.query.customerId ?? "").trim();
      const filter = String(req.query.filter ?? "all");
      const limit = Number(req.query.limit ?? 50);

      const where: Prisma.WhatsappMessageWhereInput = {};
      if (phoneNumber) {
        where.phoneNumber = { contains: phoneNumber, mode: "insensitive" };
      }
      if (customerId) {
        where.customerId = customerId;
      }
      if (filter === "handoff") {
        where.direction = WhatsappDirection.INBOUND;
        where.handoffRequired = true;
      } else if (filter === "order") {
        where.intent = MessageIntent.PEMESANAN;
      } else if (filter === "complaint") {
        where.intent = MessageIntent.KELUHAN;
      }

      const records = await prisma.whatsappMessage.findMany({
        where,
        include: {
          customer: { select: { name: true } },
          order: { select: { orderCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      });

      res.json({
        success: true,
        items: records.map(mapWhatsappMessage),
        total: records.length,
      });
    } catch (err) {
      next(err);
    }
  },
);

// Balas Langsung ke WhatsApp Customer via Cloud API (Admin)
router.post(
  "/reply",
  requireAdmin,
  validateBody(whatsappReplySchema),
  async (req, res, next) => {
    try {
      const cfg = await getWhatsappConfig();
      if (!cfg.isConfigured) {
        next(
          badRequest(
            "WhatsApp Business Cloud API belum terhubung. Hubungkan kredensial Meta atau buka langsung di WhatsApp.",
          ),
        );
        return;
      }

      const body = req.body as {
        phoneNumber: string;
        customerId?: string | null;
        orderId?: string | null;
        text: string;
      };

      const normalizedPhone = normalizePhoneNumber(body.phoneNumber) || body.phoneNumber.trim();
      const dispatch = await dispatchWhatsappCloudMessage(cfg, normalizedPhone, body.text);

      if (dispatch.status !== WhatsappDeliveryStatus.SENT) {
        next(badRequest(`Gagal mengirim pesan WhatsApp: ${dispatch.detail || "Periksa koneksi."}`));
        return;
      }

      const saved = await prisma.whatsappMessage.create({
        data: {
          waMessageId: dispatch.waMessageId,
          customerId: body.customerId || null,
          orderId: body.orderId || null,
          phoneNumber: normalizedPhone,
          senderName: req.user!.name,
          direction: WhatsappDirection.OUTBOUND,
          body: body.text,
          isAutoReply: false,
          deliveryStatus: dispatch.status,
          sentById: req.user!.id,
        },
        include: {
          customer: { select: { name: true } },
          order: { select: { orderCode: true } },
        },
      });

      res.status(201).json({
        success: true,
        message: mapWhatsappMessage(saved),
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
