import { redirect } from "next/navigation";
import { Chat } from "@/components/Chat";
import { publicUser } from "@/domain/auth";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function GeniePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Chat user={publicUser(user)} />;
}
