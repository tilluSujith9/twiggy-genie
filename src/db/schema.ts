import { boolean, doublePrecision, integer, jsonb, pgEnum, pgTable, primaryKey, real, serial, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const dietEnum = pgEnum("diet", ["veg", "jain", "eggetarian", "nonveg"]);
export const dishDietEnum = pgEnum("dish_diet", ["veg", "egg", "nonveg"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  address: text("address"),
  city: text("city").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  diet: dietEnum("diet").notNull(),
  allergens: text("allergens").array().notNull().default([]),
  defaultBudget: integer("default_budget"), // null: no budget limit
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const apiTokens = pgTable("api_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  area: text("area"),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  cuisines: text("cuisines").array().notNull().default([]),
  rating: real("rating").notNull(),
  opensAt: text("opens_at").notNull(),
  closesAt: text("closes_at").notNull(),
  isOpenFlag: boolean("is_open").notNull().default(true), // the dataset's is_open: false = takes no orders
  description: text("description"),
});

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  cuisine: text("cuisine"),
  dietType: dishDietEnum("diet_type").notNull(),
  jain: boolean("jain").notNull().default(false),
  spice: integer("spice").notNull().default(0),
  allergens: text("allergens").array().notNull().default([]),
  price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: real("rating"),
  description: text("description"),
});

export const carts = pgTable("carts", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    dishId: text("dish_id").notNull().references(() => dishes.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dishId] })],
);

export const confirmations = pgTable("confirmations", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  cartHash: text("cart_hash").notNull(),
  total: integer("total").notNull(),
  highValue: boolean("high_value").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export type OrderItemSnapshot = { dish_id: string; name: string; price: number; quantity: number; prep_minutes: number };

export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  items: jsonb("items").$type<OrderItemSnapshot[]>().notNull(),
  total: integer("total").notNull(),
  etaMinutes: integer("eta_minutes").notNull(),
  maxPrepMinutes: integer("max_prep_minutes").notNull(),
  placedAt: timestamp("placed_at", { withTimezone: true }).notNull(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  confirmationId: text("confirmation_id").notNull().unique(),
});

export type User = typeof users.$inferSelect;
export type Restaurant = typeof restaurants.$inferSelect;
export type Dish = typeof dishes.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type Diet = (typeof dietEnum.enumValues)[number];
export type DishDiet = (typeof dishDietEnum.enumValues)[number];

/** A host's shareable link: friends with the code add dishes to the host's cart. */
export const groupLinks = pgTable("group_links", {
  code: text("code").primaryKey(),
  hostId: uuid("host_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  /** Set when the host places the order: the link stops taking dishes and shows the order. */
  placedOrderId: text("placed_order_id"),
});

/** Who added what through a group link, shown on the shared bill. */
export const groupAdds = pgTable("group_adds", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().references(() => groupLinks.code, { onDelete: "cascade" }),
  guestName: text("guest_name").notNull(),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  quantity: integer("quantity").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
});
