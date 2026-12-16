import { ApiError } from "@/lib/api";
import { loadSharePortalData } from "@/lib/share-portal";
import { SharePortalClient } from "@/components/share/share-portal-client";

export const dynamic = "force-dynamic";

export default async function ClientSharePortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let initialData = null;
  let initialError: string | null = null;

  try {
    initialData = await loadSharePortalData(token);
  } catch (e) {
    initialError =
      e instanceof ApiError
        ? e.message
        : "This clarification link is invalid or no longer active.";
  }

  return (
    <SharePortalClient
      token={token}
      initialData={initialData}
      initialError={initialError}
    />
  );
}
