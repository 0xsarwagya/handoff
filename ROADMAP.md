# Roadmap

Handoff is a small primitive and this is a small document. The product is
finished when moving state between two devices stops requiring someone
else's computer — most of what a sync platform ships is deliberately out
of scope here, forever.

## 0.1 — the inline release (current)

The smallest real transfer, proven:

- JSON state → deflate-raw when it helps → one-byte envelope → base64url →
  URL fragment. No server touches the payload.
- Versioned artifact grammar (`ho1_…`) with pinned test vectors.
- Bounded decoding: hard input caps, decompression-bomb budget, typed
  errors for every hostile shape.
- Cross-context proof in CI: an offer created in one browser context
  decodes to identical state in a fresh one, on Chromium, Firefox, and
  WebKit.
- Honest QR guidance: `qrFriendly` flips false past the size where codes
  stop scanning on the first try.

One deliberate lesson from the vectors: deflate output is not
byte-identical across engines, so compressed fixtures pin the decode
direction only. Round-trip equality covers the rest.

## 0.2 — proposed

**Real-device measurements.** The laptop→phone, phone→laptop,
iPhone→Android, Android→iPhone QR matrix, run against the live demo, with
measured usable payload sizes recorded in the compatibility docs.

**Binary state.** An explicit `Uint8Array` primitive if a real application
needs one — not JSON contortions.

## Later, only if earned

**A connected transport.** WebRTC with the QR carrying the connection
bootstrap would allow large state, one-time delivery, and sender
presence. It also brings signaling, ICE, and connection lifecycle — an
entire second product phase. It lands only after real applications outgrow
inline, and the transport boundary gets designed against two real
implementations, not one imaginary interface.

## What I have decided not to build

- Cloud sync, accounts, authentication, permanent storage. Handoff moves
  state; it does not remember it.
- A relay service. The moment payloads sit on infrastructure, the project
  acquires hosting, abuse, expiry enforcement, and legal questions — that
  is a service, not an adapter.
- One-time or self-destructing links for inline transfer. The state lives
  inside the artifact; nothing can revoke a copied string. Pretending
  otherwise would be a lie.
- Encryption theater. When the key would travel inside the same artifact
  as the ciphertext, possession still equals access. The capability model
  is documented instead.
- Ghost or BLE coupling. The workshop projects compose at the application
  layer, never by import.

## How to nudge this

Open an issue at https://github.com/0xsarwagya/handoff/issues describing
the transfer your application actually needs. Features ship when a real
application is blocked, not when an idea sounds elegant.
