import { createEvalUser, ProfileInput } from "@/domain/auth";
import { HttpError, json, route } from "@/lib/http";
import { allow } from "@/lib/rate-limit";

const PER_MINUTE = 120;

export const POST = route(
  async ({ db, req }) => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
    if (!allow(`eval-token:${ip}`, PER_MINUTE, 60_000)) throw new HttpError(429, "RATE_LIMITED", "Too many test users from this address. Try again in a minute.");
    return json(await createEvalUser(db, ProfileInput.parse(await req.json())));
  },
  { auth: false },
);
