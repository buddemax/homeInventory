import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

export const list = query({
  args: {
    householdId: v.id("households"),
    activeOnly: v.optional(v.boolean()),
    itemId: v.optional(v.id("items")),
  },
  handler: async (ctx, args) => {
    let loans;

    if (args.itemId) {
      const item = await ctx.db.get(args.itemId);
      if (!item || item.householdId !== args.householdId) {
        return [];
      }
      loans = await ctx.db
        .query("loans")
        .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
        .filter((q) => q.eq(q.field("householdId"), args.householdId))
        .collect();
    } else {
      loans = await ctx.db
        .query("loans")
        .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
        .collect();
    }

    if (args.activeOnly) {
      loans = loans.filter((loan) => loan.returnedAt === undefined);
    }

    return loans;
  },
});

export const get = query({
  args: { id: v.id("loans"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.id);
    if (!loan || loan.householdId !== args.householdId) {
      return null;
    }
    return loan;
  },
});

export const getActiveForItem = query({
  args: { itemId: v.id("items"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      return null;
    }
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .filter((q) => q.eq(q.field("householdId"), args.householdId))
      .collect();

    return loans.find((loan) => loan.returnedAt === undefined) || null;
  },
});

export const getOverdue = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, args) => {
    const now = Date.now();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_household", (q) => q.eq("householdId", args.householdId))
      .collect();

    return loans.filter(
      (loan) =>
        loan.returnedAt === undefined &&
        loan.expectedReturnAt !== undefined &&
        loan.expectedReturnAt < now
    );
  },
});

export const create = mutation({
  args: {
    itemId: v.id("items"),
    householdId: v.id("households"),
    createdBy: v.id("users"),
    borrowerName: v.string(),
    borrowerContact: v.optional(v.string()),
    expectedReturnAt: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.itemId);
    if (!item || item.householdId !== args.householdId) {
      throw new Error("Item not found");
    }

    const existingLoan = await ctx.db
      .query("loans")
      .withIndex("by_item", (q) => q.eq("itemId", args.itemId))
      .collect();

    const activeLoan = existingLoan.find((loan) => loan.returnedAt === undefined);
    if (activeLoan) {
      throw new Error("Item is already loaned out");
    }

    const id = await ctx.db.insert("loans", {
      itemId: args.itemId,
      householdId: args.householdId,
      createdBy: args.createdBy,
      borrowerName: args.borrowerName,
      borrowerContact: args.borrowerContact,
      loanedAt: Date.now(),
      expectedReturnAt: args.expectedReturnAt,
      returnedAt: undefined,
      notes: args.notes,
    });

    return id;
  },
});

export const markReturned = mutation({
  args: {
    id: v.id("loans"),
    householdId: v.id("households"),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.id);
    if (!loan || loan.householdId !== args.householdId) {
      throw new Error("Loan not found");
    }

    if (loan.returnedAt !== undefined) {
      throw new Error("Loan already marked as returned");
    }

    const updateData: Record<string, unknown> = {
      returnedAt: Date.now(),
    };

    if (args.notes !== undefined) {
      updateData.notes = loan.notes
        ? `${loan.notes}\n\nReturn note: ${args.notes}`
        : `Return note: ${args.notes}`;
    }

    await ctx.db.patch(args.id, updateData);
    return args.id;
  },
});

export const update = mutation({
  args: {
    id: v.id("loans"),
    householdId: v.id("households"),
    borrowerName: v.optional(v.string()),
    borrowerContact: v.optional(v.string()),
    expectedReturnAt: v.optional(v.number()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    const existing = await ctx.db.get(id);

    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Loan not found");
    }

    const updateData: Record<string, unknown> = {};

    if (args.borrowerName !== undefined) updateData.borrowerName = args.borrowerName;
    if (args.borrowerContact !== undefined) updateData.borrowerContact = args.borrowerContact;
    if (args.expectedReturnAt !== undefined) updateData.expectedReturnAt = args.expectedReturnAt;
    if (args.notes !== undefined) updateData.notes = args.notes;

    await ctx.db.patch(id, updateData);
    return id;
  },
});

export const remove = mutation({
  args: { id: v.id("loans"), householdId: v.id("households") },
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.id);
    if (!existing || existing.householdId !== args.householdId) {
      throw new Error("Loan not found");
    }
    await ctx.db.delete(args.id);
  },
});
