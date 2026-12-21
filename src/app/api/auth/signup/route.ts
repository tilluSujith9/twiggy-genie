import { z } from "zod";
import { ProfileInput, publicUser, signup } from "@/domain/auth";
import { error, json, route, sessionCookie } from "@/lib/http";

const Body = z.object({ email: z.string().email(), password: z.string().min(8).max(200), profile: ProfileInput });

export const POST = route(
  async ({ db, req }) => {
    const body = Body.parse(await req.json());
    try {
      const { user, token } = await signup(db, body);
      return json({ token, user: publicUser(user) }, 201, { "set-cookie": sessionCookie(token) });
    } catch (e) {
      if (String((e as { cause?: unknown })?.cause ?? e).includes("unique")) return error("EMAIL_TAKEN", "An account with this email already exists", 409);
      throw e;
    }
  },
  { auth: false },
);
