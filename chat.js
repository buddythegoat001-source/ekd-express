// ===== EKD CUSTOMER CHAT - FULLSCREEN + TYPING + ONLINE =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp, setDoc, doc } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyCpAR2hT6FsfIBwqPyzp59oOQrteZn7RDU",
    authDomain: "ekd-logistics-chat.firebaseapp.com",
    projectId: "ekd-logistics-chat",
    storageBucket: "ekd-logistics-chat.firebasestorage.app",
    messagingSenderId: "70781518955",
    appId: "1:70781518955:web:c8271d0de5bd4d60b85d2e",
    measurementId: "G-RZRYW3CC8V"
  };

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

let packageId = null;
let unsubscribeMessages = null;
let typingTimeout = null;

// ADD CHAT SUPPORT BUTTON
document.body.insertAdjacentHTML('beforeend', `
<button id="open-chat-btn" style="position:fixed;bottom:20px;right:20px;background:#d32f2f;color:white;border:none;padding:15px 25px;border-radius:50px;font-size:16px;font-weight:bold;cursor:pointer;z-index:9997;box-shadow:0 4px 12px rgba(0,0,0,0.3);">💬 Chat Support</button>

<div id="chat-fullscreen" style="display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:white;z-index:9999;font-family:Arial;">
  <div style="background:#d32f2f;color:white;padding:15px;display:flex;justify-content:space-between;align-items:center;">
    <div>
      <h2 id="chat-title" style="margin:0;font-size:18px;">💬 Chat with EKD Support</h2>
      <div id="admin-status" style="font-size:12px;">Checking...</div>
    </div>
    <button id="close-chat-btn" style="background:white;color:#d32f2f;border:none;padding:8px 15px;border-radius:5px;cursor:pointer;font-weight:bold;">✕ Back to Home</button>
  </div>

  <!-- STEP 1: ENTER ID SCREEN -->
  <div id="id-input-screen" style="display:flex;flex-direction:column;justify-content:center;align-items:center;height:calc(100% - 60px);padding:20px;">
    <div style="max-width:400px;width:100%;text-align:center;">
      <h3>Enter Your Tracking ID</h3>
      <p style="color:#666;">We need your Tracking ID to help you faster</p>
      <input id="tracking-id-input" placeholder="e.g. EKD123" style="width:100%;padding:15px;font-size:16px;border:2px solid #d32f2f;border-radius:8px;margin:15px 0;">
      <button id="start-chat-btn" style="width:100%;background:#d32f2f;color:white;border:none;padding:15px;border-radius:8px;font-size:16px;font-weight:bold;cursor:pointer;">Start Chat</button>
    </div>
  </div>

  <!-- STEP 2: CHAT SCREEN -->
  <div id="chat-screen" style="display:none;flex-direction:column;height:calc(100% - 60px);">
    <div id="chat-messages" style="flex:1;overflow-y:auto;padding:15px;background:#f9f9f9;"></div>
    <div id="customer-typing" style="padding:0 15px 5px 15px;font-size:12px;color:#666;font-style:italic;height:20px;"></div>
    <div style="display:flex;padding:15px;border-top:1px solid #ddd;gap:10px;">
      <input type="file" id="customer-file" style="display:none;" accept="image/*,.pdf,.doc,.docx">
      <button id="customer-upload" style="background:#555;color:white;border:none;padding:12px;border-radius:8px;cursor:pointer;">📎</button>
      <input id="chat-input" placeholder="Type message..." style="flex:1;padding:12px;border:1px solid #ccc;border-radius:8px;font-size:16px;">
      <button id="chat-send" style="background:#d32f2f;color:white;border:none;padding:12px 25px;border-radius:8px;cursor:pointer;font-weight:bold;">Send</button>
    </div>
  </div>
</div>
`);

// OPEN/CLOSE CHAT
document.getElementById('open-chat-btn').onclick = () => {
  document.getElementById('chat-fullscreen').style.display = 'block';
  document.body.style.overflow = 'hidden';
}
document.getElementById('close-chat-btn').onclick = () => {
  document.getElementById('chat-fullscreen').style.display = 'none';
  document.body.style.overflow = 'auto';
  if(unsubscribeMessages) unsubscribeMessages();
  packageId = null;
  document.getElementById('id-input-screen').style.display = 'flex';
  document.getElementById('chat-screen').style.display = 'none';
}

// START CHAT WITH ID
document.getElementById('start-chat-btn').onclick = startChat;
document.getElementById('tracking-id-input').addEventListener('keypress', (e) => {
  if(e.key === 'Enter') startChat();
});

async function startChat() {
  const id = document.getElementById('tracking-id-input').value.trim();
  if(!id) return alert('Please enter your Tracking ID');
  packageId = id;
  
  await setDoc(doc(db, "chats", packageId), {createdAt: serverTimestamp()});
  
  document.getElementById('chat-title').innerText = `💬 Chat with EKD Support - ${packageId}`;
  document.getElementById('id-input-screen').style.display = 'none';
  document.getElementById('chat-screen').style.display = 'flex';
  
  loadMessages();
  watchAdminStatus(); // NEW: Watch if admin online
  watchAdminTyping(); // NEW: Watch if admin typing
  setCustomerOnline();
  setInterval(setCustomerOnline, 5000);
}

// ONLINE STATUS
function setCustomerOnline(){
  if(!packageId) return;
  setDoc(doc(db, "chats", packageId, "status", "customer"), {online: true, lastSeen: serverTimestamp()});
}
window.addEventListener('beforeunload', () => {
  if(packageId) setDoc(doc(db, "chats", packageId, "status", "customer"), {online: false, lastSeen: serverTimestamp()});
});

// WATCH ADMIN ONLINE STATUS - NEW
function watchAdminStatus(){
  onSnapshot(doc(db, "chats", "admin-status"), (snap)=>{
    const statusEl = document.getElementById('admin-status');
    if(snap.exists() && snap.data().online){
      statusEl.innerHTML = "● Online";
      statusEl.style.color = "#90EE90";
    } else {
      statusEl.innerHTML = "● Offline";
      statusEl.style.color = "#FFA0A0";
    }
  });
}

// TYPING
document.getElementById('chat-input').addEventListener('input', () => {
  if(!packageId) return;
  setDoc(doc(db, "chats", packageId, "typing", "customer"), {typing: true});
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    setDoc(doc(db, "chats", packageId, "typing", "customer"), {typing: false});
  }, 2000);
});

// WATCH ADMIN TYPING - NEW
function watchAdminTyping(){
  onSnapshot(doc(db, "chats", packageId, "typing", "admin"), (snap)=>{
    const typingEl = document.getElementById('customer-typing');
    if(snap.exists() && snap.data().typing){
      typingEl.innerText = `Admin is typing...`;
    } else {
      typingEl.innerText = '';
    }
  });
}

// FILE UPLOAD
document.getElementById('customer-upload').onclick = () => document.getElementById('customer-file').click();
document.getElementById('customer-file').onchange = async (e) => {
  const file = e.target.files[0];
  if(!file || !packageId) return;
  const fileUrl = `https://via.placeholder.com/200?text=${file.name}`;
  await addDoc(collection(db, "chats", packageId, "messages"), {
    text: `📎 Sent a file: ${file.name}`,
    fileUrl: fileUrl,
    sender: "customer",
    time: serverTimestamp()
  });
  e.target.value = '';
}

// SEND MESSAGE
document.getElementById('chat-send').onclick = sendCustomerMessage;
document.getElementById('chat-input').addEventListener('keypress', (e) => {
  if(e.key === 'Enter') sendCustomerMessage();
});

async function sendCustomerMessage() {
  const msg = document.getElementById('chat-input').value.trim();
  if(!msg || !packageId) return;
  await addDoc(collection(db, "chats", packageId, "messages"), {
    text: msg,
    sender: "customer",
    time: serverTimestamp()
  });
  setDoc(doc(db, "chats", packageId, "typing", "customer"), {typing: false});
  document.getElementById('chat-input').value = '';
}

// LOAD MESSAGES
function loadMessages(){
  const q = query(collection(db, "chats", packageId, "messages"), orderBy("time"));
  unsubscribeMessages = onSnapshot(q, (snapshot) => {
    const box = document.getElementById('chat-messages');
    box.innerHTML = '';
    snapshot.forEach(doc => {
      const d = doc.data();
      const align = d.sender === 'customer' ? 'right' : 'left';
      const color = d.sender === 'customer' ? '#d32f2f' : '#e0e0e0';
      const textColor = d.sender === 'customer' ? 'white' : 'black';
      let content = d.text;
      if(d.fileUrl) content += `<br><a href="${d.fileUrl}" target="_blank" style="color:blue;text-decoration:underline;">View File</a>`;
      box.innerHTML += `<div style="text-align:${align};margin:8px 0;"><span style="background:${color};color:${textColor};padding:10px 15px;border-radius:18px;display:inline-block;max-width:75%;"><b>${d.sender}:</b> ${content}</span></div>`;
    });
    box.scrollTop = box.scrollHeight;
  });
}