import { v } from "convex/values";
import { mutation } from "./_generated/server";

export const assignHouseholdToExistingData = mutation({
  args: {
    householdId: v.id("households"),
    ownerUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    let locationsUpdated = 0;
    let itemsUpdated = 0;
    let loansUpdated = 0;
    let checkInOutUpdated = 0;
    let inventoryUpdated = 0;

    const locations = await ctx.db
      .query("locations")
      .filter((q) => q.eq(q.field("householdId"), undefined))
      .collect();
    for (const location of locations) {
      await ctx.db.patch(location._id, { householdId: args.householdId });
      locationsUpdated += 1;
    }

    const items = await ctx.db
      .query("items")
      .filter((q) => q.eq(q.field("householdId"), undefined))
      .collect();
    for (const item of items) {
      await ctx.db.patch(item._id, {
        householdId: args.householdId,
        ownerUserId: item.ownerUserId ?? args.ownerUserId,
      });
      itemsUpdated += 1;
    }

    const loans = await ctx.db
      .query("loans")
      .filter((q) => q.eq(q.field("householdId"), undefined))
      .collect();
    for (const loan of loans) {
      await ctx.db.patch(loan._id, { householdId: args.householdId, createdBy: args.ownerUserId });
      loansUpdated += 1;
    }

    const checkInOut = await ctx.db
      .query("checkInOut")
      .filter((q) => q.eq(q.field("householdId"), undefined))
      .collect();
    for (const record of checkInOut) {
      await ctx.db.patch(record._id, { householdId: args.householdId });
      checkInOutUpdated += 1;
    }

    const inventorySessions = await ctx.db
      .query("inventorySessions")
      .filter((q) => q.eq(q.field("householdId"), undefined))
      .collect();
    for (const session of inventorySessions) {
      await ctx.db.patch(session._id, { householdId: args.householdId });
      inventoryUpdated += 1;
    }

    return {
      locationsUpdated,
      itemsUpdated,
      loansUpdated,
      checkInOutUpdated,
      inventoryUpdated,
    };
  },
});

export const importLocation = mutation({
  args: {
    householdId: v.id("households"),
    name: v.string(),
    description: v.optional(v.string()),
    parentId: v.optional(v.id("locations")),
    type: v.union(
      v.literal("building"),
      v.literal("floor"),
      v.literal("room"),
      v.literal("area"),
      v.literal("storage")
    ),
    createdAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("locations", {
      name: args.name,
      description: args.description,
      parentId: args.parentId,
      type: args.type,
      householdId: args.householdId,
      createdAt: args.createdAt ?? Date.now(),
    });
    return id;
  },
});

export const importItem = mutation({
  args: {
    householdId: v.id("households"),
    ownerUserId: v.id("users"),
    name: v.string(),
    description: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    barcode: v.optional(v.string()),
    qrCode: v.optional(v.string()),
    nfcTagId: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    price: v.optional(v.number()),
    purchaseDate: v.optional(v.number()),
    isConsumable: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    unit: v.optional(v.string()),
    minQuantity: v.optional(v.number()),
    maintenanceIntervalDays: v.optional(v.number()),
    lastMaintenanceAt: v.optional(v.number()),
    nextMaintenanceAt: v.optional(v.number()),
    maintenanceNotes: v.optional(v.string()),
    warrantyEndDate: v.optional(v.number()),
    expectedLifetimeYears: v.optional(v.number()),
    depreciationMethod: v.optional(v.union(v.literal("linear"), v.literal("none"))),
    usageCount: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()),
    createdAt: v.optional(v.number()),
    updatedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const qrCode = args.qrCode ?? `INV-${now}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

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
      maintenanceIntervalDays: args.maintenanceIntervalDays,
      lastMaintenanceAt: args.lastMaintenanceAt,
      nextMaintenanceAt: args.nextMaintenanceAt,
      maintenanceNotes: args.maintenanceNotes,
      warrantyEndDate: args.warrantyEndDate,
      expectedLifetimeYears: args.expectedLifetimeYears,
      depreciationMethod: args.depreciationMethod,
      usageCount: args.usageCount ?? 0,
      lastUsedAt: args.lastUsedAt,
      createdAt: args.createdAt ?? now,
      updatedAt: args.updatedAt ?? now,
      relatedItemIds: [],
    });

    return { id, qrCode };
  },
});

export const importLoan = mutation({
  args: {
    householdId: v.id("households"),
    createdBy: v.id("users"),
    itemId: v.id("items"),
    borrowerName: v.string(),
    borrowerContact: v.optional(v.string()),
    loanedAt: v.optional(v.number()),
    expectedReturnAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("loans", {
      householdId: args.householdId,
      createdBy: args.createdBy,
      itemId: args.itemId,
      borrowerName: args.borrowerName,
      borrowerContact: args.borrowerContact,
      loanedAt: args.loanedAt ?? Date.now(),
      expectedReturnAt: args.expectedReturnAt,
      returnedAt: args.returnedAt,
      notes: args.notes,
    });
    return id;
  },
});

export const importCheckInOut = mutation({
  args: {
    householdId: v.id("households"),
    itemId: v.id("items"),
    action: v.union(v.literal("check_out"), v.literal("check_in")),
    timestamp: v.optional(v.number()),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("checkInOut", {
      householdId: args.householdId,
      itemId: args.itemId,
      action: args.action,
      timestamp: args.timestamp ?? Date.now(),
      note: args.note,
    });
    return id;
  },
});

export const importInventorySession = mutation({
  args: {
    householdId: v.id("households"),
    locationId: v.id("locations"),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    status: v.union(
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("cancelled")
    ),
    scannedItemIds: v.array(v.id("items")),
    missingItemIds: v.optional(v.array(v.id("items"))),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("inventorySessions", {
      householdId: args.householdId,
      locationId: args.locationId,
      startedAt: args.startedAt ?? Date.now(),
      completedAt: args.completedAt,
      status: args.status,
      scannedItemIds: args.scannedItemIds,
      missingItemIds: args.missingItemIds,
      notes: args.notes,
    });
    return id;
  },
});
