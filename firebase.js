// ===== EKD LIVE CHAT =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-auth.js";

// Your web app's Firebase configuration

 const firebaseConfig = {
    apiKey: "AIzaSyCpAR2hT6FsfIBwqPyzp59oOQrteZn7RDU",
    authDomain: "ekd-logistics-chat.firebaseapp.com",
    projectId: "ekd-logistics-chat",
    storageBucket: "ekd-logistics-chat.firebasestorage.app",
    messagingSenderId: "70781518955",
    appId: "1:70781518955:web:c8271d0de5bd4d60b85d2e",
    measurementId: "G-RZRYW3CC8V"
  };
  

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
signInAnonymously(auth);

// ...rest of chat bubble code I sent above

  // Your web app's Firebase configuration
  // For Firebase JS SDK v7.20.0 and later, measurementId is optional

