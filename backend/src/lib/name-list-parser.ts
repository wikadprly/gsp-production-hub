import { getProductDetailProfile } from "./product-config";
import type { DetailRow } from "./types";

/**
 * Utility terstruktur untuk mengubah teks daftar penerima per baris (mis. copy-paste
 * daftar nama & ukuran dari WhatsApp/Excel) menjadi baris rincian item pesanan.
 */
export function parseNameListText(text: string, productName?: string): DetailRow[] {
  const rows: DetailRow[] = [];
  const profile = getProductDetailProfile(productName);
  const normalized = text.replace(/\s+dan\s+/gi, ", ").replace(/\r\n/g, "\n");

  if (!profile.hasApparelSize) {
    const lines = text
      .replace(/\r\n/g, "\n")
      .split(/\n|;/)
      .map((line) => line.trim())
      .filter(Boolean);

    for (const line of lines) {
      const cleaned = line.replace(/^\d+[.)]\s*/, "").replace(/^[-•*]\s*/, "").trim();
      if (!cleaned) continue;

      const parts = cleaned
        .split(/\s+[-–|]\s+|\s*,\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      const namePart = parts[0] || "";
      if (!namePart || namePart.length > 80) continue;

      const rest = parts.slice(1);
      const matchedSpec = rest.find((part) =>
        profile.sizeOptions.some((opt) => opt.toLowerCase() === part.toLowerCase()),
      );
      const otherParts = rest.filter((part) => part !== matchedSpec);

      rows.push({
        id: `row-${Date.now()}-${rows.length + 1}`,
        name: namePart,
        size: matchedSpec
          ? profile.sizeOptions.find((opt) => opt.toLowerCase() === matchedSpec.toLowerCase()) ||
            profile.defaultSize
          : profile.defaultSize,
        sleeve: "Pendek",
        nameTag: otherParts[0] || "",
        logo: "Tanpa logo",
        extra: otherParts[1] || "",
        notes: otherParts.slice(2).join(", "),
        uncertain: false,
      });
    }

    return rows;
  }

  const candidates = normalized
    .split(/\n|,(?=\s*(?:\d+[.)]\s*)?[A-Za-z])/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    const cleaned = candidate.replace(/^\d+[.)]\s*/, "").replace(/^[-•*]\s*/, "").trim();
    const sizeMatch = cleaned.match(/(?<![A-Za-z.])\b(XXXL|XXL|XL|XS|S|M|L)\b(?!\.)/i);
    const sleeveMatch = cleaned.match(/\b(pendek|panjang)\b/i);
    if (!sizeMatch && !sleeveMatch) continue;

    let namePart = cleaned;
    if (sizeMatch && sizeMatch.index !== undefined) {
      namePart = cleaned.slice(0, sizeMatch.index);
    } else if (sleeveMatch && sleeveMatch.index !== undefined) {
      namePart = cleaned.slice(0, sleeveMatch.index);
    }
    namePart = namePart
      .replace(/^.*?\buntuk\s+/i, "")
      .replace(/[-:–]+$/, "")
      .trim();

    if (!namePart || namePart.length > 45) continue;

    const nameTagMatch = cleaned.match(/name\s*tag\s*:?\s*([A-Za-z0-9]+)/i);
    const hasGenericNameTag = /\bdengan\s+name\s*tag\b/i.test(cleaned);
    const logoMatch = cleaned.match(/\b(dada\s+kiri|dada\s+kanan|lengan|punggung|tanpa\s+logo)\b/i);
    const extraMatch = cleaned.match(/\b(pin|lanyard|id\s*card)\b/i);

    const size = sizeMatch ? sizeMatch[1].toUpperCase() : profile.defaultSize;
    const sleeve = !profile.hasSleeve
      ? "Pendek"
      : sleeveMatch && sleeveMatch[1].toLowerCase() === "panjang"
        ? "Panjang"
        : sleeveMatch
          ? "Pendek"
          : profile.defaultSleeve;
    const uncertain = !sizeMatch || (profile.hasSleeve && !sleeveMatch);

    rows.push({
      id: `row-${Date.now()}-${rows.length + 1}`,
      name: namePart,
      size,
      sleeve,
      nameTag: nameTagMatch
        ? nameTagMatch[1].toUpperCase()
        : hasGenericNameTag
          ? namePart.split(/\s+/)[0].toUpperCase()
          : "",
      logo: logoMatch
        ? logoMatch[1].charAt(0).toUpperCase() + logoMatch[1].slice(1).toLowerCase()
        : profile.defaultLogo,
      extra: extraMatch ? extraMatch[1] : "",
      notes: uncertain
        ? profile.hasSleeve
          ? "Ukuran atau lengan belum disebutkan lengkap"
          : "Ukuran belum disebutkan lengkap"
        : "",
      uncertain,
    });
  }

  return rows;
}
