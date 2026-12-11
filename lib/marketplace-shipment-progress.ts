export type MarketplaceShipmentProgressItem = {
  status: string;
  shipping_carrier: string | null;
  tracking_number: string | null;
};

export function getMarketplaceShipmentProgress<T extends MarketplaceShipmentProgressItem>(items: readonly T[]) {
  const shippedItems: T[] = [];
  const pendingItems: T[] = [];

  for (const item of items) {
    if (item.shipping_carrier?.trim() && item.tracking_number?.trim()) {
      shippedItems.push(item);
    } else if (item.status === "paid") {
      pendingItems.push(item);
    }
  }

  return {
    shippedItems,
    pendingItems,
    totalItems: items.length,
  };
}
