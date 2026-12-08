// One-time helper (run on your own computer): gets the YouTube refresh token.
//   1. Put YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env   2. npm run youtube:auth
import http from "node:http";
import { google } from "googleapis";
import { env, loadEnvFile } from "./lib/config";

loadEnvFile();
const PORT = 53682;
const redirect = `http://127.0.0.1:${PORT}/oauth2callback`;
const client = new google.auth.OAuth2(env("YOUTUBE_CLIENT_ID"), env("YOUTUBE_CLIENT_SECRET"), redirect);
const url = client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"],
});

console.log("\nOpen this link in your browser, sign in with the YouTube channel's Google account and allow access:\n\n" + url + "\n");

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/oauth2callback")) { res.writeHead(404).end(); return; }
  const code = new URL(req.url, redirect).searchParams.get("code");
  if (!code) { res.writeHead(400).end("Missing code"); return; }
  try {
    const { tokens } = await client.getToken(code);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end("<h2>Done! You can close this tab and go back to the terminal.</h2>");
    console.log("\n✅ SUCCESS. Save this value as the GitHub Secret YOUTUBE_REFRESH_TOKEN:\n\n" + tokens.refresh_token + "\n");
    if (!tokens.refresh_token) console.log("(No refresh token returned — remove the app at https://myaccount.google.com/permissions and run again.)");
  } catch (e) {
    res.writeHead(500).end("Token exchange failed");
    console.error(e);
  } finally {
    server.close();
  }
});
server.listen(PORT, "127.0.0.1");
