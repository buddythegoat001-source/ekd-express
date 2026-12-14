(function () {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  const pin = params.get('pin');
  const chatMessages = document.getElementById('chatMessages');
  const input = document.getElementById('msgInput');
  const sendBtn = document.getElementById('sendBtn');
  const imageInput = document.getElementById('imageInput');
  const imagePreview = document.getElementById('imagePreview');
  const presenceDot = document.getElementById('presenceDot');
  const presenceText = document.getElementById('presenceText');
  const typingText = document.getElementById('typingText');
  const unreadBadge = document.getElementById('unreadBadge');
  let selectedImage = null;
  let lastMessageCount = 0;
  let hasLoadedMessages = false;

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>'"]/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[character]));
  }

  function getChat() {
    const store = window.ekdStorage.getStore();
    return store.chats[id] || { messages: [], presence: {}, typing: {} };
  }

  function saveChat(chat) {
    const store = window.ekdStorage.getStore();
    chat.accessPin = pin;
    store.chats[id] = chat;
    window.ekdStorage.setStore(store);
    if (typeof window.ekdStorage.savePublicChatToD1 === 'function') {
      window.ekdStorage.savePublicChatToD1(id, chat, pin).catch((error) => {
        console.warn('Chat message could not be saved to D1.', error);
      });
    }
  }

  function renderMessages(messages) {
    let unreadUpdated = false;
    messages.forEach((message) => {
      if (message.sender === 'admin' && !message.read) {
        message.read = true;
        unreadUpdated = true;
      }
    });
    if (unreadUpdated) saveChat(getChat());
    chatMessages.innerHTML = messages.map((message) => `
      <div class="chat-message ${message.sender === 'customer' ? 'customer' : 'admin'}">
        ${message.image ? `<img class="chat-image" src="${message.image}" alt="Image sent in chat">` : ''}
        ${message.text ? `<div>${escapeHtml(message.text)}</div>` : ''}
        <small>${new Date(message.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}<span class="message-status">${message.sender === 'customer' ? ' ✓✓' : ''}</span></small>
      </div>
    `).join('');
    if (hasLoadedMessages && messages.length > lastMessageCount && messages.length && messages[messages.length - 1].sender === 'admin') document.title = 'New message | EKD Courier';
    lastMessageCount = messages.length;
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function renderStatus(chat) {
    const admin = chat.presence && chat.presence.admin;
    const online = admin && Date.now() - admin.lastSeen < 15000;
    presenceDot.classList.toggle('online', online);
    presenceDot.classList.toggle('offline', !online);
    presenceText.textContent = online ? 'EKD is online' : 'EKD is offline';
    typingText.textContent = chat.typing && chat.typing.admin ? 'Typing...' : '';
    const unread = (chat.messages || []).filter((message) => message.sender === 'admin' && !message.read).length;
    unreadBadge.textContent = unread + (unread === 1 ? ' unread message' : ' unread messages');
    unreadBadge.classList.toggle('hidden', unread === 0);
  }

  function loadChat() {
    Promise.all([
      window.ekdStorage.apiRequest(
        `/api/shipments/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`
      ),
      window.ekdStorage.apiRequest(
        `/api/chats/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`
      )
    ]).then(([shipmentResult, chatResult]) => {
      document.getElementById('chatID').textContent = id;
      const chat = chatResult.chat || { messages: [], presence: {}, typing: {} };
      renderMessages(chat.messages || []);
      renderStatus(chat);
      hasLoadedMessages = true;
    }).catch(() => {
      const store = window.ekdStorage.getStore();
      const shipment = store.shipments.find((item) => item.trackingId === id);
      if (!shipment || shipment.pin !== pin) {
        alert('Access denied.');
        window.location.href = 'track.html';
        return;
      }
      document.getElementById('chatID').textContent = id;
      const chat = getChat();
      renderMessages(chat.messages || []);
      renderStatus(chat);
      hasLoadedMessages = true;
    });
  }

  function updatePresence() {
    const chat = getChat();
    chat.presence = chat.presence || {};
    chat.presence.customer = { lastSeen: Date.now() };
    saveChat(chat);
  }

  function setTyping(isTyping) {
    const chat = getChat();
    chat.typing = chat.typing || {};
    chat.typing.customer = isTyping;
    saveChat(chat);
  }

  function sendMessage() {
    if (!id || !pin || (!input.value.trim() && !selectedImage)) return;
    const chat = getChat();
    chat.messages = chat.messages || [];
    chat.messages.push({ sender: 'customer', text: input.value.trim(), image: selectedImage, time: new Date().toISOString(), read: false });
    chat.typing = { ...(chat.typing || {}), customer: false };
    saveChat(chat);
    input.value = '';
    selectedImage = null;
    imagePreview.innerHTML = '';
    imagePreview.classList.add('hidden');
    loadChat();
  }

  imageInput.addEventListener('change', () => {
    const file = imageInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose an image smaller than 2 MB.');
      imageInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      selectedImage = reader.result;
      imagePreview.innerHTML = `<img src="${selectedImage}" alt="Selected image"><button type="button" class="btn-light small-btn">Remove</button>`;
      imagePreview.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });
  imagePreview.addEventListener('click', () => {
    selectedImage = null;
    imageInput.value = '';
    imagePreview.innerHTML = '';
    imagePreview.classList.add('hidden');
  });
  sendBtn.addEventListener('click', sendMessage);
  input.addEventListener('input', () => setTyping(Boolean(input.value.trim())));
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') sendMessage(); });
  window.addEventListener('storage', loadChat);
  window.addEventListener('beforeunload', () => {
    const chat = getChat();
    chat.presence = chat.presence || {};
    chat.presence.customer = { lastSeen: 0 };
    chat.typing = { ...(chat.typing || {}), customer: false };
    saveChat(chat);
  });
  window.ekdStorage.enablePublicChatSync(id);
  setInterval(() => { updatePresence(); loadChat(); }, 15000);
  loadChat();
})();
