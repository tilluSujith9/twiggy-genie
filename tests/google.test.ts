import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setDb } from "@/db/client";
import { login, signup, userFromToken } from "@/domain/auth";
import { googleSignIn } from "@/domain/google";
import { GET as start } from "@/app/api/auth/google/route";
import { GET as callback } from "@/app/api/auth/google/callback/route";
import { GET as providers } from "@/app/api/auth/providers/route";
import { createTestDb } from "./helpers/db";
import type { Db } from "@/db/client";

let db: Db;
beforeEach(async () => { db = await createTestDb(); setDb(db); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("googleSignIn", () => {
  it("creates a new user with no password and says it is new", async () => {
    const r = await googleSignIn(db, { email: "Asha@Gmail.com", name: "Asha" });
    expect(r.created).toBe(true);
    expect(r.user.email).toBe("asha@gmail.com");
    expect(r.user.name).toBe("Asha");
    expect((await userFromToken(db, r.token))?.id).toBe(r.user.id);
    expect(await login(db, "asha@gmail.com", "")).toBeNull();
    expect(await login(db, "asha@gmail.com", r.user.passwordHash)).toBeNull();
  });

  it("signs an existing account in, keeping its profile and password", async () => {
    await signup(db, { email: "ravi@gmail.com", password: "pass12345", profile: { diet: "jain", allergens: ["dairy"], city: "Pune" } });
    const r = await googleSignIn(db, { email: "ravi@gmail.com", name: "Ravi K" });
    expect(r.created).toBe(false);
    expect(r.user).toMatchObject({ diet: "jain", allergens: ["dairy"], city: "pune" });
    expect(await login(db, "ravi@gmail.com", "pass12345")).not.toBeNull();
  });
});

const idToken = (claims: object) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
const configure = () => { vi.stubEnv("GOOGLE_CLIENT_ID", "cid.apps.googleusercontent.com"); vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret"); };

describe("Google sign-in routes", () => {
  it("are switched off until the client id and secret are set", async () => {
    expect(await (await providers()).json()).toEqual({ google: false });
    expect((await start(new Request("http://x/api/auth/google"))).status).toBe(404);
    configure();
    expect(await (await providers()).json()).toEqual({ google: true });
  });

  it("start sends the browser to Google with a state it also stores in a cookie", async () => {
    configure();
    const res = await start(new Request("https://twiggy.test/api/auth/google"));
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get("location")!);
    expect(to.origin).toBe("https://accounts.google.com");
    expect(to.searchParams.get("redirect_uri")).toBe("https://twiggy.test/api/auth/google/callback");
    const state = to.searchParams.get("state")!;
    expect(state.length).toBeGreaterThan(20);
    expect(res.headers.get("set-cookie")).toContain(`twiggy_g_state=${state}`);
  });

  it("callback refuses a state that doesn't match the cookie", async () => {
    configure();
    const res = await callback(new Request("https://twiggy.test/api/auth/google/callback?code=c&state=evil", { headers: { cookie: "twiggy_g_state=good" } }));
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toContain("/login?error=google");
  });

  it("callback signs a new user in and sends them to set their diet and allergies", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id_token: idToken({ iss: "https://accounts.google.com", aud: "cid.apps.googleusercontent.com", email: "new@gmail.com", email_verified: true, name: "New Person", exp: Math.floor(Date.now() / 1000) + 600 }) }))));
    const res = await callback(new Request("https://twiggy.test/api/auth/google/callback?code=c&state=s1", { headers: { cookie: "twiggy_g_state=s1" } }));
    expect(res.headers.get("location")).toBe("https://twiggy.test/account?welcome=1");
    expect(res.headers.get("set-cookie")).toMatch(/twiggy_session=/);
  });

  it("callback refuses an unverified email or a token for another app", async () => {
    configure();
    for (const claims of [{ aud: "cid.apps.googleusercontent.com", email_verified: false }, { aud: "someone-else", email_verified: true }]) {
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id_token: idToken({ iss: "accounts.google.com", email: "x@gmail.com", exp: Math.floor(Date.now() / 1000) + 600, ...claims }) }))));
      const res = await callback(new Request("https://twiggy.test/api/auth/google/callback?code=c&state=s1", { headers: { cookie: "twiggy_g_state=s1" } }));
      expect(res.headers.get("location")).toContain("/login?error=google");
    }
  });
});
