import { HydrationBoundary, QueryClient, dehydrate } from "@tanstack/react-query";
import { getCurrentUser } from "@/lib/auth";
import { listProjectsForUser } from "@/lib/projects-list";
import { ProjectsClient } from "@/components/app/projects-client";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await getCurrentUser();
  if (!user) return null;

  const queryClient = new QueryClient();
  await queryClient.prefetchQuery({
    queryKey: ["/api/projects"],
    queryFn: async () => ({
      projects: await listProjectsForUser(user.id),
    }),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectsClient />
    </HydrationBoundary>
  );
}
