import { GOOGLE_STATE_COOKIE, googleConfig, newState } from "@/domain/google";

/** Sends the browser to Google's account chooser; the state cookie ties the reply to this browser. */
export async function GET(req: Request): Promise<Response> {
  const cfg = googleConfig();
  if (!cfg) return new Response("Google sign-in is not set up", { status: 404 });
  const origin = new URL(req.url).origin;
  const state = newState();
  const to = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  to.search = new URLSearchParams({ client_id: cfg.clientId, redirect_uri: `${origin}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, prompt: "select_account" }).toString();
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(null, { status: 302, headers: { location: to.toString(), "set-cookie": `${GOOGLE_STATE_COOKIE}=${state}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=600${secure}` } });
}
