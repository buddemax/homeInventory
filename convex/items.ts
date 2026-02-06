import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";

export const list = query({
  args: {
    householdId: v.id("households"),
    locationId: v.optional(v.id("locations")),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let items;

    if (args.locationId) {
      const location = await ctx.db.get(args.locationId);
      if (!location || location.householdId !== args.householdId) {
        return [];
      }
      items = await ctx.db
        .query("items")
        .withIndex("by_location", (q) => q.eq("locationId", args.locationId))
        .filter((q) => q.eq(q.field("householdId"), args.householdId))
        .collect();
    } else {
      items = await ctx.db
        .query("items")
        .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
        .collect();
    }

    if (args.search) {
      const searchLower = args.search.toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(searchLower) ||
          item.description?.toLowerCase().includes(searchLower)
      );
    }

    return items;
  },
});

export const get = query({
  args: { householdId: v.id("households"), id: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    return item;
  },
});

export const getByQrCode = query({
  args: { householdId: v.id("households"), qrCode: v.string() },
  handler: async (ctx, args) => {
    const item = await ctx.db
      .query("items")
      .withIndex("by_qrCode", (q) => q.eq("qrCode", args.qrCode))
      .first();
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    return item;
  },
});

export const getByBarcode = query({
  args: { householdId: v.id("households"), barcode: v.string() },
  handler: async (ctx, args) => {
    const item = await ctx.db
      .query("items")
      .withIndex("by_barcode", (q) => q.eq("barcode", args.barcode))
      .first();
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    return item;
  },
});

export const getByNfcTag = query({
  args: { householdId: v.id("households"), nfcTagId: v.string() },
  handler: async (ctx, args) => {
    const item = await ctx.db
      .query("items")
      .withIndex("by_nfcTagId", (q) => q.eq("nfcTagId", args.nfcTagId))
      .first();
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    return item;
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    householdId: v.id("households"),
    ownerUserId: v.optional(v.id("users")),
    barcode: v.optional(v.string()),
    nfcTagId: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    price: v.optional(v.number()),
    purchaseDate: v.optional(v.number()),
    isConsumable: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    unit: v.optional(v.string()),
    minQuantity: v.optional(v.number()),
    warrantyEndDate: v.optional(v.number()),
    expectedLifetimeYears: v.optional(v.number()),
    depreciationMethod: v.optional(v.union(v.literal("linear"), v.literal("none"))),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const qrCode = `INV-${now}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    if (args.locationId) {
      const location = await ctx.db.get(args.locationId);
      if (!location || location.householdId !== args.householdId) {
        throw new Error("Location not found");
      }
    }

    const id = await ctx.db.insert("items", {
      name: args.name,
      description: args.description,
      locationId: args.locationId,
      householdId: args.householdId,
      ownerUserId: args.ownerUserId,
      barcode: args.barcode,
      qrCode,
      nfcTagId: args.nfcTagId,
      images: [],
      tags: args.tags || [],
      price: args.price,
      purchaseDate: args.purchaseDate,
      isConsumable: args.isConsumable,
      quantity: args.quantity,
      unit: args.unit,
      minQuantity: args.minQuantity,
      warrantyEndDate: args.warrantyEndDate,
      expectedLifetimeYears: args.expectedLifetimeYears,
      depreciationMethod: args.depreciationMethod,
      usageCount: 0,
      lastUsedAt: undefined,
      createdAt: now,
      updatedAt: now,
    });

    return { id, qrCode };
  },
});

export const update = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    barcode: v.optional(v.string()),
    nfcTagId: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    price: v.optional(v.number()),
    purchaseDate: v.optional(v.number()),
    isConsumable: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    unit: v.optional(v.string()),
    minQuantity: v.optional(v.number()),
    warrantyEndDate: v.optional(v.number()),
    expectedLifetimeYears: v.optional(v.number()),
    depreciationMethod: v.optional(v.union(v.literal("linear"), v.literal("none"))),
    ownerUserId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);

    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const updateData: Record<string, unknown> = { updatedAt: Date.now() };

    if (args.name !== undefined) updateData.name = args.name;
    if (args.description !== undefined) updateData.description = args.description;
    if (args.locationId !== undefined) updateData.locationId = args.locationId;
    if (args.barcode !== undefined) updateData.barcode = args.barcode;
    if (args.nfcTagId !== undefined) updateData.nfcTagId = args.nfcTagId;
    if (args.tags !== undefined) updateData.tags = args.tags;
    if (args.price !== undefined) updateData.price = args.price;
    if (args.purchaseDate !== undefined) updateData.purchaseDate = args.purchaseDate;
    if (args.isConsumable !== undefined) updateData.isConsumable = args.isConsumable;
    if (args.quantity !== undefined) updateData.quantity = args.quantity;
    if (args.unit !== undefined) updateData.unit = args.unit;
    if (args.minQuantity !== undefined) updateData.minQuantity = args.minQuantity;
    if (args.warrantyEndDate !== undefined) updateData.warrantyEndDate = args.warrantyEndDate;
    if (args.expectedLifetimeYears !== undefined) updateData.expectedLifetimeYears = args.expectedLifetimeYears;
    if (args.depreciationMethod !== undefined) updateData.depreciationMethod = args.depreciationMethod;
    if (args.ownerUserId !== undefined) updateData.ownerUserId = args.ownerUserId;

    await ctx.db.patch(id, updateData);
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("items"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Item not found");
    }
    await ctx.db.delete(args.id);
  },
});

export const addImage = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    await ctx.db.patch(args.id, {
      images: [...item.images, args.storageId],
      updatedAt: Date.now(),
    });
  },
});

export const removeImage = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    storageId: v.id("_storage"),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    await ctx.db.patch(args.id, {
      images: item.images.filter((img) => img !== args.storageId),
      updatedAt: Date.now(),
    });

    await ctx.storage.delete(args.storageId);
  },
});

export const incrementUsage = mutation({
  args: { id: v.id("items"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    await ctx.db.patch(args.id, {
      usageCount: item.usageCount + 1,
      lastUsedAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

export const getImageUrl = query({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    return await ctx.storage.getUrl(args.storageId);
  },
});

export const duplicate = mutation({
  args: {
    sourceId: v.id("items"),
    householdId: v.id("households"),
    name: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    ownerUserId: v.optional(v.id("users")),
  },
  handler: async (ctx, args) => {
    const source = await ctx.db.get(args.sourceId);
    if (!source || source.householdId !== args.householdId) {
      throw new Error("Source item not found");
    }

    if (args.locationId) {
      const location = await ctx.db.get(args.locationId);
      if (!location || location.householdId !== args.householdId) {
        throw new Error("Location not found");
      }
    }

    const now = Date.now();
    const qrCode = `INV-${now}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const id = await ctx.db.insert("items", {
      name: args.name || `${source.name} (Kopie)`,
      description: source.description,
      locationId: args.locationId !== undefined ? args.locationId : source.locationId,
      householdId: args.householdId,
      ownerUserId: args.ownerUserId ?? source.ownerUserId,
      barcode: undefined, // Barcode nicht kopieren (muss eindeutig sein)
      qrCode,
      nfcTagId: undefined, // NFC-Tag nicht kopieren (muss eindeutig sein)
      images: [], // Bilder nicht kopieren
      tags: source.tags || [],
      price: source.price,
      purchaseDate: source.purchaseDate,
      isConsumable: source.isConsumable,
      quantity: source.quantity,
      unit: source.unit,
      minQuantity: source.minQuantity,
      usageCount: 0,
      lastUsedAt: undefined,
      createdAt: now,
      updatedAt: now,
    });

    return { id, qrCode };
  },
});

export const adjustQuantity = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    amount: v.number(), // positiv = hinzufügen, negativ = entnehmen
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    if (!item.isConsumable) {
      throw new Error("Item is not a consumable");
    }

    const currentQuantity = item.quantity || 0;
    const newQuantity = Math.max(0, currentQuantity + args.amount);

    await ctx.db.patch(args.id, {
      quantity: newQuantity,
      updatedAt: Date.now(),
    });

    return newQuantity;
  },
});

export const getLowStock = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
    return items.filter(
      (item) =>
        item.isConsumable &&
        item.minQuantity !== undefined &&
        item.quantity !== undefined &&
        item.quantity <= item.minQuantity
    );
  },
});

export const setMaintenance = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    maintenanceIntervalDays: v.optional(v.number()),
    maintenanceNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const now = Date.now();
    let nextMaintenanceAt: number | undefined = undefined;

    if (args.maintenanceIntervalDays && args.maintenanceIntervalDays > 0) {
      const lastMaintenance = item.lastMaintenanceAt || now;
      nextMaintenanceAt = lastMaintenance + args.maintenanceIntervalDays * 24 * 60 * 60 * 1000;
    }

    await ctx.db.patch(args.id, {
      maintenanceIntervalDays: args.maintenanceIntervalDays,
      maintenanceNotes: args.maintenanceNotes,
      nextMaintenanceAt,
      updatedAt: now,
    });

    return args.id;
  },
});

export const recordMaintenance = mutation({
  args: {
    id: v.id("items"),
    householdId: v.id("households"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const now = Date.now();
    let nextMaintenanceAt: number | undefined = undefined;

    if (item.maintenanceIntervalDays && item.maintenanceIntervalDays > 0) {
      nextMaintenanceAt = now + item.maintenanceIntervalDays * 24 * 60 * 60 * 1000;
    }

    await ctx.db.patch(args.id, {
      lastMaintenanceAt: now,
      nextMaintenanceAt,
      maintenanceNotes: args.notes !== undefined ? args.notes : item.maintenanceNotes,
      updatedAt: now,
    });

    return { lastMaintenanceAt: now, nextMaintenanceAt };
  },
});

export const getDueMaintenance = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    const now = Date.now();
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
    return items.filter(
      (item) =>
        item.maintenanceIntervalDays &&
        item.maintenanceIntervalDays > 0 &&
        item.nextMaintenanceAt &&
        item.nextMaintenanceAt <= now
    );
  },
});

export const getUpcomingMaintenance = query({
  args: {
    householdId: v.id("households"),
    daysAhead: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const daysAhead = args.daysAhead || 7;
    const futureLimit = now + daysAhead * 24 * 60 * 60 * 1000;

    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
    return items.filter(
      (item) =>
        item.maintenanceIntervalDays &&
        item.maintenanceIntervalDays > 0 &&
        item.nextMaintenanceAt &&
        item.nextMaintenanceAt > now &&
        item.nextMaintenanceAt <= futureLimit
    );
  },
});

export const getExpiringWarranty = query({
  args: { householdId: v.id("households"), daysAhead: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const now = Date.now();
    const threshold = now + (args.daysAhead ?? 30) * 24 * 60 * 60 * 1000;
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
    return items.filter(
      (item) =>
        item.warrantyEndDate !== undefined &&
        item.warrantyEndDate <= threshold
    );
  },
});

export const calculateCurrentValue = query({
  args: { householdId: v.id("households"), itemId: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) return null;
    if (!item.price || !item.purchaseDate) return null;

    if (item.depreciationMethod === "linear" && item.expectedLifetimeYears) {
      const ageMs = Date.now() - item.purchaseDate;
      const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000);
      const depreciationRate = 1 / item.expectedLifetimeYears;
      const currentValue = item.price * Math.max(0, 1 - ageYears * depreciationRate);
      return {
        originalPrice: item.price,
        currentValue: Math.round(currentValue * 100) / 100,
        ageYears: Math.round(ageYears * 100) / 100,
        depreciatedAmount: Math.round((item.price - currentValue) * 100) / 100,
      };
    }

    return {
      originalPrice: item.price,
      currentValue: item.price,
      ageYears: 0,
      depreciatedAmount: 0,
    };
  },
});

export const addRelatedItem = mutation({
  args: {
    itemId: v.id("items"),
    relatedItemId: v.id("items"),
    householdId: v.id("households"),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const relatedItem = await ctx.db.get(args.relatedItemId);
    if (!relatedItem || relatedItem.householdId !== args.householdId) {
      throw new Error("Related item not found");
    }

    const currentRelated = item.relatedItemIds || [];
    if (currentRelated.includes(args.relatedItemId)) {
      return args.itemId;
    }

    await ctx.db.patch(args.itemId, {
      relatedItemIds: [...currentRelated, args.relatedItemId],
      updatedAt: Date.now(),
    });

    return args.itemId;
  },
});

export const removeRelatedItem = mutation({
  args: {
    itemId: v.id("items"),
    relatedItemId: v.id("items"),
    householdId: v.id("households"),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const currentRelated = item.relatedItemIds || [];
    await ctx.db.patch(args.itemId, {
      relatedItemIds: currentRelated.filter((id) => id !== args.relatedItemId),
      updatedAt: Date.now(),
    });

    return args.itemId;
  },
});

export const getEndOfLife = query({
  args: { householdId: v.id("households"), thresholdPercent: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const threshold = args.thresholdPercent ?? 90;
    const now = Date.now();
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    return items.filter((item) => {
      if (!item.purchaseDate || !item.expectedLifetimeYears) return false;
      const lifetimeMs = item.expectedLifetimeYears * 365.25 * 24 * 60 * 60 * 1000;
      const ageMs = now - item.purchaseDate;
      const percentUsed = (ageMs / lifetimeMs) * 100;
      return percentUsed >= threshold;
    });
  },
});

export const getTotalValuation = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
    let totalOriginal = 0;
    let totalCurrent = 0;

    for (const item of items) {
      if (!item.price) continue;
      totalOriginal += item.price;

      if (
        item.depreciationMethod === "linear" &&
        item.expectedLifetimeYears &&
        item.purchaseDate
      ) {
        const ageMs = Date.now() - item.purchaseDate;
        const ageYears = ageMs / (365.25 * 24 * 60 * 60 * 1000);
        const depreciationRate = 1 / item.expectedLifetimeYears;
        const currentValue = item.price * Math.max(0, 1 - ageYears * depreciationRate);
        totalCurrent += currentValue;
      } else {
        totalCurrent += item.price;
      }
    }

    return {
      totalOriginalValue: Math.round(totalOriginal * 100) / 100,
      totalCurrentValue: Math.round(totalCurrent * 100) / 100,
      totalDepreciation: Math.round((totalOriginal - totalCurrent) * 100) / 100,
      itemCount: items.filter((i) => i.price).length,
    };
  },
});

export const getSpendingReport = query({
  args: {
    householdId: v.id("households"),
    year: v.optional(v.number()),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
    tag: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    const monthLabels = ["Jan", "Feb", "Mrz", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
    const reportStart = args.startDate ?? (
      args.year !== undefined ? Date.UTC(args.year, 0, 1) : undefined
    );
    const reportEnd = args.endDate ?? (
      args.year !== undefined ? Date.UTC(args.year + 1, 0, 1) : undefined
    );
    const filterTag = args.tag?.trim().toLowerCase();

    const monthlyTotals = new Map<string, { key: string; label: string; total: number; itemCount: number }>();
    if (args.year !== undefined) {
      for (let month = 0; month < 12; month++) {
        const key = `${args.year}-${String(month + 1).padStart(2, "0")}`;
        monthlyTotals.set(key, { key, label: monthLabels[month], total: 0, itemCount: 0 });
      }
    }

    const categories = new Map<string, { name: string; total: number; itemCount: number }>();
    let totalSpent = 0;
    let itemCount = 0;

    for (const item of items) {
      const price = item.price;
      const purchaseDate = item.purchaseDate;
      if (price === undefined || price === null || price <= 0 || purchaseDate === undefined || purchaseDate === null) {
        continue;
      }

      if (reportStart !== undefined && purchaseDate < reportStart) {
        continue;
      }
      if (reportEnd !== undefined && purchaseDate >= reportEnd) {
        continue;
      }

      if (filterTag) {
        const tags = item.tags ?? [];
        const matchesTag = tags.some((tag) => tag.toLowerCase() === filterTag);
        if (!matchesTag) {
          continue;
        }
      }

      totalSpent += price;
      itemCount += 1;

      const purchaseDateValue = new Date(purchaseDate);
      const year = purchaseDateValue.getUTCFullYear();
      const month = purchaseDateValue.getUTCMonth();
      const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
      const bucket = monthlyTotals.get(monthKey) ?? {
        key: monthKey,
        label: `${monthLabels[month]} ${String(year).slice(2)}`,
        total: 0,
        itemCount: 0,
      };
      bucket.total += price;
      bucket.itemCount += 1;
      monthlyTotals.set(monthKey, bucket);

      const categoryName = item.tags && item.tags.length > 0 ? item.tags[0] : "Ohne Kategorie";
      const category = categories.get(categoryName) ?? { name: categoryName, total: 0, itemCount: 0 };
      category.total += price;
      category.itemCount += 1;
      categories.set(categoryName, category);
    }

    const roundMoney = (value: number) => Math.round(value * 100) / 100;

    return {
      totalSpent: roundMoney(totalSpent),
      itemCount,
      monthlyTotals: Array.from(monthlyTotals.values())
        .sort((a, b) => a.key.localeCompare(b.key))
        .map((entry) => ({
          ...entry,
          total: roundMoney(entry.total),
        })),
      categories: Array.from(categories.values())
        .sort((a, b) => b.total - a.total)
        .map((entry) => ({
          ...entry,
          total: roundMoney(entry.total),
        })),
    };
  },
});

// Context-aware search - combines text search with usage history
export const searchWithContext = query({
  args: {
    householdId: v.id("households"),
    query: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    tags: v.optional(v.array(v.string())),
    usedAfter: v.optional(v.number()),
    usedBefore: v.optional(v.number()),
    minUsageCount: v.optional(v.number()),
    includeHistory: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let items = await ctx.db
      .query("items")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    // Text search in name and description
    if (args.query) {
      const queryLower = args.query.toLowerCase();
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(queryLower) ||
          item.description?.toLowerCase().includes(queryLower) ||
          item.tags?.some((tag) => tag.toLowerCase().includes(queryLower))
      );
    }

    // Filter by location
    if (args.locationId) {
      items = items.filter((item) => item.locationId === args.locationId);
    }

    // Filter by tags
    if (args.tags && args.tags.length > 0) {
      items = items.filter(
        (item) =>
          item.tags && args.tags!.some((tag) => item.tags!.includes(tag))
      );
    }

    // Filter by usage time range
    if (args.usedAfter) {
      items = items.filter(
        (item) => item.lastUsedAt && item.lastUsedAt >= args.usedAfter!
      );
    }

    if (args.usedBefore) {
      items = items.filter(
        (item) => item.lastUsedAt && item.lastUsedAt <= args.usedBefore!
      );
    }

    // Filter by minimum usage count
    if (args.minUsageCount) {
      items = items.filter((item) => item.usageCount >= args.minUsageCount!);
    }

    // If includeHistory is true, enrich with check-in/out history
    if (args.includeHistory) {
      const results = await Promise.all(
        items.map(async (item) => {
          const history = await ctx.db
            .query("checkInOut")
            .withIndex("by_item", (q) => q.eq("itemId", item._id))
            .order("desc")
            .take(5);

          return {
            ...item,
            recentHistory: history,
          };
        })
      );
      return results;
    }

    return items;
  },
});
