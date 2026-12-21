import { cookies } from "next/headers";
import { getDb } from "@/db/client";
import type { User } from "@/db/schema";
import { userFromToken } from "@/domain/auth";
import { SESSION_COOKIE } from "@/lib/http";

/** The signed-in user for server components, from the session cookie. */
export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? userFromToken(await getDb(), token) : null;
}
