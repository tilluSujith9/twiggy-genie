import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db/client";
import { GOOGLE_STATE_COOKIE, googleConfig, googleSignIn, readIdToken } from "@/domain/google";
import { sessionCookie } from "@/lib/http";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Google sends the browser back here with a code; trade it for the user's verified email. */
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const back = (path: string, cookies: string[] = []) => {
    const h = new Headers({ location: `${url.origin}${path}` });
    h.append("set-cookie", `${GOOGLE_STATE_COOKIE}=; Path=/api/auth/google; Max-Age=0`);
    for (const c of cookies) h.append("set-cookie", c);
    return new Response(null, { status: 302, headers: h });
  };
  const cfg = googleConfig();
  const code = url.searchParams.get("code"), state = url.searchParams.get("state") ?? "";
  const saved = req.headers.get("cookie")?.match(new RegExp(`${GOOGLE_STATE_COOKIE}=([^;]+)`))?.[1] ?? "";
  if (!cfg || !code || !state || !saved || !same(state, saved)) return back("/login?error=google");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: `${url.origin}/api/auth/google/callback`, grant_type: "authorization_code" }),
  }).catch(() => null);
  const idToken = res?.ok ? ((await res.json().catch(() => null)) as { id_token?: string } | null)?.id_token : undefined;
  const who = idToken ? readIdToken(idToken, cfg.clientId) : null;
  if (!who) return back("/login?error=google");
  const { token, created } = await googleSignIn(await getDb(), who);
  return back(created ? "/account?welcome=1" : "/genie", [sessionCookie(token)]);
}
