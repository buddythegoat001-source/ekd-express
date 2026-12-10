// ===== EKD EXPRESS FIREBASE CONFIG =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { 
  getFirestore, collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  serverTimestamp, arrayUnion, onSnapshot, query, where 
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBBavSGi9fI79QLYlOQzaZwX2S_WRfM1jg",
    authDomain: "ekd-v2.firebaseapp.com",
    projectId: "ekd-v2",
    storageBucket: "ekd-v2.firebasestorage.app",
    messagingSenderId: "19703905821",
    appId: "1:19703905821:web:76cdb774ee3207e81350f4",
    measurementId: "G-NQ7ZVVCL6Z"
  };

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export {
  collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  serverTimestamp, arrayUnion, onSnapshot, query, where,
  signInWithEmailAndPassword, signOut, onAuthStateChanged
  
};




  