import { ZodError } from "zod";
import { getDb, type Db } from "@/db/client";
import type { User } from "@/db/schema";
import { userFromToken } from "@/domain/auth";
import { DomainError } from "@/domain/errors";

export const SESSION_COOKIE = "twiggy_session";

export function json(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(data, { status, headers });
}

export function error(code: string, message: string, status: number): Response {
  return json({ error: { code, message } }, status);
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function bearerToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  const cookie = req.headers.get("cookie") ?? "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export async function getUserFromRequest(req: Request, db?: Db): Promise<User | null> {
  const token = bearerToken(req);
  return token ? userFromToken(db ?? (await getDb()), token) : null;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}

type Ctx = { db: Db; req: Request; user: User | null; params: Record<string, string> };

/** Wraps a route: provides db and user, maps known errors to JSON error responses. */
type RouteContext = { params: Promise<any> };
type Handler = ((req: Request) => Promise<Response>) & ((req: Request, context: RouteContext) => Promise<Response>);

export function route(fn: (ctx: Ctx) => Promise<Response>, opts: { auth?: boolean } = { auth: true }): Handler {
  return async (req: Request, context?: RouteContext): Promise<Response> => {
    try {
      const db = await getDb();
      const user = await getUserFromRequest(req, db);
      if (opts.auth !== false && !user) return error("UNAUTHORIZED", "Missing or invalid bearer token", 401);
      return await fn({ db, req, user, params: (await context?.params) ?? {} });
    } catch (e) {
      return toErrorResponse(e);
    }
  };
}

export function toErrorResponse(e: unknown): Response {
  if (e instanceof ZodError) return error("BAD_REQUEST", e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "), 400);
  if (e instanceof SyntaxError) return error("BAD_REQUEST", "Invalid JSON body", 400);
  if (e instanceof HttpError) return error(e.code, e.message, e.status);
  if (e instanceof DomainError) return error(e.code, e.message, e.code === "NOT_FOUND" ? 404 : 400);
  console.error(e);
  return error("INTERNAL", "Something went wrong", 500);
}
