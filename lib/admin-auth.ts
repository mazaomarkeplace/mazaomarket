import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import type { StaffPermission } from "@/lib/staff-permissions";

type AdminRequestContext = {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  userId: string;
  role: string | null;
};

const adminRequestContexts = new WeakMap<Request, Promise<AdminRequestContext | null>>();

export function getAdminRequestContext(request: Request) {
  const cachedContext = adminRequestContexts.get(request);
  if (cachedContext) return cachedContext;

  const context = (async (): Promise<AdminRequestContext | null> => {
    const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return null;

    const admin = createSupabaseAdminClient();
    const { data: { user }, error } = await admin.auth.getUser(token);
    if (error || !user) return null;
    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("role").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    return { admin, userId: user.id, role: profile?.role ?? null };
  })();
  adminRequestContexts.set(request, context);
  return context;
}

export async function getAdminClient(
  request: Request,
  staffPermission?: StaffPermission | readonly StaffPermission[],
) {
  const context = await getAdminRequestContext(request);
  if (!context) return null;
  const { admin, role, userId } = context;
  if (role === "admin") return admin;
  if (role !== "staff" || !staffPermission) return null;

  const { data: member, error: memberError } = await admin.from("staff_members")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (memberError) throw memberError;
  if (!member) return null;

  const { data: assignments, error: assignmentError } = await admin.from("staff_member_roles")
    .select("role_id")
    .eq("staff_member_id", member.id);
  if (assignmentError) throw assignmentError;
  const roleIds = (assignments ?? []).map((assignment) => assignment.role_id);
  if (!roleIds.length) return null;

  const { data: roles, error: rolesError } = await admin.from("staff_roles")
    .select("permissions")
    .in("id", roleIds);
  if (rolesError) throw rolesError;
  const required = Array.isArray(staffPermission) ? staffPermission : [staffPermission];
  return roles?.some((role) => required.some((permission) => role.permissions.includes(permission))) ? admin : null;
}