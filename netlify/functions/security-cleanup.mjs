import { cleanupExpired } from '../lib/security.mjs';
import { withDeployStorage } from '../lib/storage.mjs';
export const config = { schedule: '17 * * * *' };
export default async (_request,context) => withDeployStorage(context, async () => {
  const result=await cleanupExpired();
  console.log(JSON.stringify(result));
});

