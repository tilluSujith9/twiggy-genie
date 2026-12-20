import { z } from "zod";
import { login, publicUser } from "@/domain/auth";
import { error, json, route, sessionCookie } from "@/lib/http";

const Body = z.object({ email: z.string(), password: z.string() });

export const POST = route(
  async ({ db, req }) => {
    const { email, password } = Body.parse(await req.json());
    const result = await login(db, email, password);
    if (!result) return error("INVALID_CREDENTIALS", "Wrong email or password", 401);
    return json({ token: result.token, user: publicUser(result.user) }, 200, { "set-cookie": sessionCookie(result.token) });
  },
  { auth: false },
);
