export function adjust(stock, sku, units) {
  const next = (stock[sku] ?? 0) + units;
  if (next < 0) throw new Error("Not enough stock");
  return { ...stock, [sku]: next };
}
