// ===== EKD ADMIN CHAT CENTER - FINAL WITH TYPING + ONLINE =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getFirestore, collection, addDoc, query, orderBy, onSnapshot, serverTimestamp, getDocs, setDoc, doc, deleteDoc, updateDoc } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-firestore.js";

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
let currentPackageId = null;
let unsubscribeMessages = null;
let typingTimeout = null;
let lastMessageCount = {};
const ding = new Audio("https://www.soundjay.com/buttons/sounds/button-09.mp3");

// MOBILE CSS
document.head.insertAdjacentHTML('beforeend', `
<style>
@media (max-width: 768px) {
  #chat-center > div { flex-direction: column!important; }
  #chat-center > div > div:first-child {
    width: 100%!important;
    height: 40%!important;
    border-right: none!important;
    border-bottom: 2px solid #eee;
  }
  #chat-center > div > div:last-child {
    width: 100%!important;
    height: 60%!important;
  }
  #admin-input, #chat-input {
    font-size: 16px!important;
    padding: 14px!important;
  }
  #admin-send, #upload-btn {
    padding: 14px 18px!important;
  }
}
input, textarea { font-size: 16px; }
</style>
`);

document.body.insertAdjacentHTML('beforeend', `
<div id="chat-center" style="display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:white;z-index:9999;font-family:Arial;">
  <div style="background:#d32f2f;color:white;padding:15px;display:flex;justify-content:space-between;align-items:center;">
    <h2 style="margin:0;">💬 EKD Chat Center</h2>
    <button id="close-chat-center" style="background:white;color:#d32f2f;border:none;padding:8px 15px;border-radius:5px;cursor:pointer;font-weight:bold;">Back to Dashboard</button>
  </div>
  <div style="display:flex;height:calc(100% - 60px);">
    <div style="width:30%;border-right:2px solid #eee;display:flex;flex-direction:column;">
      <div style="padding:15px;border-bottom:1px solid #ddd;">
        <h3 style="margin:0 0 10px 0;">Active Chats</h3>
        <div style="display:flex;">
          <input id="dm-tracking-input" placeholder="DM by Tracking ID" style="flex:1;padding:8px;border:1px solid #ccc;border-radius:4px;">
          <button id="dm-start-btn" style="background:#d32f2f;color:white;border:none;padding:8px 12px;margin-left:5px;cursor:pointer;border-radius:4px;font-weight:bold;">DM</button>
        </div>
      </div>
      <div id="client-list" style="flex:1;overflow-y:auto;padding:10px;"><p style="color:#999;">Loading chats...</p></div>
    </div>
    <div style="width:70%;display:flex;flex-direction:column;">
      <div id="chat-header" style="padding:15px;border-bottom:1px solid #ddd;font-weight:bold;background:#f5f5f5;display:flex;justify-content:space-between;align-items:center;">
        <span>Select a chat to start</span>
        <button id="delete-chat-btn" style="display:none;background:#ff4444;color:white;border:none;padding:6px 12px;border-radius:5px;cursor:pointer;font-size:12px;">🗑️ Delete Chat</button>
      </div>
      <div id="admin-messages" style="flex:1;overflow-y:auto;padding:15px;background:#f9f9f9;"></div>
      <div id="typing-indicator" style="padding:0 15px 5px 15px;font-size:12px;color:#666;font-style:italic;height:20px;"></div>
      <div style="display:flex;padding:15px;border-top:1px solid #ddd;gap:10px;">
        <input type="file" id="file-upload" style="display:none;" accept="image/*,.pdf,.doc,.docx">
        <button id="upload-btn" style="background:#555;color:white;border:none;padding:12px;border-radius:8px;cursor:pointer;">📎</button>
        <input id="admin-input" placeholder="Type message..." style="flex:1;padding:12px;border:1px solid #ccc;border-radius:8px;font-size:16px;">
        <button id="admin-send" style="background:#d32f2f;color:white;border:none;padding:12px 25px;border-radius:8px;cursor:pointer;font-weight:bold;">Send</button>
      </div>
    </div>
  </div>
</div>
`);

// ADMIN GOES ONLINE
updateDoc(doc(db, "chats", "admin-status"), {online: true, lastSeen: serverTimestamp()}).catch(()=>{});
window.addEventListener('beforeunload', () => {
  updateDoc(doc(db, "chats", "admin-status"), {online: false, lastSeen: serverTimestamp()});
  if(currentPackageId) setDoc(doc(db, "chats", currentPackageId, "typing", "admin"), {typing: false});
});

// OPEN/CLOSE
document.getElementById('open-chat-center').onclick = () => {
  document.getElementById('chat-center').style.display = 'block';
  document.body.style.overflow = 'hidden';
  loadClientList();
}
document.getElementById('close-chat-center').onclick = () => {
  document.getElementById('chat-center').style.display = 'none';
  document.body.style.overflow = 'auto';
  if(unsubscribeMessages) unsubscribeMessages();
}

// TYPING INDICATOR
document.getElementById('admin-input').addEventListener('input', () => {
  if(!currentPackageId) return;
  setDoc(doc(db, "chats", currentPackageId, "typing", "admin"), {typing: true});
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    setDoc(doc(db, "chats", currentPackageId, "typing", "admin"), {typing: false});
  }, 2000);
});

// FILE UPLOAD
document.getElementById('upload-btn').onclick = () => document.getElementById('file-upload').click();
document.getElementById('file-upload').onchange = async (e) => {
  const file = e.target.files[0];
  if(!file ||!currentPackageId) return;
  const fileUrl = `https://via.placeholder.com/200?text=${file.name}`;
  await addDoc(collection(db, "chats", currentPackageId, "messages"), {
    text: `📎 Sent a file: ${file.name}`,
    fileUrl: fileUrl,
    sender: "admin",
    time: serverTimestamp()
  });
  e.target.value = '';
}

// DM START
document.getElementById('dm-start-btn').onclick = async () => {
  const id = document.getElementById('dm-tracking-input').value.trim();
  if(!id) return alert('Enter Tracking ID');
  await setDoc(doc(db, "chats", id), {createdAt: serverTimestamp()});
  openChat(id);
}

// SEND MESSAGE
document.getElementById('admin-send').onclick = sendAdminMessage;
document.getElementById('admin-input').addEventListener('keypress', (e) => {
  if(e.key === 'Enter') sendAdminMessage();
});

async function sendAdminMessage() {
  const msg = document.getElementById('admin-input').value.trim();
  if(!msg ||!currentPackageId) return alert('Select a chat first');
  await setDoc(doc(db, "chats", currentPackageId), {createdAt: serverTimestamp()});
  await addDoc(collection(db, "chats", currentPackageId, "messages"), {
    text: msg, sender: "admin", time: serverTimestamp()
  });
  setDoc(doc(db, "chats", currentPackageId, "typing", "admin"), {typing: false});
  document.getElementById('admin-input').value = '';
}

function openChat(trackingId) {
  currentPackageId = trackingId;
  document.getElementById('chat-header').innerHTML = `<span>Chatting with: ${trackingId} <span id="online-status-${trackingId}" style="font-size:12px;color:gray;">● Checking...</span></span><button id="delete-chat-btn" style="background:#ff4444;color:white;border:none;padding:6px 12px;border-radius:5px;cursor:pointer;font-size:12px;">🗑️ Delete Chat</button>`;
  document.getElementById('delete-chat-btn').style.display = 'block';
  document.getElementById('delete-chat-btn').onclick = async () => {
    if(confirm(`Delete entire chat for ${trackingId}?`)){
      await deleteDoc(doc(db, "chats", trackingId));
      document.getElementById('chat-header').innerHTML = `<span>Select a chat to start</span><button id="delete-chat-btn" style="display:none;">🗑️ Delete Chat</button>`;
      document.getElementById('admin-messages').innerHTML = '';
      document.getElementById('delete-chat-btn').style.display = 'none';
      currentPackageId = null;
    }
  }
  loadAdminMessages();
  watchCustomerTyping(trackingId); // SHOW "CUSTOMER IS TYPING"
  watchCustomerOnline(trackingId); // SHOW "ONLINE/OFFLINE"
  highlightActive(trackingId);
}

// NO DUPLICATES + SHOWS NEW IDS
function loadClientList() {
  const chatsRef = collection(db, "chats");
  onSnapshot(chatsRef, async (snapshot) => {
    const validChats = [];
    for(const docSnap of snapshot.docs){
      const trackingId = docSnap.id;
      if(trackingId === "admin-status") continue;
      const msgQuery = query(collection(db, "chats", trackingId, "messages"), orderBy("time"));
      const msgSnap = await getDocs(msgQuery);
      if(msgSnap.size > 0){
        validChats.push({id: trackingId, msgs: msgSnap.docs});
      }
    }
    renderClientList(validChats);
  });
}

function renderClientList(chats) {
  const listDiv = document.getElementById('client-list');
  listDiv.innerHTML = '';

  if(chats.length === 0) {
    listDiv.innerHTML = '<p style="color:#999;">No chats yet</p>';
    return;
  }

  chats.forEach(chat => {
    const trackingId = chat.id;
    const msgSnap = chat.msgs;
    const lastMsg = msgSnap[msgSnap.length - 1]?.data();

    if(lastMessageCount[trackingId]!== undefined && msgSnap.length > lastMessageCount[trackingId] && lastMsg?.sender === "customer"){
      ding.play();
    }
    lastMessageCount[trackingId] = msgSnap.length;

    const isUnread = lastMsg && lastMsg.sender === "customer";

    const div = document.createElement('div');
    div.id = `client-${trackingId}`;
    div.style = `padding:12px;margin:5px 0;border:1px solid #ddd;background:${isUnread? '#fff3cd' : 'white'};cursor:pointer;border-radius:8px;border-left:${isUnread? '4px solid #d32f2f' : '1px solid #ddd'}`;
    div.innerHTML = `
      <div style="font-weight:${isUnread? 'bold' : 'normal'};display:flex;justify-content:space-between;">
        ${trackingId}
        <span id="list-status-${trackingId}" style="font-size:10px;color:gray;">●</span>
      </div>
      <div style="font-size:12px;color:#666;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
        ${lastMsg? `${lastMsg.sender}: ${lastMsg.text}` : 'Chat started'}
      </div>
    `;
    div.onclick = () => openChat(trackingId);
    listDiv.appendChild(div);

    watchCustomerOnline(trackingId); // UPDATE ONLINE DOT IN LIST TOO
  });
}

function loadAdminMessages() {
  if(unsubscribeMessages) unsubscribeMessages();
  const q = query(collection(db, "chats", currentPackageId, "messages"), orderBy("time"));
  unsubscribeMessages = onSnapshot(q, (snapshot) => {
    const box = document.getElementById('admin-messages');
    box.innerHTML = '';
    snapshot.forEach(doc => {
      const d = doc.data();
      const align = d.sender === 'admin'? 'right' : 'left';
      const color = d.sender === 'admin'? '#d32f2f' : '#e0e0e0';
      const textColor = d.sender === 'admin'? 'white' : 'black';
      let content = d.text;
      if(d.fileUrl) content += `<br><a href="${d.fileUrl}" target="_blank" style="color:blue;text-decoration:underline;">View File</a>`;
      box.innerHTML += `<div style="text-align:${align};margin:8px 0;"><span style="background:${color};color:${textColor};padding:10px 15px;border-radius:18px;display:inline-block;max-width:70%;"><b>${d.sender}:</b> ${content}</span></div>`;
    });
    box.scrollTop = box.scrollHeight;
  });
}

// SHOW "CUSTOMER IS TYPING..."
function watchCustomerTyping(trackingId){
  onSnapshot(doc(db, "chats", trackingId, "typing", "customer"), (snap)=>{
    const typingEl = document.getElementById('typing-indicator');
    if(snap.exists() && snap.data().typing){
      typingEl.innerText = `${trackingId} is typing...`;
    } else {
      typingEl.innerText = '';
    }
  });
}

// SHOW "ONLINE/OFFLINE" IN HEADER + LIST
function watchCustomerOnline(trackingId){
  onSnapshot(doc(db, "chats", trackingId, "status", "customer"), (snap)=>{
    const headerEl = document.getElementById(`online-status-${trackingId}`);
    const listEl = document.getElementById(`list-status-${trackingId}`);

    let text = "● Offline", color = "gray";
    if(snap.exists() && snap.data().online){
      text = "● Online"; color = "green";
    }

    if(headerEl){ headerEl.innerText = text; headerEl.style.color = color; }
    if(listEl){ listEl.innerText = "●"; listEl.style.color = color; }
  });
}

function highlightActive(id) {
  document.querySelectorAll('#client-list > div').forEach(el => {
    el.style.background = el.style.background.includes('fff3cd')? '#fff3cd' : 'white';
    el.style.border = '1px solid #ddd';
  });
  const active = document.getElementById(`client-${id}`);
  if(active) { active.style.background = '#ffebee'; active.style.border = '2px solid #d32f2f'; }
}
