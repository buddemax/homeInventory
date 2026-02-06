import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {
    householdId: v.id("households"),
    itemId: v.optional(v.id("items")),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let records;

    if (args.itemId) {
      const item = await ctx.db.get(args.itemId);
      if (!item || item.householdId !== args.householdId) {
        return [];
      }
      records = await ctx.db
        .query("checkInOut")
        .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
        .order("desc")
        .collect();
    } else {
      records = await ctx.db
        .query("checkInOut")
        .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
        .order("desc")
        .collect();
    }

    if (args.limit) {
      records = records.slice(0, args.limit);
    }

    return records;
  },
});

export const getLatestForItem = query({
  args: { householdId: v.id("households"), itemId: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    return await ctx.db
      .query("checkInOut")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .order("desc")
      .first();
  },
});

export const getItemStatus = query({
  args: { householdId: v.id("households"), itemId: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      return { status: "available", lastAction: null };
    }
    const latest = await ctx.db
      .query("checkInOut")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .order("desc")
      .first();

    if (!latest) {
      return { status: "available", lastAction: null };
    }

    return {
      status: latest.action === "check_out" ? "checked_out" : "available",
      lastAction: latest,
    };
  },
});

export const checkOut = mutation({
  args: {
    householdId: v.id("households"),
    itemId: v.id("items"),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const latest = await ctx.db
      .query("checkInOut")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .order("desc")
      .first();

    if (latest && latest.action === "check_out") {
      throw new Error("Item is already checked out");
    }

    const id = await ctx.db.insert("checkInOut", {
      itemId: args.itemId,
      householdId: args.householdId,
      action: "check_out",
      timestamp: Date.now(),
      note: args.note,
    });

    await ctx.db.patch(args.itemId, {
      usageCount: item.usageCount + 1,
      lastUsedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return id;
  },
});

export const checkIn = mutation({
  args: {
    householdId: v.id("households"),
    itemId: v.id("items"),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const latest = await ctx.db
      .query("checkInOut")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .order("desc")
      .first();

    if (latest && latest.action === "check_in") {
      throw new Error("Item is already checked in");
    }

    const id = await ctx.db.insert("checkInOut", {
      itemId: args.itemId,
      householdId: args.householdId,
      action: "check_in",
      timestamp: Date.now(),
      note: args.note,
    });

    return id;
  },
});

export const getHistory = query({
  args: {
    householdId: v.id("households"),
    itemId: v.id("items"),
    startDate: v.optional(v.number()),
    endDate: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      return [];
    }
    let records = await ctx.db
      .query("checkInOut")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .order("desc")
      .collect();

    if (args.startDate) {
      records = records.filter((r) => r.timestamp >= args.startDate!);
    }

    if (args.endDate) {
      records = records.filter((r) => r.timestamp <= args.endDate!);
    }

    return records;
  },
});

export const getRecentActivity = query({
  args: { householdId: v.id("households"), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit || 20;

    const records = await ctx.db
      .query("checkInOut")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .order("desc")
      .take(limit);

    const enrichedRecords = await Promise.all(
      records.map(async (record) => {
        const item = await ctx.db.get(record.itemId);
        return {
          ...record,
          itemName: item?.name || "Unknown Item",
        };
      })
    );

    return enrichedRecords;
  },
});
