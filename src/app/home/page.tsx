import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { HomeClient } from "./HomeClient";

export default async function HomePage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Managers only have the attendance workspace — skip straight past the hub.
  if (session.user?.role === "manager") redirect("/dashboard");

  return <HomeClient />;
}
