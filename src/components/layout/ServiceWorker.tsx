"use client"

import { useEffect } from "react"

// See public/sw.js. Browsers only offer it on localhost and over HTTPS.
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {})
    }
  }, [])
  return null
}
