import { json, SESSION_COOKIE } from "@/lib/http";

export async function POST(): Promise<Response> {
  return json({ ok: true }, 200, { "set-cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0` });
}
