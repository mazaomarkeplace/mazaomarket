export type WeightUnit = "kg" | "tons";

const kilogramsPerUnit: Record<WeightUnit, number> = { kg: 1, tons: 1000 };

export function isWeightUnit(value: unknown): value is WeightUnit {
  return value === "kg" || value === "tons";
}

export function convertWeight(value: number, fromUnit: WeightUnit, toUnit: WeightUnit) {
  return value * kilogramsPerUnit[fromUnit] / kilogramsPerUnit[toUnit];
}

export function convertWeightUnitPrice(value: number, fromUnit: WeightUnit, toUnit: WeightUnit) {
  return value * kilogramsPerUnit[toUnit] / kilogramsPerUnit[fromUnit];
}

export function formatWeightUnit(value: string) {
  return value === "tons" ? "t" : value;
}
