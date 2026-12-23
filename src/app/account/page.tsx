import { redirect } from "next/navigation";
import { AccountForm } from "@/components/AccountForm";
import { getDb } from "@/db/client";
import { publicUser } from "@/domain/auth";
import { listOrders } from "@/domain/orders";
import { now } from "@/lib/clock";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const STATUS = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  const orders = await listOrders(await getDb(), user, 20, now());
  return (
    <main className="account">
      <div className="genie-links">
        <h1>Your account</h1>
        <a href="/genie">Back to Genie</a>
      </div>
      {welcome && (
        <p className="welcome-note" role="status">
          Welcome{user.name ? `, ${user.name.split(" ")[0]}` : ""}! Before you order, tell Genie your diet, any allergies and your city.
          Genie uses them to keep unsafe dishes off your bill. You start as vegetarian in Bengaluru with no allergies.
        </p>
      )}
      <section>
        <h2>Profile</h2>
        <AccountForm user={publicUser(user)} />
      </section>
      <section>
        <h2>Orders</h2>
        {orders.length ? (
          <ul className="orders">
            {orders.map((o) => (
              <li key={o.order_id}>
                <span>
                  <strong>{o.restaurant_name}</strong>
                  <br />
                  <span className="muted">{o.items.map((i) => `${i.quantity} x ${i.name}`).join(", ")}</span>
                </span>
                <span>
                  ₹{o.total}
                  <br />
                  <span className="muted">
                    {STATUS(o.status)}, {new Date(o.placed_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>No orders yet. Ask Genie for something to eat.</p>
        )}
      </section>
    </main>
  );
}
