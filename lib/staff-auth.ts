import { getAdminRequestContext } from "@/lib/admin-auth";
import { isStaffAccountActionPermission, type StaffPermission } from "@/lib/staff-permissions";

export async function getStaffAccess(request: Request, permission?: StaffPermission) {
  const context = await getAdminRequestContext(request);
  if (!context || context.role !== "staff") return null;
  const { admin, userId } = context;
  const { data: member, error: memberError } = await admin.from("staff_members")
    .select("id, full_name, employee_code, staff_member_roles(role:staff_roles(name, permissions))")
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();
  if (memberError) throw memberError;
  if (!member) return null;

  const assignedRoles = (member.staff_member_roles ?? []).flatMap((assignment) =>
    Array.isArray(assignment.role) ? assignment.role : assignment.role ? [assignment.role] : [],
  );
  const roles = assignedRoles.map((role) => ({
    ...role,
    permissions: role.permissions.filter((permission: unknown) =>
      role.permissions.includes("accounts") || !isStaffAccountActionPermission(permission),
    ),
  }));
  const permissions = [...new Set(roles.flatMap((role) => role.permissions))] as StaffPermission[];
  if (permission && !permissions.includes(permission)) return null;
  return {
    admin,
    userId,
    staffId: member.id as number,
    fullName: member.full_name,
    employeeCode: member.employee_code,
    roles,
    permissions,
  };
}

export async function getOrderOperationsStaff(request: Request) {
  return getStaffAccess(request, "delivery_confirmation");
}
