import serverless from 'serverless-http';
import app from '../../server/server.js';

// Increase body size limit and strip the `/api` prefix that Netlify redirects to this function.
export const handler = serverless(app, {
  basePath: '/.netlify/functions/api',
});