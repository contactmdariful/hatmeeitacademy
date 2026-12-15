import { redirect } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { myAccessQuery } from "./access.functions";
import { dashboardPath } from "./access-rules";
export async function studentRouteGuard({context}:{context:{queryClient:QueryClient}}) {
  const access=await context.queryClient.fetchQuery(myAccessQuery());
  if(access.accessType!=="student") throw redirect({to:dashboardPath(access.accessType)});
}