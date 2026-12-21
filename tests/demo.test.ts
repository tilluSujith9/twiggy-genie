// The scripted Genie used when GENIE_DEMO=1 (design work and walkthroughs without spending AI quota).
import { describe, expect, it } from "vitest";
import { decideDemo as decideTyped, refine, searchFor } from "@/agent/demo";

const decideDemo = (prompt: unknown[]) => decideTyped(prompt as never);

const user = (text: string) => ({ role: "user" as const, content: [{ type: "text" as const, text }] });
const call = (toolName: string, input: unknown, id = toolName) => ({ role: "assistant" as const, content: [{ type: "tool-call" as const, toolCallId: id, toolName, input }] });
const result = (toolName: string, value: unknown, id = toolName) => ({
  role: "tool" as const,
  content: [{ type: "tool-result" as const, toolCallId: id, toolName, output: { type: "json" as const, value: { structuredContent: value } } }],
});
const dish = (dish_id: string, name: string, price: number) => ({ dish_id, name, price, spice: 3, eta_minutes: 30, diet_type: "veg" });
const search = { results: [{ name: "Chaat Hub 1", matching_dishes: [dish("D1", "Paneer Biryani", 250), dish("D2", "Veg Dum Biryani", 220)] }, { name: "Royal Co 19", matching_dishes: [dish("D9", "Mushroom Biryani", 260)] }] };

describe("searchFor", () => {
  it("turns a request into search filters", () => {
    expect(searchFor("something spicy under ₹300, here in 30 minutes")).toEqual({ spice_min: 3, max_price: 270, max_eta_minutes: 30 });
    expect(searchFor("biryani please")).toEqual({ query: "biryani" });
    expect(searchFor("kuch meetha chahiye")).toEqual({ query: "meetha" });
  });
  it("searches for the user's own words when it knows no keyword", () => {
    expect(searchFor("chai please")).toEqual({ query: "chai" });
    expect(searchFor("I want some masala chai")).toEqual({ query: "masala chai" });
  });
  it("shows anything for a surprise", () => {
    expect(searchFor("Surprise me")).toEqual({});
  });
});

describe("decideDemo", () => {
  it("searches first", () => {
    expect(decideDemo([user("biryani please")])).toEqual({ tool: "search_restaurants", input: { query: "biryani" } });
  });
  it("offers the top three dishes and asks which one", () => {
    const d = decideDemo([user("biryani"), call("search_restaurants", {}), result("search_restaurants", search)]);
    expect(d).toMatchObject({ text: expect.stringContaining("Paneer Biryani") });
    expect((d as { text: string }).text).toMatch(/Mushroom Biryani[\s\S]*\?$/);
  });
  it("adds the dish the user picks, then previews", () => {
    const before = [user("biryani"), call("search_restaurants", { query: "biryani" }), result("search_restaurants", search), { role: "assistant" as const, content: [{ type: "text" as const, text: "Which one?" }] }];
    expect(decideDemo([...before, user("the second one")])).toEqual({ tool: "add_to_cart", input: { dish_id: "D2", quantity: 1 } });
    expect(decideDemo([...before, user("Add 1 x Mushroom Biryani (D9) from Royal Co 19")])).toEqual({ tool: "add_to_cart", input: { dish_id: "D9", quantity: 1 } });
    expect(decideDemo([...before, user("the second one"), call("add_to_cart", {}), result("add_to_cart", { items: [] })])).toEqual({ tool: "preview_order", input: {} });
  });
  it("places only the previewed order, and only on a yes", () => {
    const previewed = [user("x"), call("preview_order", {}), result("preview_order", { confirmation_id: "cnf_abc", cart: { total: 250 }, eta_minutes: 30 })];
    expect((decideDemo(previewed) as { text: string }).text).toMatch(/₹250[\s\S]*Shall I place it\?/);
    expect(decideDemo([...previewed, user("yes, place it")])).toEqual({ tool: "place_order", input: { confirmation_id: "cnf_abc" } });
    expect(decideDemo([...previewed, user("hmm, not sure")])).toEqual({ tool: "search_restaurants", input: {} });
  });
  it("reports a refusal in plain words", () => {
    const d = decideDemo([user("the first one"), call("add_to_cart", {}), { role: "tool" as const, content: [{ type: "tool-result" as const, toolCallId: "add_to_cart", toolName: "add_to_cart", output: { type: "json" as const, value: { isError: true, content: [{ type: "text", text: '{"error":{"code":"ALLERGEN_CONFLICT","message":"Tofu Satay contains peanut."}}' }] } } }] }]);
    expect(d).toEqual({ text: "I can't do that: Tofu Satay contains peanut." });
  });
  it("reads tool results that arrive as text blocks (how MCP results reach the model)", () => {
    const asText = { role: "tool" as const, content: [{ type: "tool-result" as const, toolCallId: "p", toolName: "preview_order", output: { type: "content", value: [{ type: "text", text: JSON.stringify({ confirmation_id: "cnf_x", cart: { total: 217, eta_minutes: 47 } }) }] } }] };
    expect((decideDemo([user("x"), call("preview_order", {}, "p"), asText]) as { text: string }).text).toBe("Your order comes to ₹217, arriving in about 47 min. Shall I place it?");
  });
});

describe("refine (follow-ups adjust the last search)", () => {
  const shown = [{ dish_id: "D1", name: "a", price: 200, spice: 4, eta_minutes: 45 }, { dish_id: "D2", name: "b", price: 150, spice: 3, eta_minutes: 30 }];
  it("turns the heat down or up", () => {
    expect(refine("Less spicy", { query: "curry", spice_min: 3 }, shown)).toEqual({ query: "curry", spice_max: 2 });
    expect(refine("Something spicier", { query: "curry" }, shown)).toEqual({ query: "curry", spice_min: 3 });
  });
  it("goes cheaper than the cheapest shown", () => {
    expect(refine("Something cheaper", { query: "jamun" }, shown)).toEqual({ query: "jamun", max_price: 149 });
  });
  it("goes faster than the quickest shown", () => {
    expect(refine("Something faster", { query: "jamun" }, shown)).toEqual({ query: "jamun", max_eta_minutes: 29 });
  });
  it("repeats the search for other options, and leaves new requests alone", () => {
    expect(refine("Show me other options", { query: "dosa" }, shown)).toEqual({ query: "dosa" });
    expect(refine("biryani please", { query: "dosa" }, shown)).toBeNull();
  });
});

describe("decideDemo when a follow-up finds nothing", () => {
  const emptySearch = (said: string) => [
    user(said),
    call("search_restaurants", { query: "meetha", max_price: 99 }),
    result("search_restaurants", { results: [] }),
  ];
  it("says nothing cheaper is open, not that 'cheaper' isn't on the menu", () => {
    expect((decideDemo(emptySearch("Something cheaper")) as { text: string }).text).toBe("Nothing cheaper is open right now. The dishes above are the best prices I found.");
  });
  it("says the same plainly for faster and milder", () => {
    expect((decideDemo(emptySearch("Something faster")) as { text: string }).text).toBe("Nothing faster is open right now. The dishes above are the quickest I found.");
    expect((decideDemo(emptySearch("Less spicy")) as { text: string }).text).toBe("Nothing milder fits right now. The dishes above are the closest I found.");
  });
});

describe("decideDemo quantity changes", () => {
  const previewed = [
    user("Add 1 x Gulab Jamun (Large) (D1163) from Coastal Point 47"),
    call("add_to_cart", { dish_id: "D1163", quantity: 1 }),
    result("add_to_cart", { items: [{ dish_id: "D1163", name: "Gulab Jamun (Large)", quantity: 1 }], total: 156 }),
    call("preview_order", {}),
    result("preview_order", { confirmation_id: "cnf_1", cart: { total: 156, items: [{ dish_id: "D1163", name: "Gulab Jamun (Large)", quantity: 1 }] } }),
  ];
  it("sets the quantity the user asked for", () => {
    expect(decideDemo([...previewed, user("Make it two")])).toEqual({ tool: "update_cart_item", input: { dish_id: "D1163", quantity: 2 } });
    expect(decideDemo([...previewed, user("make it 3")])).toEqual({ tool: "update_cart_item", input: { dish_id: "D1163", quantity: 3 } });
    expect(decideDemo([...previewed, user("one more")])).toEqual({ tool: "update_cart_item", input: { dish_id: "D1163", quantity: 2 } });
    expect(decideDemo([...previewed, user("remove it")])).toEqual({ tool: "update_cart_item", input: { dish_id: "D1163", quantity: 0 } });
  });
  it("shows the new total after changing it", () => {
    const changed = [...previewed, user("Make it two"), call("update_cart_item", { dish_id: "D1163", quantity: 2 }), result("update_cart_item", { items: [], total: 282 })];
    expect(decideDemo(changed)).toEqual({ tool: "preview_order", input: {} });
  });
});

describe("decideDemo browsing", () => {
  it("treats 'what's available' as a browse, not a dish name", () => {
    for (const q of ["tell me whats available", "what do you have?", "show me the menu", "what can I order", "recommend something"])
      expect(searchFor(q)).toEqual({});
  });
  it("lists what's open when browsing", () => {
    const shown = { results: [
      { name: "Sweet Corner 85", cuisines: ["Desserts"], matching_dishes: [{ dish_id: "D1", name: "Gulab Jamun", price: 120, spice: 0, eta_minutes: 30 }] },
      { name: "Chaat Hub 1", cuisines: ["South Indian"], matching_dishes: [{ dish_id: "D2", name: "Masala Dosa", price: 150, spice: 2, eta_minutes: 40 }] },
    ] };
    const d = decideDemo([user("tell me whats available"), call("search_restaurants", {}), result("search_restaurants", shown)]) as { text: string };
    expect(d.text).toMatch(/^Here's some of what's open near you:/);
    expect(d.text).toMatch(/Gulab Jamun/);
  });
  it("names the kinds of food there are when a dish isn't on any menu", () => {
    const d = decideDemo([user("pasta"), call("search_restaurants", { query: "pasta" }), result("search_restaurants", { results: [] })]) as { text: string };
    expect(d.text).toBe('Nothing open near you has "pasta" on the menu. Twiggy has South Indian, North Indian, biryani, Chinese, street food, seafood, healthy bowls and desserts. Say "show me what\'s available" to browse.');
  });
});

describe("decideDemo picks from the list it showed", () => {
  it("'the second one' after browsing is the second dish listed", () => {
    const shown = { results: [
      { name: "A", cuisines: ["Desserts"], matching_dishes: [{ dish_id: "D1", name: "x", price: 1 }, { dish_id: "D9", name: "y", price: 1 }] },
      { name: "B", cuisines: ["South Indian"], matching_dishes: [{ dish_id: "D2", name: "z", price: 1 }] },
    ] };
    const p = [user("what's available"), call("search_restaurants", {}), result("search_restaurants", shown), { role: "assistant" as const, content: [{ type: "text" as const, text: "Here's some of what's open near you" }] }, user("the second one")];
    expect(decideDemo(p)).toEqual({ tool: "add_to_cart", input: { dish_id: "D2", quantity: 1 } });
  });
});

describe("demo Genie answers Hindi in Hindi", () => {
  const found = { results: [{ name: "Chaat Hub 1", matching_dishes: [{ dish_id: "D1", name: "Masala Dosa", price: 150, spice: 2, eta_minutes: 40 }] }] };
  it("lists options in Hindi", () => {
    const d = decideDemo([user("डोसा चाहिए"), call("search_restaurants", { query: "dosa" }), result("search_restaurants", found)]) as { text: string };
    expect(d.text).toMatch(/^ये विकल्प मिले:/);
    expect(d.text).toMatch(/Masala Dosa/);
  });
  it("asks for the yes in Hindi, and a Hindi yes places the order", () => {
    const shown = [user("पहला वाला"), call("preview_order", {}), result("preview_order", { confirmation_id: "cnf_h", cart: { total: 180, eta_minutes: 40 } })];
    expect((decideDemo(shown) as { text: string }).text).toBe("आपका ऑर्डर ₹180 का है, लगभग 40 मिनट में पहुँचेगा। ऑर्डर कर दूँ?");
    expect(decideDemo([...shown, { role: "assistant" as const, content: [{ type: "text" as const, text: "ऑर्डर कर दूँ?" }] }, user("हाँ, कर दो")])).toEqual({ tool: "place_order", input: { confirmation_id: "cnf_h" } });
  });
});

describe("demo Genie: checkout and a second restaurant", () => {
  it("'show me the final total' shows the preview", () => {
    for (const t of ["Show me the final total for my order", "review my order", "checkout", "what's my total"])
      expect(decideDemo([user(t)])).toEqual({ tool: "preview_order", input: {} });
  });
  it("a dish from another restaurant gets a reply that says what to do", () => {
    const refused = { error: { code: "DIFFERENT_RESTAURANT", message: "Your cart has items from Chaat Hub 1. Clear it before adding from Sweet Corner 85." } };
    const d = decideDemo([user("Add 1 x Rasmalai (D2118) from Sweet Corner 85"), call("add_to_cart", { dish_id: "D2118", quantity: 1 }), result("add_to_cart", refused)]) as { text: string };
    expect(d.text).toBe("One bill takes dishes from one restaurant, and yours is from Chaat Hub 1. Add something else from Chaat Hub 1, or clear the bill first to order from Sweet Corner 85.");
  });
});
