import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const create = mutation({
  args: {
    householdId: v.id("households"),
    userId: v.id("users"),
    entityType: v.string(),
    entityId: v.optional(v.string()),
    action: v.string(),
    message: v.optional(v.string()),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("auditLogs", {
      householdId: args.householdId,
      userId: args.userId,
      entityType: args.entityType,
      entityId: args.entityId,
      action: args.action,
      message: args.message,
      metadata: args.metadata,
      createdAt: Date.now(),
    });
    return id;
  },
});

export const listByHousehold = query({
  args: {
    householdId: v.id("households"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .order("desc")
      .take(limit);

    return logs;
  },
});
