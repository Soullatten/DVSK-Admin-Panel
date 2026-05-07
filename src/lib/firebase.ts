// src/lib/firebase.ts
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// Hardcoded — Firebase web-app config keys are not secrets (they're sent to
// every browser anyway and protected by Firebase's own auth rules + domain
// allow-list). Keeping them in code means the packaged Electron app can't
// be broken by a missing .env file.
const firebaseConfig = {
  apiKey: "AIzaSyCOm53Fs1xFMMCf17avgrmxsjg3o1qdLTs",
  authDomain: "dvsk-c985e.firebaseapp.com",
  projectId: "dvsk-c985e",
  storageBucket: "dvsk-c985e.firebasestorage.app",
  messagingSenderId: "756010459748",
  appId: "1:756010459748:web:cc645096aa4906a95a3571",
  measurementId: "G-W447RCWS2D",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);