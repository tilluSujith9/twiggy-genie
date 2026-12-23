import { googleConfig } from "@/domain/google";

/** Which sign-in options the page should show. */
export async function GET(): Promise<Response> {
  return Response.json({ google: googleConfig() !== null });
}
