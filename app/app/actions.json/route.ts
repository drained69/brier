// Maps shared page URLs (/t/<id>) to their Solana Action so wallets and X unfurl Blinks.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
export const GET = () => Response.json({ rules: [{ pathPattern: "/t/*", apiPath: "/api/actions/bet/*" }] }, { headers: CORS });
export const OPTIONS = () => new Response(null, { headers: CORS });
