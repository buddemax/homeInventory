import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Start a new inventory session for a location
export const create = mutation({
  args: {
    locationId: v.id("locations"),
    householdId: v.id("households"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const location = await ctx.db.get(args.locationId);
    if (!location || location.householdId !== args.householdId) {
      throw new Error("Standort nicht gefunden");
    }

    // Check if there's already an active session for this location
    const existingSession = await ctx.db
      .query("inventorySessions")
      .withIndex("by_location", (q) => q.eq("locationId", args.locationId))
      .filter((q) => q.eq(q.field("status"), "in_progress"))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .first();

    if (existingSession) {
      throw new Error("Es gibt bereits eine aktive Inventur-Session für diesen Standort");
    }

    const sessionId = await ctx.db.insert("inventorySessions", {
      locationId: args.locationId,
      householdId: args.householdId,
      startedAt: Date.now(),
      status: "in_progress",
      scannedItemIds: [],
      notes: args.notes,
    });

    return sessionId;
  },
});

// Get a session by ID
export const get = query({
  args: { id: v.id("inventorySessions"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session || session.householdId !== args.householdId) {
      return null;
    }
    return session;
  },
});

// Get active session for a location (or any active session if no locationId)
export const getActive = query({
  args: { householdId: v.id("households"), locationId: v.optional(v.id("locations")) },
  handler: async (ctx, args) => {
    if (args.locationId) {
      const location = await ctx.db.get(args.locationId);
      if (!location || location.householdId !== args.householdId) {
        return null;
      }
      return await ctx.db
        .query("inventorySessions")
        .withIndex("by_location", (q) => q.eq("locationId", args.locationId))
        .filter((q) => q.eq(q.field("status"), "in_progress"))
        .filter((q) => q.eq(q.field("householdId"), args.householdId))
        .first();
    }
    // Return any active session
    return await ctx.db
      .query("inventorySessions")
      .withIndex("by_status", (q) => q.eq("status", "in_progress"))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .first();
  },
});

// Add a scanned item to the session
export const addScannedItem = mutation({
  args: {
    sessionId: v.id("inventorySessions"),
    itemId: v.id("items"),
    householdId: v.id("households"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session || session.householdId !== args.householdId) {
      throw new Error("Session nicht gefunden");
    }
    if (session.status !== "in_progress") {
      throw new Error("Session ist nicht aktiv");
    }

    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Artikel nicht gefunden");
    }

    // Check if item was already scanned
    if (session.scannedItemIds.includes(args.itemId)) {
      return { alreadyScanned: true, session };
    }

    // Add item to scanned list
    await ctx.db.patch(args.sessionId, {
      scannedItemIds: [...session.scannedItemIds, args.itemId],
    });

    return { alreadyScanned: false, session: { ...session, scannedItemIds: [...session.scannedItemIds, args.itemId] } };
  },
});

// Complete the session and calculate missing items
export const complete = mutation({
  args: {
    sessionId: v.id("inventorySessions"),
    householdId: v.id("households"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session || session.householdId !== args.householdId) {
      throw new Error("Session nicht gefunden");
    }
    if (session.status !== "in_progress") {
      throw new Error("Session ist nicht aktiv");
    }

    // Get all items at this location
    const locationItems = await ctx.db
      .query("items")
      .withIndex("by_location", (q) => q.eq("locationId", session.locationId))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();

    // Calculate missing items (items at location that weren't scanned)
    const missingItemIds = locationItems
      .filter((item) => !session.scannedItemIds.includes(item._id))
      .map((item) => item._id);

    // Update session
    await ctx.db.patch(args.sessionId, {
      status: "completed",
      completedAt: Date.now(),
      missingItemIds,
      notes: args.notes || session.notes,
    });

    return {
      scannedCount: session.scannedItemIds.length,
      missingCount: missingItemIds.length,
      totalItems: locationItems.length,
      missingItemIds,
    };
  },
});

// Cancel an active session
export const cancel = mutation({
  args: { sessionId: v.id("inventorySessions"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session || session.householdId !== args.householdId) {
      throw new Error("Session nicht gefunden");
    }
    if (session.status !== "in_progress") {
      throw new Error("Session ist nicht aktiv");
    }

    await ctx.db.patch(args.sessionId, {
      status: "cancelled",
      completedAt: Date.now(),
    });

    return args.sessionId;
  },
});

// Get inventory history for a location
export const getHistory = query({
  args: {
    locationId: v.id("locations"),
    householdId: v.id("households"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const location = await ctx.db.get(args.locationId);
    if (!location || location.householdId !== args.householdId) {
      return [];
    }
    const sessions = await ctx.db
      .query("inventorySessions")
      .withIndex("by_location", (q) => q.eq("locationId", args.locationId))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .order("desc")
      .take(args.limit || 10);

    return sessions;
  },
});

// Get session with enriched data (item details)
export const getWithDetails = query({
  args: { sessionId: v.id("inventorySessions"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session || session.householdId !== args.householdId) return null;

    // Get location details
    const location = await ctx.db.get(session.locationId);
    if (!location || location.householdId !== args.householdId) {
      return null;
    }

    // Get scanned item details
    const scannedItems = await Promise.all(
      session.scannedItemIds.map((id) => ctx.db.get(id))
    );

    // Get missing item details if completed
    const missingItems = session.missingItemIds
      ? await Promise.all(session.missingItemIds.map((id) => ctx.db.get(id)))
      : [];

    // Get total items at location for progress calculation
    const allLocationItems = await ctx.db
      .query("items")
      .withIndex("by_location", (q) => q.eq("locationId", session.locationId))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();

    return {
      ...session,
      location,
      scannedItems: scannedItems.filter(Boolean),
      missingItems: missingItems.filter(Boolean),
      totalItemsAtLocation: allLocationItems.length,
    };
  },
});

// Get last inventory date for a location
export const getLastInventoryDate = query({
  args: { locationId: v.id("locations"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const location = await ctx.db.get(args.locationId);
    if (!location || location.householdId !== args.householdId) {
      return null;
    }
    const lastSession = await ctx.db
      .query("inventorySessions")
      .withIndex("by_location", (q) => q.eq("locationId", args.locationId))
      .filter((q) => q.eq(q.field("status"), "completed"))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .order("desc")
      .first();

    return lastSession?.completedAt || null;
  },
});

// Get locations needing inventory (not inventoried in X days)
export const getLocationsNeedingInventory = query({
  args: { householdId: v.id("households"), daysSinceLastInventory: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const threshold = args.daysSinceLastInventory || 90; // Default 90 days
    const cutoffTime = Date.now() - threshold * 24 * 60 * 60 * 1000;

    // Get all locations
    const locations = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    // For each location, check last inventory date
    const locationsNeedingInventory = [];
    for (const location of locations) {
      const lastSession = await ctx.db
        .query("inventorySessions")
        .withIndex("by_location", (q) => q.eq("locationId", location._id))
        .filter((q) => q.eq(q.field("status"), "completed"))
        .filter((q) => q.eq(q.field("householdId"), args.householdId))
        .order("desc")
        .first();

      // Include if never inventoried or last inventory was before cutoff
      if (!lastSession || lastSession.completedAt! < cutoffTime) {
        // Get item count for this location
        const itemCount = await ctx.db
          .query("items")
          .withIndex("by_location", (q) => q.eq("locationId", location._id))
          .filter((q) => q.eq(q.field("householdId"), args.householdId))
          .collect();

        if (itemCount.length > 0) {
          locationsNeedingInventory.push({
            location,
            lastInventoryAt: lastSession?.completedAt || null,
            itemCount: itemCount.length,
          });
        }
      }
    }

    return locationsNeedingInventory;
  },
});

export const listByHousehold = query({
  args: {
    householdId: v.id("households"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 2000;
    return await ctx.db
      .query("inventorySessions")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .order("desc")
      .take(limit);
  },
});
