import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getRoleMatrix, listUsersWithRoles, setUserRole } from "@/lib/access.functions";
import { queryKeys } from "@/lib/query-keys";
import { seoHead } from "@/lib/seo";

const rolesQuery = () => queryOptions({ queryKey: queryKeys.roles, queryFn: () => getRoleMatrix() });
const usersQuery = () => queryOptions({ queryKey: queryKeys.users, queryFn: () => listUsersWithRoles() });

export const Route = createFileRoute("/_authenticated/admin/access")({
  head: () => seoHead({ title: "Users and roles", description: "Manage Hatmee IT Academy staff roles and permissions.", path: "/admin/access", noindex: true }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(rolesQuery()), context.queryClient.ensureQueryData(usersQuery())]),
  component: AccessPage,
});

function AccessPage() {
  const { data: matrix } = useSuspenseQuery(rolesQuery());
  const { data: users } = useSuspenseQuery(usersQuery());
  const qc = useQueryClient();
  const setRole = useServerFn(setUserRole);
  const m = useMutation({
    mutationFn: (v: { userId: string; roleKey: string; grant: boolean }) => setRole({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.users });
      qc.invalidateQueries({ queryKey: queryKeys.auditLogs });
      qc.invalidateQueries({ queryKey: queryKeys.myAccess });
      toast.success("Access updated");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const staffRoles = matrix.roles.filter((r) => r.key !== "student");

  return (
    <div>
      <h1 className="text-2xl font-bold">Users & roles</h1>
      <p className="mt-1 text-sm text-muted-foreground">Tick a box to give a person that role. Every change is recorded in the audit log.</p>

      <div className="mt-6 overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              {staffRoles.map((r) => <TableHead key={r.id} className="whitespace-nowrap text-center">{r.name}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 && (
              <TableRow><TableCell colSpan={staffRoles.length + 1} className="text-center text-muted-foreground">No users yet.</TableCell></TableRow>
            )}
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell>
                  <p className="font-medium">{u.full_name || "—"}</p>
                  <p className="text-xs text-muted-foreground">{u.email} · {u.phone}</p>
                </TableCell>
                {staffRoles.map((r) => {
                  const has = u.roles.some((x) => x.key === r.key);
                  return (
                    <TableCell key={r.id} className="text-center">
                      <Checkbox
                        checked={has}
                        disabled={m.isPending}
                        aria-label={`${r.name} for ${u.full_name}`}
                        onCheckedChange={(v) => m.mutate({ userId: u.id, roleKey: r.key, grant: v === true })}
                      />
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <h2 className="mt-10 text-lg font-semibold">What each role can do</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {staffRoles.map((r) => {
          const keys = r.key === "super_admin" ? ["everything"] : matrix.rolePermissions.filter((rp) => rp.role_id === r.id).map((rp) => rp.permission_key);
          return (
            <div key={r.id} className="rounded-lg border border-border bg-card p-4">
              <p className="font-semibold">{r.name}</p>
              <p className="text-xs text-muted-foreground">{r.description}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {keys.length ? keys.map((k) => <Badge key={k} variant="secondary" className="font-normal">{k}</Badge>) : <span className="text-xs text-muted-foreground">No admin permissions</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
