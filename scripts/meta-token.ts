// One-time helper: turns a short-lived Facebook user token into a long-lived one and finds your
// Instagram Business account id + a Page access token (which does not expire).
//   Needs in .env: META_APP_ID, META_APP_SECRET, META_SHORT_LIVED_TOKEN   Run: npm run meta:token
import { env, loadEnvFile } from "./lib/config";
import { fetchJson } from "./lib/retry";

loadEnvFile();
const v = "v25.0";
const ll = await fetchJson<any>(
  `https://graph.facebook.com/${v}/oauth/access_token?grant_type=fb_exchange_token&client_id=${env("META_APP_ID")}&client_secret=${env("META_APP_SECRET")}&fb_exchange_token=${env("META_SHORT_LIVED_TOKEN")}`,
);
const pages = await fetchJson<any>(`https://graph.facebook.com/${v}/me/accounts?fields=name,access_token,instagram_business_account&access_token=${ll.access_token}`);
if (!pages.data?.length) { console.log("No Facebook Pages found. The Instagram account must be Professional and linked to a Page."); process.exit(1); }
console.log("\nFound these Pages:\n");
for (const p of pages.data) {
  console.log(`Page: ${p.name}`);
  if (p.instagram_business_account?.id) {
    console.log(`  INSTAGRAM_USER_ID      = ${p.instagram_business_account.id}`);
    console.log(`  INSTAGRAM_ACCESS_TOKEN = ${p.access_token}   (Page token from a long-lived user token: does not expire)`);
  } else console.log("  (no Instagram account linked to this Page)");
}
console.log("\nSave the two INSTAGRAM_* values as GitHub Secrets.");
