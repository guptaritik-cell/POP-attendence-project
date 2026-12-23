import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AssetManagementClient } from "./AssetManagementClient";

export default async function AssetManagementPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Asset Management is admin-only.
  if (session.user?.role === "manager") redirect("/dashboard");

  return <AssetManagementClient />;
}
