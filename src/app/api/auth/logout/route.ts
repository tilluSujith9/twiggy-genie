import { revokeToken } from "@/domain/auth";
import { bearerToken, json, route, SESSION_COOKIE } from "@/lib/http";

export const POST = route(
  async ({ db, req }) => {
    await revokeToken(db, bearerToken(req) ?? "");
    return json({ ok: true }, 200, { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` });
  },
  { auth: false },
);
