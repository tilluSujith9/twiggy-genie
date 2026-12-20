import { beforeEach, describe, expect, it } from "vitest";
import { setDb } from "@/db/client";
import { POST } from "@/app/api/eval/token/route";
import { GET as getProfile } from "@/app/api/profile/route";
import { createTestDb } from "./helpers/db";

const post = (body: unknown) => POST(new Request("http://x/api/eval/token", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

describe("POST /api/eval/token", () => {
  beforeEach(async () => setDb(await createTestDb()));

  it("returns a token usable as a bearer", async () => {
    const res = await post({ diet: "veg", allergens: ["peanut"], city: "Mumbai", budget: 500 });
    expect(res.status).toBe(200);
    const { token } = await res.json();
    expect(typeof token).toBe("string");
    const me = await getProfile(new Request("http://x/api/profile", { headers: { authorization: `Bearer ${token}` } }));
    expect((await me.json()).user.diet).toBe("veg");
  });

  it("rejects a bad profile with 400", async () => {
    const res = await post({ diet: "carnivore", allergens: [], city: "Mumbai", budget: 500 });
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("BAD_REQUEST");
  });

  it("profile without a token is 401", async () => {
    const res = await getProfile(new Request("http://x/api/profile"));
    expect(res.status).toBe(401);
  });
});
