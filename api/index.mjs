import { handleApiRequest } from '../server/superAdminServer.mjs';

export default async function handler(req, res) {
  try {
    return await handleApiRequest(req, res);
  } catch (err) {
    console.error('[api/index] Unhandled error:', err instanceof Error ? err.message : String(err));
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Internal server error',
        }),
      );
    }
  }
}
