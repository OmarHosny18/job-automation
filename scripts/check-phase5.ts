// Phase-5 checks (no network, no DB): npx tsx scripts/check-phase5.ts
import assert from "node:assert/strict";
import { buildMime, replySubject } from "../lib/email";
import { findReply, replyHeaders, type ThreadMessage } from "../lib/gmail";

const msg = (labels: string[], from: string, id: string, ms = "1765500000000"): ThreadMessage =>
  ({ labelIds: labels, internalDate: ms, payload: { headers: [{ name: "From", value: from }, { name: "Message-Id", value: id }] } });
const mine = msg(["SENT"], "Me <me@gmail.com>", "<a1@mail.gmail.com>");

// Reply detection: own sent messages, drafts and bounces never count; the first other message does.
assert.equal(findReply([mine]), null);
assert.equal(findReply([mine, msg(["DRAFT"], "Me <me@gmail.com>", "<d@x>")]), null);
assert.equal(findReply([mine, msg(["INBOX"], "Mail Delivery Subsystem <mailer-daemon@googlemail.com>", "<b@x>")]), null);
assert.equal(findReply([mine, msg(["INBOX", "UNREAD"], "HR <hr@acme.com>", "<r1@acme.com>", "1765600000000")])?.getTime(), 1765600000000);
assert.equal(findReply([]), null);

// Reply headers: Message-IDs in thread order, drafts and malformed/injected ids dropped.
const thread = [mine, msg(["INBOX"], "HR <hr@acme.com>", "<r1@acme.com>"), msg(["INBOX"], "x", "<evil@x>\r\nBcc: y@z.com"), msg(["DRAFT"], "Me", "<d@x>")];
assert.deepEqual(replyHeaders(thread), { inReplyTo: "<r1@acme.com>", references: "<a1@mail.gmail.com> <r1@acme.com>" });
assert.deepEqual(replyHeaders([msg(["SENT"], "Me", "")]), {});

// Follow-up subject and MIME: Re: added once, reply headers present, no attachment, no injected header.
assert.equal(replySubject("Application for Dev"), "Re: Application for Dev");
assert.equal(replySubject("RE: Application for Dev"), "RE: Application for Dev");
const raw = buildMime({ from: { name: "Omar", email: "me@gmail.com" }, to: "hr@acme.com", subject: "Re: Application", body: "Hi",
  inReplyTo: "<r1@acme.com>\r\nBcc: x@y.com", references: "<a1@mail.gmail.com> <r1@acme.com>" });
const head = Buffer.from(raw, "base64url").toString().split("\r\n\r\n")[0];
assert.match(head, /^In-Reply-To: <r1@acme\.com> Bcc: x@y\.com$/m);
assert.match(head, /^References: <a1@mail\.gmail\.com> <r1@acme\.com>$/m);
assert.ok(!/^Bcc:/im.test(head), "no injected header");
assert.ok(!Buffer.from(raw, "base64url").toString().includes("application/pdf"), "follow-up has no attachment");

console.log("phase-5 checks passed");
