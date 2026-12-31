import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { auditLogs, users } from './schema.ts';

export const ROLE_DEFAULT_PERMISSIONS: Record<string, string[]> = {
  worker: [
    'readings.create',
    'batches.update',
    'waste.submit',
    'maintenance.update_assigned',
    'safety.report',
    'sops.read',
  ],
  approver: [
    'quality.release',
    'schedule.approve',
    'maintenance.verify',
    'capa.verify',
    'waste.quote.approve',
    'waste.logistics.verify',
    'safety.close',
    'sustainability.approve',
    'compliance.review',
    'sops.read',
  ],
  admin: [
    'users.manage',
    'master_data.manage',
    'sops.manage',
    'audit.read',
    'reports.export',
    'approval.override',
    'quality.release',
    'schedule.approve',
    'maintenance.verify',
    'capa.verify',
    'waste.quote.approve',
    'waste.logistics.verify',
    'safety.close',
    'sustainability.approve',
    'compliance.review',
  ],
};

export async function getOrCreateAuthUser(uid: string, email: string, displayName?: string) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      return existing[0];
    }

    const [{ total }] = await db.select({ total: count() }).from(users);
    const hasRealOwner = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isPlantOwner, true))
      .limit(1);

    const isFirstOwner = hasRealOwner.length === 0 || Number(total) === 0;
    const initialRole = isFirstOwner ? 'admin' : 'worker';
    const initialPerms = ROLE_DEFAULT_PERMISSIONS[initialRole];
    const cleanName = displayName?.trim() || email.split('@')[0] || 'MIDC Operator';

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        name: cleanName,
        role: initialRole,
        department: initialRole === 'admin' ? 'Plant Management' : 'Heat Treatment Bay 1',
        assignedMachineCodes: ['HTF-01', 'HTF-02', 'QNK-01'],
        permissions: initialPerms,
        isPlantOwner: isFirstOwner,
        active: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function switchOwnerRole(
  uid: string,
  targetRole: 'worker' | 'approver' | 'admin',
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!existing.length) {
      throw new Error('User record not found.');
    }
    const user = existing[0];
    if (!user.isPlantOwner) {
      throw new Error('Forbidden: Only the plant owner can switch operational roles.');
    }

    const prevRole = user.role;
    const updated = await db
      .update(users)
      .set({
        role: targetRole,
        permissions: ROLE_DEFAULT_PERMISSIONS[targetRole],
        department:
          targetRole === 'worker'
            ? 'Heat Treatment Bay 1'
            : targetRole === 'approver'
              ? 'Quality, Safety & Maintenance Review'
              : 'Plant Management',
      })
      .where(eq(users.uid, uid))
      .returning();

    await db.insert(auditLogs).values({
      actorUid: user.uid,
      actorName: user.name,
      actorRole: targetRole,
      action: 'ROLE_WORKSPACE_SWITCH',
      module: 'governance',
      entityCode: user.email,
      previousState: prevRole,
      newState: targetRole,
      reason: 'Operational role workspace switch by plant owner',
      isOverride: false,
    });

    return updated[0];
  } catch (error) {
    console.error('Switch owner role failed:', error);
    if (error instanceof Error && error.message.startsWith('Forbidden')) {
      throw error;
    }
    throw new Error('Failed to switch role.', { cause: error });
  }
}

export function userHasPermission(
  user: { role: string; permissions: string[] },
  permission: string,
): boolean {
  if (user.role === 'admin' && user.permissions.includes(permission)) return true;
  return user.permissions.includes(permission);
}
