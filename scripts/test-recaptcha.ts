// reCAPTCHA server check. Run: npm run test:recaptcha
// Uses Google's public test secret (always "success") and a wrong secret (always refused).
import assert from "node:assert/strict";
import { verifyRecaptcha } from "../src/lib/recaptcha";

async function main() {
  delete process.env.RECAPTCHA_SECRET_KEY;
  delete process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
  assert.equal(await verifyRecaptcha("", "login"), null, "no keys: the check is off");

  process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY = "site-key";
  process.env.RECAPTCHA_SECRET_KEY = "6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe"; // Google's documented test secret
  assert.match((await verifyRecaptcha("", "login")) ?? "", /did not load/, "keys set, no token: refused");
  assert.equal(await verifyRecaptcha("any-token", "login"), null, "Google test secret: passes");

  process.env.RECAPTCHA_SECRET_KEY = "wrong-secret";
  assert.match((await verifyRecaptcha("any-token", "login")) ?? "", /failed/, "wrong secret: refused");
  console.log("RECAPTCHA PASS: off without keys, token required with keys, Google accepts the test secret, a bad secret is refused");
}
main().catch((e) => {
  console.error("RECAPTCHA FAIL:", e);
  process.exit(1);
});
