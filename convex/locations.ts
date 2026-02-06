import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();
  },
});

export const getTree = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    const locations = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    type LocationNode = typeof locations[0] & { children: LocationNode[] };

    const locationMap = new Map<string, LocationNode>();
    const roots: LocationNode[] = [];

    for (const loc of locations) {
      locationMap.set(loc._id, { ...loc, children: [] });
    }

    for (const loc of locations) {
      const node = locationMap.get(loc._id)!;
      if (loc.parentId) {
        const parent = locationMap.get(loc.parentId);
        if (parent) {
          parent.children.push(node);
        }
      } else {
        roots.push(node);
      }
    }

    return roots;
  },
});

export const get = query({
  args: { householdId: v.id("households"), id: v.id("locations") },
  handler: async (ctx, args) => {
    const location = await ctx.db.get(args.id);
    if (!location || location.householdId !== args.householdId) {
      return null;
    }
    return location;
  },
});

export const getChildren = query({
  args: { householdId: v.id("households"), parentId: v.optional(v.id("locations")) },
  handler: async (ctx, args) => {
    if (args.parentId === undefined) {
      return await ctx.db
        .query("locations")
        .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
        .filter((q) => q.eq(q.field("parentId"), undefined))
        .collect();
    }

    const parent = await ctx.db.get(args.parentId);
    if (!parent || parent.householdId !== args.householdId) {
      return [];
    }

    return await ctx.db
      .query("locations")
      .withIndex("by_parent", (q) => q.eq("parentId", args.parentId))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    parentId: v.optional(v.id("locations")),
    householdId: v.id("households"),
    type: v.union(
      v.literal("building"),
      v.literal("floor"),
      v.literal("room"),
      v.literal("area"),
      v.literal("storage")
    ),
  },
  handler: async (ctx, args) => {
    if (args.parentId) {
      const parent = await ctx.db.get(args.parentId);
      if (!parent || parent.householdId !== args.householdId) {
        throw new Error("Parent location not found");
      }
    }

    const id = await ctx.db.insert("locations", {
      name: args.name,
      description: args.description,
      parentId: args.parentId,
      householdId: args.householdId,
      type: args.type,
      createdAt: Date.now(),
    });

    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("locations"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    parentId: v.optional(v.id("locations")),
    householdId: v.id("households"),
    type: v.optional(v.union(
      v.literal("building"),
      v.literal("floor"),
      v.literal("room"),
      v.literal("area"),
      v.literal("storage")
    )),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);

    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Location not found");
    }

    if (args.parentId !== undefined && args.parentId === id) {
      throw new Error("Location cannot be its own parent");
    }

    const updateData: Record<string, unknown> = {};

    if (args.name !== undefined) updateData.name = args.name;
    if (args.description !== undefined) updateData.description = args.description;
    if (args.parentId !== undefined) updateData.parentId = args.parentId;
    if (args.type !== undefined) updateData.type = args.type;

    await ctx.db.patch(id, updateData);
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("locations"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Location not found");
    }

    const children = await ctx.db
      .query("locations")
      .withIndex("by_parent", (q) => q.eq("parentId", args.id))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();

    if (children.length > 0) {
      throw new Error("Cannot delete location with children. Delete children first.");
    }

    const items = await ctx.db
      .query("items")
      .withIndex("by_location", (q) => q.eq("locationId", args.id))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();

    if (items.length > 0) {
      throw new Error("Cannot delete location with items. Move items first.");
    }

    await ctx.db.delete(args.id);
  },
});

export const getPath = query({
  args: { householdId: v.id("households"), id: v.id("locations") },
  handler: async (ctx, args) => {
    const path: Array<{ _id: string; name: string }> = [];
    let currentId: string | undefined = args.id;

    while (currentId) {
      const location = await ctx.db.get(currentId as any);
      if (!location || location.householdId !== args.householdId) break;

      path.unshift({ _id: location._id, name: location.name });
      currentId = location.parentId;
    }

    return path;
  },
});
