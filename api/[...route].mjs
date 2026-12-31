import { handleApiRequest } from '../server/superAdminServer.mjs';

export const config = {
  maxDuration: 60,
};

export default async function handler(req, res) {
  try {
    return await handleApiRequest(req, res);
  } catch (err) {
    console.error(
      '[api/catchall] Unhandled error:',
      err instanceof Error ? err.message : String(err),
    );
    if (!res.headersSent) {
      res.writeHead(500, {
        'Content-Type': 'application/json',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      });
      res.end(JSON.stringify({ error: 'Internal server error.' }));
    }
  }
}
