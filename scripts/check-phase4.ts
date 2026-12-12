// Phase-4 checks (no network, no DB): npx tsx scripts/check-phase4.ts
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { buildMime, canSend, isValidEmail, renderTemplate, sanitizeHeader } from "../lib/email";
import { decrypt, encrypt } from "../lib/gmail";

const profile = { name: "Omar", email: "", phone: "", portfolio: "https://omar.dev", github: "", linkedin: "" };

// Template: placeholders filled, lines with an empty placeholder dropped, unknown placeholders kept.
assert.equal(
  renderTemplate("Hi {{company}} team\nPortfolio: {{portfolio}}\nGitHub: {{github}}\n{{unknown}}\n{{name}}", { title: "Dev", company: "Acme" }, profile),
  "Hi Acme team\nPortfolio: https://omar.dev\n{{unknown}}\nOmar",
);
assert.equal(renderTemplate("{{title}} - {{github}}", { title: "Dev", company: "Acme" }, profile), "Dev - "); // one line is never dropped

// Header injection: CR/LF can't start a new header.
assert.equal(sanitizeHeader("Hello\r\nBcc: evil@x.com"), "Hello Bcc: evil@x.com");
assert.ok(!/[\r\n]/.test(sanitizeHeader("a\nb\u2028c\0d")));

for (const ok of ["hr@company.com", "first.last+jobs@sub.example.eg"]) assert.ok(isValidEmail(ok), ok);
for (const bad of ["", "no-at.com", "a@b", "a b@c.com", "a@c.com\r\nBcc: x@y.com", "\"q\"@c.com", "a@-.com."]) assert.ok(!isValidEmail(bad), bad);

// MIME: decode the base64url message and check headers, body and attachment.
const pdf = randomBytes(3000);
const subject = "طلب وظيفة: Backend Developer — شركة";
const raw = buildMime({ from: { name: "Omar\r\nBcc: x@y.com", email: "me@gmail.com" }, to: "hr@acme.com", subject, body: "Hi,\nسلام", attachment: { filename: "CV \"Omar\".pdf", data: pdf } });
assert.ok(/^[A-Za-z0-9_-]+$/.test(raw), "base64url alphabet");
const mime = Buffer.from(raw, "base64url").toString();
const [head] = mime.split("\r\n\r\n");
assert.ok(!/^Bcc:/im.test(head), "no injected header");
assert.match(head, /^To: hr@acme\.com$/m);
assert.match(head, /^From: Omar Bcc: x@y\.com <me@gmail\.com>$/m);
const words = [...head.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)];
assert.ok(words.every((w) => w[0].length <= 75), "encoded-words ≤ 75 chars");
assert.equal(words.map((w) => Buffer.from(w[1], "base64").toString()).join(""), subject);
const boundary = head.match(/boundary="([^"]+)"/)![1];
const parts = mime.split(`--${boundary}`).slice(1, -1).map((p) => p.trim().split("\r\n\r\n"));
assert.equal(parts.length, 2);
assert.equal(Buffer.from(parts[0][1], "base64").toString(), "Hi,\r\nسلام");
assert.match(parts[1][0], /filename="CV _Omar_\.pdf"/);
assert.ok(Buffer.from(parts[1][1], "base64").equals(pdf), "attachment round-trips");
assert.ok(mime.split("\r\n").every((l) => l.length <= 998), "line length limit");

// Token encryption: round-trip, and tampering or a wrong key fails.
process.env.TOKEN_ENC_KEY = randomBytes(32).toString("base64");
const enc = encrypt("1//refresh-token");
assert.equal(decrypt(enc), "1//refresh-token");
assert.notEqual(encrypt("1//refresh-token"), enc, "random IV");
const tampered = Buffer.from(enc, "base64");
tampered[tampered.length - 1] ^= 1;
assert.throws(() => decrypt(tampered.toString("base64")));
assert.throws(() => decrypt(enc.slice(0, 20)));
process.env.TOKEN_ENC_KEY = randomBytes(32).toString("base64");
assert.throws(() => decrypt(enc));

// Daily cap.
assert.ok(canSend(0, 10));
assert.ok(canSend(9, 10));
assert.ok(!canSend(10, 10));
assert.ok(!canSend(11, 10));

console.log("phase-4 checks passed");
