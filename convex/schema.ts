import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    name: v.string(),
    passwordHash: v.string(),
    createdAt: v.number(),
    lastLoginAt: v.optional(v.number()),
  })
    .index("by_email", ["email"]),

  households: defineTable({
    name: v.string(),
    inviteCode: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("by_invite", ["inviteCode"])
    .index("by_createdBy", ["createdBy"]),

  memberships: defineTable({
    userId: v.id("users"),
    householdId: v.id("households"),
    role: v.union(
      v.literal("owner"),
      v.literal("admin"),
      v.literal("editor"),
      v.literal("viewer")
    ),
    isPrimary: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_household", ["householdId"])
    .index("by_user_household", ["userId", "householdId"]),

  locations: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    parentId: v.optional(v.id("locations")),
    householdId: v.optional(v.id("households")),
    type: v.union(
      v.literal("building"),  // Gebäude
      v.literal("floor"),     // Etage/Stockwerk
      v.literal("room"),      // Raum
      v.literal("area"),      // Bereich
      v.literal("storage")    // Lagerort (Regal, Schrank, Schublade, Box)
    ),
    createdAt: v.number(),
  })
    .index("by_household", ["householdId"])
    .index("by_parent", ["parentId"])
    .index("by_type", ["type"]),

  items: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    locationId: v.optional(v.id("locations")),
    householdId: v.optional(v.id("households")),
    ownerUserId: v.optional(v.id("users")),
    barcode: v.optional(v.string()),
    qrCode: v.string(),
    nfcTagId: v.optional(v.string()),
    images: v.array(v.id("_storage")),
    tags: v.optional(v.array(v.string())),
    // Preis und Kaufdatum
    price: v.optional(v.number()),
    purchaseDate: v.optional(v.number()),
    // Verbrauchsartikel-Felder
    isConsumable: v.optional(v.boolean()),
    quantity: v.optional(v.number()),
    unit: v.optional(v.string()),
    minQuantity: v.optional(v.number()),
    // Wartungsintervall-Felder
    maintenanceIntervalDays: v.optional(v.number()),
    lastMaintenanceAt: v.optional(v.number()),
    nextMaintenanceAt: v.optional(v.number()),
    maintenanceNotes: v.optional(v.string()),
    usageCount: v.number(),
    lastUsedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    // Garantie-Tracking
    warrantyEndDate: v.optional(v.number()),
    // Lebensdauer-Tracking
    expectedLifetimeYears: v.optional(v.number()),
    depreciationMethod: v.optional(v.union(
      v.literal("linear"),
      v.literal("none")
    )),
    // Artikel-Verknüpfungen
    relatedItemIds: v.optional(v.array(v.id("items"))),
  })
    .index("by_household", ["householdId"])
    .index("by_location", ["locationId"])
    .index("by_barcode", ["barcode"])
    .index("by_qrCode", ["qrCode"])
    .index("by_nfcTagId", ["nfcTagId"])
    .index("by_usageCount", ["usageCount"])
    .index("by_nextMaintenance", ["nextMaintenanceAt"])
    .index("by_warrantyEnd", ["warrantyEndDate"]),

  checkInOut: defineTable({
    itemId: v.id("items"),
    householdId: v.optional(v.id("households")),
    action: v.union(v.literal("check_out"), v.literal("check_in")),
    timestamp: v.number(),
    note: v.optional(v.string()),
  })
    .index("by_household", ["householdId"])
    .index("by_item", ["itemId"])
    .index("by_timestamp", ["timestamp"]),

  loans: defineTable({
    itemId: v.id("items"),
    householdId: v.optional(v.id("households")),
    createdBy: v.optional(v.id("users")),
    borrowerName: v.string(),
    borrowerContact: v.optional(v.string()),
    loanedAt: v.number(),
    expectedReturnAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    notes: v.optional(v.string()),
  })
    .index("by_household", ["householdId"])
    .index("by_item", ["itemId"])
    .index("by_borrower", ["borrowerName"])
    .index("by_returned", ["returnedAt"]),

  // Inventur-Sessions für periodische Bestandsaufnahmen
  inventorySessions: defineTable({
    locationId: v.id("locations"),
    householdId: v.optional(v.id("households")),
    startedAt: v.number(),
    completedAt: v.optional(v.number()),
    status: v.union(
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("cancelled")
    ),
    scannedItemIds: v.array(v.id("items")),
    missingItemIds: v.optional(v.array(v.id("items"))),
    notes: v.optional(v.string()),
  })
    .index("by_household", ["householdId"])
    .index("by_location", ["locationId"])
    .index("by_status", ["status"])
    .index("by_startedAt", ["startedAt"]),

  auditLogs: defineTable({
    householdId: v.optional(v.id("households")),
    userId: v.id("users"),
    entityType: v.string(),
    entityId: v.optional(v.string()),
    action: v.string(),
    message: v.optional(v.string()),
    metadata: v.optional(v.any()),
    createdAt: v.number(),
  })
    .index("by_household", ["householdId"])
    .index("by_user", ["userId"])
    .index("by_entity", ["entityType", "entityId"])
    .index("by_createdAt", ["createdAt"]),

  notifications: defineTable({
    householdId: v.optional(v.id("households")),
    userId: v.id("users"),
    type: v.string(),
    title: v.string(),
    message: v.string(),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    isRead: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_household", ["householdId"])
    .index("by_user", ["userId"])
    .index("by_read", ["userId", "isRead"])
    .index("by_createdAt", ["createdAt"]),
});
