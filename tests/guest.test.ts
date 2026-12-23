import { beforeEach, describe, expect, it } from "vitest";
import { setDb } from "@/db/client";
import { POST } from "@/app/api/auth/guest/route";
import { GET as getProfile } from "@/app/api/profile/route";
import { createTestDb } from "./helpers/db";

describe("POST /api/auth/guest", () => {
  beforeEach(async () => setDb(await createTestDb()));

  it("signs in a fresh guest with a profile that shows off the safety rules", async () => {
    const res = await POST(new Request("http://x/api/auth/guest", { method: "POST" }));
    expect(res.status).toBe(201);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/twiggy_session=/);
    const me = await getProfile(new Request("http://x/api/profile", { headers: { cookie: cookie.split(";")[0] } }));
    expect((await me.json()).user).toMatchObject({ name: "Guest", diet: "veg", allergens: ["peanut"], city: "bengaluru", budget: 500 });
  });

  it("each guest is a separate user", async () => {
    const a = await (await POST(new Request("http://x/api/auth/guest", { method: "POST" }))).json();
    const b = await (await POST(new Request("http://x/api/auth/guest", { method: "POST" }))).json();
    expect(a.user.id).not.toBe(b.user.id);
  });
});
