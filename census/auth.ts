/**
 * For a server that refuses an anonymous client, checks whether a standard MCP
 * client could sign in by itself: the server names its authorization server
 * (RFC 9728), the authorization server describes itself (RFC 8414 or OpenID
 * discovery), supports PKCE, and lets a client identify itself without manual
 * setup. Only public discovery documents are read. No sign-in is attempted.
 */

import { isLocalUrl } from "../src/lib/target.js";

export type AuthGap =
  | "no-challenge" // the 401 names no resource metadata
  | "no-resource-metadata" // no RFC 9728 document
  | "no-issuer-metadata" // the authorization server does not describe itself
  | "no-pkce" // S256 is not advertised
  | "no-registration"; // no client ID metadata documents and no dynamic registration

export interface AuthPosture {
  /**
   * "oauth": a standard client can sign in with no manual setup.
   * "partial": OAuth is advertised but something a client needs is missing.
   * "manual": no OAuth discovery, so a user has to obtain and paste a credential.
   */
  kind: "oauth" | "partial" | "manual";
  gaps: AuthGap[];
}

/** The resource_metadata URL from a WWW-Authenticate header, if it has one. */
export function resourceMetadataFrom(header: string | null): string | null {
  if (!header) return null;
  const match = /resource_metadata\s*=\s*(?:"([^"]+)"|([^\s,]+))/i.exec(header);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

/** Where RFC 9728 puts a server's resource metadata: for its path first, then for its host. */
export function resourceMetadataUrls(serverUrl: string): string[] {
  const url = new URL(serverUrl);
  const path = url.pathname.replace(/\/+$/, "");
  const urls = [`${url.origin}/.well-known/oauth-protected-resource`];
  if (path) urls.unshift(`${url.origin}/.well-known/oauth-protected-resource${path}`);
  return urls;
}

/** Where an authorization server may publish its metadata, most standard first. */
export function issuerMetadataUrls(issuer: string): string[] {
  const url = new URL(issuer);
  const path = url.pathname.replace(/\/+$/, "");
  const urls = [
    `${url.origin}/.well-known/oauth-authorization-server${path}`,
    `${url.origin}/.well-known/openid-configuration${path}`,
  ];
  if (path) urls.push(`${url.origin}${path}/.well-known/openid-configuration`);
  return urls;
}

interface Found {
  challenge: boolean;
  resource: boolean;
  issuer: Record<string, unknown> | null;
}

export function judge(found: Found): AuthPosture {
  const gaps: AuthGap[] = [];
  if (!found.challenge) gaps.push("no-challenge");
  if (!found.resource) gaps.push("no-resource-metadata");
  if (!found.issuer) {
    gaps.push("no-issuer-metadata");
    return { kind: "manual", gaps };
  }

  const methods = found.issuer.code_challenge_methods_supported;
  if (!Array.isArray(methods) || !methods.includes("S256")) gaps.push("no-pkce");
  const registers =
    found.issuer.client_id_metadata_document_supported === true ||
    typeof found.issuer.registration_endpoint === "string";
  if (!registers) gaps.push("no-registration");

  return { kind: gaps.length === 0 ? "oauth" : "partial", gaps };
}

const MAX_BYTES = 200_000;

async function getJson(url: string, timeoutMs: number): Promise<Record<string, unknown> | null> {
  try {
    if (!/^https?:\/\//i.test(url) || isLocalUrl(url)) return null;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const text = (await res.text()).slice(0, MAX_BYTES);
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function firstJson(
  urls: string[],
  timeoutMs: number,
  accept: (doc: Record<string, unknown>) => boolean,
): Promise<Record<string, unknown> | null> {
  for (const url of urls) {
    const doc = await getJson(url, timeoutMs);
    if (doc && accept(doc)) return doc;
  }
  return null;
}

const isIssuerDoc = (doc: Record<string, unknown>) =>
  typeof doc.authorization_endpoint === "string" && typeof doc.token_endpoint === "string";

export async function probeAuth(serverUrl: string, timeoutMs = 8_000): Promise<AuthPosture> {
  let hinted: string | null = null;
  try {
    const res = await fetch(serverUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "mcpx-census", version: "1" } },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    hinted = resourceMetadataFrom(res.headers.get("www-authenticate"));
    await res.body?.cancel().catch(() => {});
  } catch {
    // The discovery documents may still be there
  }

  const resource = await firstJson(
    [...(hinted ? [hinted] : []), ...resourceMetadataUrls(serverUrl)],
    timeoutMs,
    (doc) => Array.isArray(doc.authorization_servers) && doc.authorization_servers.length > 0,
  );

  const named = resource ? (resource.authorization_servers as unknown[])[0] : null;
  // Servers written for the 2025-03 spec act as their own authorization server
  const issuerBase = typeof named === "string" ? named : new URL(serverUrl).origin;
  let issuer: Record<string, unknown> | null = null;
  try {
    issuer = await firstJson(issuerMetadataUrls(issuerBase), timeoutMs, isIssuerDoc);
  } catch {
    issuer = null;
  }

  return judge({ challenge: hinted !== null, resource: resource !== null, issuer });
}
