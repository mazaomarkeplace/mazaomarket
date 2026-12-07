export type WeightUnit = "kg" | "tons";

export function isWeightUnit(value: unknown): value is WeightUnit {
  return value === "kg" || value === "tons";
}

export function formatWeightUnit(value: string) {
  return value === "tons" ? "t" : value;
}
