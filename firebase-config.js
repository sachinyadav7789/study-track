import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyCMwSfEi86Mz2EAcDkl7L_lpAghf1eO5tc",
  authDomain: "citybyte-hub.firebaseapp.com",
  projectId: "citybyte-hub",
  storageBucket: "citybyte-hub.firebasestorage.app",
  messagingSenderId: "513096110317",
  appId: "1:513096110317:web:2b6e506682f45c94b57ce4",
  measurementId: "G-B990208YGF"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);