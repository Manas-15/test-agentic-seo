// Unit tests for reading device and place from a sign-up request. Run: npm run test:signup-origin
import assert from "node:assert/strict";
import { clientIp, isPrivateIp, originFromHeaders, parseGeo, parseUserAgent } from "../src/lib/signup-origin";

const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });

const iphone = parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1");
assert.deepEqual(iphone, { device: "mobile", browser: "Safari", os: "iOS" });
assert.equal(parseUserAgent("Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1").device, "tablet");
assert.equal(parseUserAgent("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/124.0 Safari/537.36").device, "tablet", "Android without Mobile is a tablet");
const pixel = parseUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
assert.deepEqual(pixel, { device: "mobile", browser: "Chrome", os: "Android" });
assert.deepEqual(parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36 Edg/124.0"), { device: "desktop", browser: "Edge", os: "Windows" });
assert.deepEqual(parseUserAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36"), { device: "desktop", browser: "Chrome", os: "Linux" });
assert.equal(parseUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Gecko/20100101 Firefox/125.0").browser, "Firefox");
assert.equal(parseUserAgent("").device, "");
assert.equal(parseUserAgent("Mozilla/5.0 (X11; Linux x86_64) Chrome/140", "?1").device, "mobile", "client hint says mobile");

const o = originFromHeaders(h({ "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/124 Safari/537", "x-vercel-ip-country": "in", "x-vercel-ip-city": "Bhubaneswar", "x-vercel-ip-country-region": "OR" }));
assert.equal(o.country, "IN");
assert.equal(o.city, "Bhubaneswar");
assert.equal(o.device, "desktop");
assert.equal(originFromHeaders(h({ "x-vercel-ip-city": "S%C3%A3o%20Paulo" })).city, "São Paulo");
assert.equal(originFromHeaders(h({ "cf-ipcountry": "XX1" })).country, "", "not a country code");
assert.equal(originFromHeaders(h({})).country, "", "local development sends no place");

assert.equal(clientIp(h({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" })), "203.0.113.9");
assert.equal(clientIp(h({ "x-real-ip": "::ffff:198.51.100.4" })), "198.51.100.4");
assert.equal(clientIp(h({})), "");
for (const ip of ["", "127.0.0.1", "192.168.2.121", "10.1.2.3", "172.20.0.1", "169.254.1.1", "::1", "fe80::1"]) assert.equal(isPrivateIp(ip), true, ip);
for (const ip of ["8.8.8.8", "172.32.0.1", "203.0.113.9", "2001:db8::1"]) assert.equal(isPrivateIp(ip), false, ip);
assert.deepEqual(parseGeo({ success: true, country_code: "in", region: "Odisha", city: "Bhubaneswar" }), { country: "IN", region: "Odisha", city: "Bhubaneswar" });
assert.deepEqual(parseGeo({ countryCode: "US", regionName: "California", city: "San Jose" }), { country: "US", region: "California", city: "San Jose" });
assert.deepEqual(parseGeo({ success: false, message: "Reserved range" }), { country: "", region: "", city: "" });
assert.deepEqual(parseGeo(null), { country: "", region: "", city: "" });
console.log("SIGNUP ORIGIN PASS");
