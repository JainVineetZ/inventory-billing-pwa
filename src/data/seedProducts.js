export const SEED_PRODUCTS = [];
export const SEED_BILLS = [];

export const SAMPLE_EXTRACTED_PURCHASE = {
  supplierName: 'Example Supplier',
  invoiceNo: 'SAMPLE-001',
  invoiceDate: new Date().toISOString().slice(0, 10),
  items: [
    {
      rawName: 'Example Cooking Oil 1L Pouch',
      qty: 2,
      packSize: 'Box/Carton',
      multiplier: 12,
      mrp: 120,
      purchaseRate: 95,
    },
    {
      rawName: 'Example Bath Soap 100g',
      qty: 6,
      packSize: 'Single Nos',
      multiplier: 1,
      mrp: 35,
      purchaseRate: 28,
    },
  ],
};
