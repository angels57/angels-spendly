import { test, expect } from "vitest";
import { sameOrigin } from "./origin";
test.each([
  ["127.0.0.1:3377", "http://127.0.0.1:3377", true],
  ["localhost:3377", "http://localhost:3377", true],
  ["127.0.0.1:3377", "http://localhost:3377", false],
  ["127.0.0.1:3377", "http://external.test", false],
  ["127.0.0.1:3377", "https://127.0.0.1:3377", false],
])("Host %s y Origin %s", (host, origin, valid) => {
  const request = new Request("http://localhost:3377/api/offline", {
    headers: { host, origin, "x-forwarded-host": "external.test" },
  });
  expect(sameOrigin(request)).toBe(valid);
});
