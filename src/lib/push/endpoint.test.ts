import { expect, it } from "vitest";
import { isPushEndpoint } from "./endpoint";

it("acepta los servicios push admitidos", () => {
  for (const host of [
    "web.push.apple.com",
    "updates.push.services.mozilla.com",
    "fcm.googleapis.com",
    "wns2.notify.windows.com",
  ])
    expect(isPushEndpoint("https://" + host + "/device")).toBe(true);
});
it("rechaza destinos ajenos o sin HTTPS", () => {
  for (const url of [
    "invalid",
    "https://example.test",
    "http://fcm.googleapis.com",
    "https://web.push.apple.com.example.test",
    "https://fcm.googleapis.com:1234",
  ])
    expect(isPushEndpoint(url)).toBe(false);
});
