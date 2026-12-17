import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedPushEndpoint } from "./push-endpoint.ts";

test("allows known web push services over https", () => {
  assert.equal(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://web.push.apple.com/abc"), true);
  assert.equal(isAllowedPushEndpoint("https://wns2-pn1p.notify.windows.com/w/?token=1"), true);
});

test("rejects other hosts, http, and addresses that are not push services", () => {
  assert.equal(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc"), false);
  assert.equal(isAllowedPushEndpoint("https://evil.example/fcm.googleapis.com"), false);
  assert.equal(isAllowedPushEndpoint("https://127.0.0.1/notify"), false);
  assert.equal(isAllowedPushEndpoint("https://localhost/push"), false);
  assert.equal(isAllowedPushEndpoint("https://user:pass@fcm.googleapis.com/x"), false);
  assert.equal(isAllowedPushEndpoint("not a url"), false);
});
