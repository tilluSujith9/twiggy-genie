import { createEvalUser, ProfileInput, publicUser, userFromToken } from "@/domain/auth";
import { HttpError, json, route, sessionCookie } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

// "Try it now": a fresh guest, vegetarian with a peanut allergy, so the safety rules show at once.
const GUEST = ProfileInput.parse({ name: "Guest", diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });

export const POST = route(
  async ({ db, req }) => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!allow(`guest:${ip}`, 30, 60_000)) throw new HttpError(429, "RATE_LIMITED", "Too many guests from this address. Try again in a minute.");
    const { token } = await createEvalUser(db, GUEST);
    const user = (await userFromToken(db, token))!;
    return json({ user: publicUser(user) }, 201, { "set-cookie": sessionCookie(token) });
  },
  { auth: false },
);
