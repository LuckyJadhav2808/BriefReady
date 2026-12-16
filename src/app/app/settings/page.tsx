import { getCurrentUser } from "@/lib/auth";
import { SettingsClient } from "@/components/app/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  return (
    <SettingsClient
      initialUser={{
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.createdAt.toISOString(),
      }}
    />
  );
}
