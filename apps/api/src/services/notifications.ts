import type { Prisma } from "@prisma/client";
export async function notify(
  tx: Prisma.TransactionClient,
  workspaceId: string,
  actorId: string,
  userIds: string[],
  message: string,
  link: string,
) {
  const ids = [...new Set(userIds)].filter((id) => id !== actorId);
  if (ids.length)
    await tx.notification.createMany({
      data: ids.map((userId) => ({
        workspaceId,
        userId,
        message: message.slice(0, 300),
        link,
      })),
    });
}
