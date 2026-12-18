const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
];

/** True only for HTTPS endpoints on known browser push services. */
export function isAllowedPushEndpoint(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return false;
  if (PUSH_HOSTS.includes(host)) return true;
  if (host.endsWith(".push.services.mozilla.com")) return true;
  if (host.endsWith(".push.apple.com")) return true;
  if (host.endsWith(".notify.windows.com")) return true;
  return false;
}
