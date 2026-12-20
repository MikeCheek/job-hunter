// Shows a helpful page when the computer running JobFinder can't be reached.
// Nothing else is kept on the device: jobs and the profile stay on the computer.
const OFFLINE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>JobFinder</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#fafafa;font:16px/1.5 system-ui,sans-serif}
main{max-width:22rem;padding:1.5rem}h1{font-size:1.25rem}li{margin:.5rem 0}
button{font:inherit;font-weight:500;min-height:2.75rem;padding:0 1.25rem;border:0;border-radius:.6rem;background:#e5e5e5;color:#171717}</style></head>
<body><main><h1>JobFinder can't be reached</h1><p>It runs on your computer. Check that:</p>
<ul><li>this device is online, with Tailscale connected</li><li>the computer is on and awake</li><li>JobFinder is running on it</li></ul>
<button onclick="location.reload()">Try again</button></main></body></html>`

const offline = () => new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return
  // 502: Tailscale answers, but the app behind it doesn't.
  event.respondWith(fetch(event.request).then((response) => (response.status === 502 ? offline() : response), offline))
})
