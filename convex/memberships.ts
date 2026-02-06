import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const role = v.union(
  v.literal("owner"),
  v.literal("admin"),
  v.literal("editor"),
  v.literal("viewer")
);

export const get = query({
  args: { id: v.id("memberships") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const getByUserHousehold = query({
  args: { userId: v.id("users"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("memberships")
      .withIndex("by_user_household", (q) =>
        q.eq("userId", args.userId).eq("householdId", args.householdId)
      )
      .first();
  },
});

export const listByHousehold = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("memberships")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
  },
});

export const listByUser = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

export const getPrimaryForUser = query({
  args: { userId: v.id("users") },
  handler: async (ctx, args) => {
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    return memberships.find((m) => m.isPrimary) || memberships[0] || null;
  },
});

export const create = mutation({
  args: {
    userId: v.id("users"),
    householdId: v.id("households"),
    role,
    isPrimary: v.boolean(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_user_household", (q) =>
        q.eq("userId", args.userId).eq("householdId", args.householdId)
      )
      .first();
    if (existing) {
      throw new Error("Membership already exists");
    }

    if (args.isPrimary) {
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_user", (q) => q.eq("userId", args.userId))
        .collect();
      for (const m of memberships) {
        if (m.isPrimary) {
          await ctx.db.patch(m._id, { isPrimary: false });
        }
      }
    }

    const id = await ctx.db.insert("memberships", {
      userId: args.userId,
      householdId: args.householdId,
      role: args.role,
      isPrimary: args.isPrimary,
      createdAt: Date.now(),
    });

    return id;
  },
});

export const updateRole = mutation({
  args: { id: v.id("memberships"), role },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("Membership not found");
    }

    await ctx.db.patch(args.id, { role: args.role });
    return args.id;
  },
});

export const setPrimary = mutation({
  args: { id: v.id("memberships") },
  handler: async (ctx, args) => {
    const membership = await ctx.db.get(args.id);
    if (!membership) {
      throw new Error("Membership not found");
    }

    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", membership.userId))
      .collect();

    for (const m of memberships) {
      await ctx.db.patch(m._id, { isPrimary: m._id === args.id });
    }

    return args.id;
  },
});

export const remove = mutation({
  args: { id: v.id("memberships") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});
