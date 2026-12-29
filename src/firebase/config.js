import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyA1ejNmYxh5nr7sAKQHgGFtxhmoIOMNBs0",
  authDomain: "reelcraft-studio-app.firebaseapp.com",
  projectId: "reelcraft-studio-app",
  storageBucket: "reelcraft-studio-app.firebasestorage.app",
  messagingSenderId: "612877958456",
  appId: "1:612877958456:web:1ab587f7642dcdea8515cd"
};

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
