# Pixel LED Matrix - WebRTC without PeerJS

This project replaces PeerJS with native WebRTC + a small WebSocket signaling server to support older devices (iOS 12 / older iPad Air).

What I changed
- Replaced PeerJS usage in `control.js` and `display.js` with WebSocket signaling + RTCPeerConnection and DataChannel.
- Removed PeerJS script tags from `control.html` and `display.html`.
- Added a minimal signaling server `signaling-server.js` and `package.json`.

Quick start (Windows PowerShell)

1. Install dependencies and start the signaling server on a machine reachable by both the controller (PC) and display (iPad):

```powershell
cd 'C:\Users\mgrag\Downloads\pixel'
npm install
npm start
```

2. Open `display.html` on the iPad (preferably using Safari). The page will register to the signaling server and wait for offers.

3. Open `control.html` on the PC. In the Peer ID input enter the target display id reported by the display (format: the server-assigned id). Example: `abc123xyz`.

Notes and compatibility
- Code uses native WebRTC API available on iOS Safari 12, and plain ES5-style JavaScript where possible. Some older iOS WebRTC behavior can be flaky; using a recent iOS 12 Safari build is recommended.
- The signaling server uses unencrypted ws by default. For LAN/local testing that's acceptable; for internet use deploy wss behind TLS.
- ICE servers include Google's public STUN; for strict NAT traversal consider adding TURN servers.

Next steps
- Improve signaling server to map human-friendly IDs and persist last-connected display.
- Add visual on `display.html` showing the assigned ID so the user can copy it on iPad.

Network / Public access
 - For use across a network (not only localhost), run the signaling server on a machine with a publicly reachable IP or expose it via port forwarding.
 - By default the clients try `ws://<host>:3000`. You can override the signaling server URL from the client by adding a `sig` query parameter, for example:

```text
https://your-display-host/display.html?sig=ws://1.2.3.4:3000
https://your-control-host/control.html?sig=ws://example.com:3000
```

Security and NAT
 - For internet use prefer TLS (wss://). Put the signaling server behind a reverse proxy (nginx) with TLS, or use a tunnel (ngrok) to get a secure endpoint.
 - WebRTC requires STUN/TURN for NAT traversal. The demo uses Google's public STUN server but for reliable cross-network connections add a TURN server (coturn) and configure `signaling-server.js` / client `RTCIceServer` list accordingly.

Using ngrok (quick):

1. Run signaling server locally: `npm start` (port 3000).
2. Run ngrok to expose port 3000: `ngrok http 3000` (or use `tcp` for raw ws if needed).
3. Use the provided ngrok URL as the `sig` parameter (use `wss://` when ngrok gives https).

Firewall / ports
 - Ensure port 3000 (or your chosen port) is open on the host and forwarded by the router if behind NAT.

