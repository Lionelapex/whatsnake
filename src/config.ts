/** Change the app's name here, in index.html and in vite.config.ts. */
export const APP_NAME = 'WhatSnake'
/** Says in the app that recognition is still being trained. Set to false once it is good enough. */
export const STILL_LEARNING = true
export const FREE_CHECKS = 3
/** Google sign-in, and with it the limit on checks, stays off until VITE_GOOGLE_SIGN_IN=on. */
export const SIGN_IN_ON = import.meta.env.VITE_GOOGLE_SIGN_IN === 'on'
/** Set VITE_REPO_URL at build time to show the "source code" link. */
export const REPO_URL: string = import.meta.env.VITE_REPO_URL ?? ''

/** How people reach the developer. `phone` needs the country code, such as +27821234567. Null hides the call and WhatsApp buttons. */
export const CONTACT: { email: string; phone: string | null } = { email: 'lionelapex@gmail.com', phone: '+27815548487' }
