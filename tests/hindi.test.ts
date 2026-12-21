import { beforeAll, describe, expect, it } from "vitest";
import { isExplicitYes } from "@/agent/policy";
import { searchFor } from "@/agent/demo";
import type { Db } from "@/db/client";
import { searchRestaurants } from "@/domain/catalog";
import { fromHindi } from "@/domain/hindi";
import { ist, makeUser, seededDb } from "./helpers/fixtures";

describe("fromHindi", () => {
  it("turns Hindi food and order words into the words the app searches with", () => {
    expect(fromHindi("मुझे बिरयानी चाहिए")).toBe("mujhe biryani chahiye");
    expect(fromHindi("कुछ मीठा")).toBe("kuch meetha");
    expect(fromHindi("पनीर, कम तीखा")).toBe("paneer, kam teekha");
    expect(fromHindi("plain English stays")).toBe("plain English stays");
  });
});

describe("a Hindi yes counts in the code gate, and nothing else does", () => {
  it.each(["हाँ", "हां, ऑर्डर कर दो", "हाँ जी", "ठीक है", "हाँ, कर दो"])("yes: %s", (t) => expect(isExplicitYes(t)).toBe(true));
  it.each(["नहीं", "हाँ, एक और डोसा भी", "हाँ?", "रुको"])("not yes: %s", (t) => expect(isExplicitYes(t)).toBe(false));
});

describe("Hindi requests search the menu", () => {
  it("demo Genie reads Hindi", () => {
    expect(searchFor("मुझे बिरयानी चाहिए")).toMatchObject({ query: "biryani" });
    expect(searchFor("कुछ मीठा चाहिए")).toMatchObject({ query: "meetha" });
  });
  let db: Db;
  beforeAll(async () => {
    db = await seededDb();
  });
  it("MCP search understands a Hindi query", async () => {
    const user = await makeUser(db);
    const hits = await searchRestaurants(db, user, { query: "डोसा", limit: 10 }, ist("12:00"));
    expect(hits.flatMap((r) => r.matching_dishes.map((d) => d.name)).some((n) => /dosa/i.test(n))).toBe(true);
  });
});

describe("Hindi quantity changes", () => {
  it("'दो कर दो' means make it two", () => {
    expect(fromHindi("दो कर दो")).toBe("make it two");
    expect(fromHindi("3 कर दीजिए")).toBe("make it 3");
  });
});
