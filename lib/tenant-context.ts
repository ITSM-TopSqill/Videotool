import type { Prisma } from "@/src/generated/prisma/client";
import { getDatabase } from "./db";

type TenantContext = {
  userId: string;
  organizationId: string;
};

async function setLocalTenantContext(
  tx: Prisma.TransactionClient,
  context: { userId: string; organizationId?: string }
) {
  await tx.$queryRaw`
    SELECT
      set_config('app.user_id', ${context.userId}, true),
      set_config('app.organization_id', ${context.organizationId ?? ""}, true),
      set_config('app.organization_bootstrap_id', '', true)
  `;
}

export async function withUserContext<T>(
  userId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return getDatabase().$transaction(async (tx) => {
    await setLocalTenantContext(tx, { userId });
    return work(tx);
  });
}

export async function withTenantContext<T>(
  context: TenantContext,
  work: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return getDatabase().$transaction(async (tx) => {
    await setLocalTenantContext(tx, context);
    return work(tx);
  });
}
