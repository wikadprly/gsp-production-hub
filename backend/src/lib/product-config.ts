export type ProductDetailCategory = "apparel" | "sleeveless_apparel" | "non_apparel";

export type ProductDetailProfile = {
  category: ProductDetailCategory;
  hasApparelSize: boolean;
  hasSleeve: boolean;
  hasLogoPosition: boolean;
  sizeOptions: string[];
  defaultSize: string;
  defaultSleeve: "Pendek" | "Panjang";
  defaultLogo: string;
};

const APPAREL_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"];

const NON_APPAREL_PROFILES: Record<
  string,
  { sizeOptions: string[]; defaultSize: string }
> = {
  lanyard: {
    sizeOptions: ["Standar", "2 cm", "2.5 cm", "1.5 cm"],
    defaultSize: "Standar",
  },
  "id card": {
    sizeOptions: ["Standar (PVC)", "B2", "B3", "B4", "Akrilik"],
    defaultSize: "Standar (PVC)",
  },
  plakat: {
    sizeOptions: ["Akrilik Standar", "Akrilik Besar", "Kayu", "Kristal"],
    defaultSize: "Akrilik Standar",
  },
  pin: {
    sizeOptions: ["44 mm", "58 mm", "32 mm", "Standar"],
    defaultSize: "44 mm",
  },
};

export function getProductDetailProfile(productName?: string | null): ProductDetailProfile {
  const normalized = (productName ?? "").trim().toLowerCase();

  if (normalized === "vest" || normalized.includes("rompi")) {
    return {
      category: "sleeveless_apparel",
      hasApparelSize: true,
      hasSleeve: false,
      hasLogoPosition: true,
      sizeOptions: APPAREL_SIZES,
      defaultSize: "M",
      defaultSleeve: "Pendek",
      defaultLogo: "Dada kiri",
    };
  }

  for (const [key, spec] of Object.entries(NON_APPAREL_PROFILES)) {
    if (normalized === key || normalized.includes(key)) {
      return {
        category: "non_apparel",
        hasApparelSize: false,
        hasSleeve: false,
        hasLogoPosition: false,
        sizeOptions: spec.sizeOptions,
        defaultSize: spec.defaultSize,
        defaultSleeve: "Pendek",
        defaultLogo: "Tanpa logo",
      };
    }
  }

  const isJacket = normalized.includes("jaket");
  return {
    category: "apparel",
    hasApparelSize: true,
    hasSleeve: true,
    hasLogoPosition: true,
    sizeOptions: APPAREL_SIZES,
    defaultSize: "M",
    defaultSleeve: isJacket ? "Panjang" : "Pendek",
    defaultLogo: "Dada kiri",
  };
}

export function normalizeSizeForProduct(
  productName: string | null | undefined,
  rawSize: string | null | undefined,
): string {
  const profile = getProductDetailProfile(productName);
  const trimmed = (rawSize ?? "").trim();
  if (!trimmed) return profile.defaultSize;

  if (!profile.hasApparelSize && APPAREL_SIZES.includes(trimmed.toUpperCase())) {
    return profile.defaultSize;
  }

  if (profile.hasApparelSize && !APPAREL_SIZES.includes(trimmed.toUpperCase())) {
    return profile.defaultSize;
  }

  return profile.hasApparelSize ? trimmed.toUpperCase() : trimmed;
}
