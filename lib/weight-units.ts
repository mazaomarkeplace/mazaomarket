export type WeightUnit = "kg" | "tons";

const kilogramsPerUnit: Record<WeightUnit, number> = { kg: 1, tons: 1000 };

export function isWeightUnit(value: unknown): value is WeightUnit {
  return value === "kg" || value === "tons";
}

export function convertWeight(value: number, fromUnit: WeightUnit, toUnit: WeightUnit) {
  return value * kilogramsPerUnit[fromUnit] / kilogramsPerUnit[toUnit];
}

export function normalizeWeight(value: number, unit: WeightUnit) {
  if (unit === "kg" && value >= 1000) {
    return { value: convertWeight(value, "kg", "tons"), unit: "tons" as const };
  }
  if (unit === "tons" && value < 1) {
    return { value: convertWeight(value, "tons", "kg"), unit: "kg" as const };
  }
  return { value, unit };
}

export function convertWeightUnitPrice(value: number, fromUnit: WeightUnit, toUnit: WeightUnit) {
  return value * kilogramsPerUnit[toUnit] / kilogramsPerUnit[fromUnit];
}

export function formatWeightUnit(value: string) {
  return value === "tons" ? "t" : value;
}
