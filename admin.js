(function () {
  const STORAGE = window.ekdStorage;
  const loginForm = document.getElementById('loginForm');
  const loginBox = document.getElementById('loginBox');
  const dashboard = document.getElementById('dash');
  const shipmentForm = document.getElementById('shipmentForm');
  const contentForm = document.getElementById('contentForm');
  const shipList = document.getElementById('shipList');
  const chatList = document.getElementById('chatList');
  const quoteList = document.getElementById('quoteList');
  const chatPanel = document.getElementById('chatPanel');
  const chatMessages = document.getElementById('chatMessages');
  const shipmentSearch = document.getElementById('shipmentSearch');
  const shipmentFilter = document.getElementById('shipmentFilter');
  const adminImageInput = document.getElementById('adminImageInput');
  const adminImagePreview = document.getElementById('adminImagePreview');
  let selectedAdminImage = null;
  let currentChatId = null;
  let firebaseAuth = null;
  let firebaseSignIn = null;
  let firebaseSignOut = null;
  let firebaseAuthState = null;
  let firebaseGetDoc = null;
  let firebaseDoc = null;
  let firebaseDb = null;
  let trackingActivity = [];
  const notifiedChatMessages = new Set();

  function getContentCurrency() {
    return (STORAGE.getContent().currency || 'USD');
  }

  async function loadFirebaseAuth() {
    if (firebaseAuth) return true;
    try {
      const firebase = await import('./firebase.js');
      firebaseAuth = firebase.auth;
      firebaseSignIn = firebase.signInWithEmailAndPassword;
      firebaseSignOut = firebase.signOut;
      firebaseAuthState = firebase.onAuthStateChanged;
      firebaseGetDoc = firebase.getDoc;
      firebaseDoc = firebase.doc;
      firebaseDb = firebase.db;
      return true;
    } catch (error) {
      document.getElementById('loginError').textContent = 'Firebase authentication is unavailable.';
      return false;
    }
  }

  async function isCurrentUserAdmin(user) {
    if (!user || !firebaseGetDoc || !firebaseDoc || !firebaseDb) return false;
    try {
      const snapshot = await firebaseGetDoc(firebaseDoc(firebaseDb, 'users', user.uid));
      return snapshot.exists() && snapshot.data().role === 'admin';
    } catch (error) {
      console.error('Unable to verify the admin role:', error);
      document.getElementById('loginError').textContent =
        'Could not verify admin access. Check Firestore rules and the users/<UID>/role document.';
      return false;
    }
  }

  function showAdminDashboard() {
    loginBox.classList.add('hidden');
    dashboard.classList.remove('hidden');
    activateAdminTab(document.querySelector('.admin-tab-link.active')?.dataset.adminTab || 'overview');
    renderSummary();
    renderShipments();
    renderChats();
    renderQuotes();
    fillContentForm();
    registerAdminServiceWorker();
    const chatMatch = window.location.hash.match(/^#chat=([^&]+)/);
    if (chatMatch) {
      openChatForShipment(decodeURIComponent(chatMatch[1]));
    }
  }

  async function registerAdminServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    try {
      await navigator.serviceWorker.register('./sw.js');
    } catch (error) {
      console.warn('Admin notification service worker unavailable.', error);
    }
  }

  function renderTrackingActivity(activity) {
    if (activity) {
      trackingActivity = [activity, ...trackingActivity]
        .filter((item, index, items) => items.findIndex((other) => other.id === item.id) === index)
        .slice(0, 20);
    }

    const list = document.getElementById('trackingActivityList');
    if (!list) return;
    if (!trackingActivity.length) {
      list.innerHTML = '<p class="muted">No tracking activity yet.</p>';
      return;
    }
    list.innerHTML = trackingActivity.map((item) => `
      <div class="tracking-activity-item">
        <strong>${item.trackingId || 'Shipment'}</strong>
        <span>Client checked tracking</span>
        <small>${item.createdAt ? new Date(item.createdAt).toLocaleString() : 'Just now'}</small>
      </div>
    `).join('');
  }

  async function enableAdminNotifications() {
    if (!('Notification' in window)) {
      alert('Browser notifications are not supported on this device.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      document.getElementById('enableNotificationsBtn').textContent = 'Notifications enabled';
      document.getElementById('enableNotificationsBtn').disabled = true;
      await registerAdminServiceWorker();
    }
  }

  async function showAdminNotification(title, body, url) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, {
        body,
        icon: './EKD/LOGO6.jpeg',
        badge: './EKD/LOGO6.jpeg',
        data: { url: url || './admin.html' },
        tag: url || title,
        renotify: true
      });
    } catch (error) {
      new Notification(title, { body, data: { url } });
    }
  }

  function activateAdminTab(tabName) {
    document.querySelectorAll('[data-admin-panel]').forEach((panel) => {
      panel.classList.toggle('active', panel.dataset.adminPanel === tabName);
    });
    document.querySelectorAll('[data-admin-tab]').forEach((tab) => {
      const active = tab.dataset.adminTab === tabName;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function openChatFromTrackingId() {
    const id = document.getElementById('chatTrackingId').value.trim().toUpperCase();
    if (!id) {
      alert('Enter the client tracking ID.');
      document.getElementById('chatTrackingId').focus();
      return;
    }
    const shipment = STORAGE.getShipments().find((item) => item.trackingId.toUpperCase() === id);
    if (!shipment) {
      alert('No shipment was found with that tracking ID.');
      document.getElementById('chatTrackingId').focus();
      return;
    }
    openChatForShipment(shipment.trackingId);
  }

  function closeChatPanel() {
    currentChatId = null;
    chatPanel.classList.add('hidden');
    document.body.classList.remove('chat-view-open');
    document.getElementById('customerChats').classList.remove('chat-conversation-open');
    document.getElementById('chatTrackingId').value = '';
    document.getElementById('adminMsg').value = '';
  }

  function renderSummary() {
    const shipments = STORAGE.getShipments();
    const chats = STORAGE.getChats();
    const total = shipments.length;
    const active = shipments.filter((shipment) => shipment.status !== 'Delivered').length;
    const delivered = shipments.filter((shipment) => shipment.status === 'Delivered').length;

    let unread = 0;
    Object.values(chats).forEach((chat) => {
      (chat.messages || []).forEach((message) => {
        if (message.sender === 'customer' && !message.read) unread += 1;
      });
    });

    document.getElementById('totalShipments').textContent = total;
    document.getElementById('activeShipments').textContent = active;
    document.getElementById('deliveredShipments').textContent = delivered;
    document.getElementById('unreadMessages').textContent = unread;
  }

  function renderQuotes() {
    const quotes = STORAGE.getQuotes();
    if (!quotes.length) {
      quoteList.innerHTML = '<div class="quote-item"><p>No quotes submitted yet.</p></div>';
      return;
    }

    quoteList.innerHTML = quotes.map((quote) => `
      <div class="quote-item">
        <strong>${quote.name}</strong>
        <p>${quote.origin} → ${quote.destination}</p>
        <p>${quote.description}</p>
        <small>${new Date(quote.createdAt).toLocaleString()}</small>
      </div>
    `).join('');
  }

  function renderShipments() {
    const shipments = STORAGE.getShipments();
    const query = shipmentSearch.value.trim().toLowerCase();
    const status = shipmentFilter.value;

    const filtered = shipments.filter((shipment) => {
      const matchesQuery = !query || shipment.trackingId.toLowerCase().includes(query) || shipment.customerName.toLowerCase().includes(query);
      const matchesStatus = status === 'all' || shipment.status === status;
      return matchesQuery && matchesStatus;
    });

    if (!filtered.length) {
      shipList.innerHTML = '<div class="shipment-card"><p>No shipments match your search.</p></div>';
      return;
    }

    shipList.innerHTML = filtered.map((shipment) => `
      <div class="shipment-card">
        <div class="shipment-actions">
          <strong>${shipment.trackingId}</strong>
          <span class="status-pill">${shipment.status}</span>
        </div>
        <p>${shipment.customerName} • ${shipment.destination}</p>
        <p>Current location: ${shipment.currentLocation || shipment.origin}</p>
        ${shipment.packageIssueStatus && shipment.packageIssueStatus !== 'None'
          ? `<p class="admin-issue-summary">Package issue: <strong>${shipment.packageIssueStatus}</strong> — ${shipment.packageIssueDetails || 'Attention required'}</p>`
          : ''}
        <p>Client PIN: <strong>${shipment.pin || 'Not set'}</strong> • Progress: ${Math.max(0, Math.min(100, Number(shipment.progress || 0)))}%</p>
        <div class="shipment-actions">
          <button class="btn-light small-btn" data-action="edit" data-id="${shipment.trackingId}">Edit</button>
          <button class="btn-gold small-btn" data-action="update" data-id="${shipment.trackingId}">Update status</button>
          <button class="btn-light small-btn" data-action="delete" data-id="${shipment.trackingId}">Delete</button>
        </div>
      </div>
    `).join('');
  }

  function renderChats() {
    const chats = STORAGE.getChats();
    const entries = Object.keys(chats).sort((a, b) => {
      const unreadA = (chats[a].messages || []).filter((message) => message.sender === 'customer' && !message.read).length;
      const unreadB = (chats[b].messages || []).filter((message) => message.sender === 'customer' && !message.read).length;
      return unreadB - unreadA;
    });

    if (!entries.length) {
      chatList.innerHTML = '<div class="chat-summary"><p>No customer conversations yet.</p></div>';
      return;
    }

    chatList.innerHTML = entries.map((id) => {
      const chat = chats[id];
      const unread = (chat.messages || []).filter((message) => message.sender === 'customer' && !message.read).length;
      return `
        <button type="button" class="chat-summary chat-summary-button${unread ? ' has-unread' : ''}" data-action="chat" data-id="${id}">
          <div class="shipment-actions">
            <strong>${id}</strong>
            <span class="status-pill${unread ? ' unread-pill' : ''}">${unread ? unread + ' unread' : 'No unread'}</span>
          </div>
          <p>${(chat.messages || []).slice(-1)[0]?.text || ((chat.messages || []).slice(-1)[0]?.image ? 'Image attachment' : 'No messages yet.')}</p>
          <span class="btn-light small-btn chat-open-button">Open chat</span>
        </button>
      `;
    }).join('');
  }

  function fillContentForm() {
    const content = STORAGE.getContent();
    document.getElementById('contentHeadline').value = content.headline || '';
    document.getElementById('contentPhone').value = content.phone || '';
    document.getElementById('contentEmail').value = content.email || '';
    document.getElementById('contentAddress').value = content.address || '';
    document.getElementById('contentCurrency').value = content.currency || 'USD';
    document.getElementById('contentAbout').value = content.aboutText || '';
    document.getElementById('contentFooter').value = content.footerText || '';
  }

  function populateShipmentForm(shipment) {
    document.getElementById('editingShipmentId').value = shipment.trackingId;
    document.getElementById('shipmentFormTitle').textContent = 'Edit shipment: ' + shipment.trackingId;
    document.getElementById('saveShipmentBtn').textContent = 'Save updates';
    document.getElementById('trackingIdDisplay').value = shipment.trackingId;
    document.getElementById('shipmentPin').value = shipment.pin || STORAGE.generatePin();
    document.getElementById('customerName').value = shipment.customerName || '';
    document.getElementById('customerEmail').value = shipment.customerEmail || '';
    document.getElementById('customerPhone').value = shipment.customerPhone || '';
    document.getElementById('shippingFee').value = shipment.shippingFee || 0;
    document.getElementById('shippingCurrency').value = shipment.shippingCurrency || getContentCurrency();
    document.getElementById('amountPaidCurrency').value = shipment.amountPaidCurrency || getContentCurrency();
    document.getElementById('origin').value = shipment.origin || '';
    document.getElementById('destination').value = shipment.destination || '';
    document.getElementById('currentLocation').value = shipment.currentLocation || '';
    document.getElementById('estimatedDelivery').value = shipment.estimatedDelivery || '';
    document.getElementById('packageIssueStatus').value = shipment.packageIssueStatus || 'None';
    document.getElementById('packageIssueDetails').value = shipment.packageIssueDetails || '';
    document.getElementById('weight').value = shipment.weight || '';
    document.getElementById('dimensions').value = shipment.dimensions || '';
    document.getElementById('amountPaid').value = shipment.amountPaid || 0;
    document.getElementById('paymentStatus').value = shipment.paymentStatus || 'Pending';
    document.getElementById('packageDescription').value = shipment.packageDescription || '';
    const statusAliases = { 'In transit': 'In Transit', 'Out for delivery': 'Out for Delivery' };
    document.getElementById('status').value = statusAliases[shipment.status] || shipment.status || 'Shipment created';
    const progress = Math.max(0, Math.min(100, Number(shipment.progress || 10)));
    document.getElementById('shipmentProgress').value = progress;
    document.getElementById('shipmentProgressValue').textContent = progress + '%';
  }

  function resetShipmentForm() {
    shipmentForm.reset();
    document.getElementById('shipmentFormTitle').textContent = 'Create shipment';
    document.getElementById('saveShipmentBtn').textContent = 'Save shipment';
    document.getElementById('editingShipmentId').value = '';
    document.getElementById('trackingIdDisplay').value = '';
    document.getElementById('shipmentPin').value = STORAGE.generatePin();
    document.getElementById('paymentStatus').value = 'Pending';
    document.getElementById('shippingCurrency').value = getContentCurrency();
    document.getElementById('amountPaidCurrency').value = getContentCurrency();
    document.getElementById('packageIssueStatus').value = 'None';
    document.getElementById('packageIssueDetails').value = '';
    document.getElementById('status').value = 'Shipment created';
    document.getElementById('shipmentProgress').value = 10;
    document.getElementById('shipmentProgressValue').textContent = '10%';
  }

  function renderChatPanel(id) {
    const chats = STORAGE.getChats();
    const chat = chats[id] || { messages: [], presence: {}, typing: {} };
    const messages = chat.messages || [];
    currentChatId = id;
    document.getElementById('chatTitle').textContent = 'Chat: ' + id;
    const customerPresence = chat.presence && chat.presence.customer;
    const customerOnline = customerPresence && Date.now() - customerPresence.lastSeen < 15000;
    document.getElementById('adminPresenceDot').classList.toggle('online', customerOnline);
    document.getElementById('adminPresenceDot').classList.toggle('offline', !customerOnline);
    document.getElementById('adminPresenceText').textContent = customerOnline ? 'Customer is online' : 'Customer is offline';
    document.getElementById('adminTypingText').textContent = chat.typing && chat.typing.customer ? 'Typing...' : '';
    const unread = messages.filter((message) => message.sender === 'customer' && !message.read).length;
    const adminUnreadBadge = document.getElementById('adminUnreadBadge');
    adminUnreadBadge.textContent = unread + (unread === 1 ? ' unread message' : ' unread messages');
    adminUnreadBadge.classList.toggle('hidden', unread === 0);
    chatMessages.innerHTML = messages.map((message, index) => `
      <div class="chat-message ${message.sender === 'customer' ? 'customer' : 'admin'}">
        ${message.image ? `<img class="chat-image" src="${message.image}" alt="Image sent in chat">` : ''}
        ${message.text ? `<div>${message.text.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]))}</div>` : ''}
        <small>${new Date(message.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}<span class="message-status">${message.sender === 'admin' ? ' ✓✓' : ''}</span></small>
        <button type="button" class="delete-message-btn" data-delete-message-index="${index}" aria-label="Delete message">Delete</button>
      </div>
    `).join('');
    chatMessages.scrollTop = chatMessages.scrollHeight;
    chatPanel.classList.remove('hidden');

    const unreadMessages = messages.some((message) => message.sender === 'customer' && !message.read);
    if (unreadMessages) {
      chat.messages = messages.map((message) => (
        message.sender === 'customer' ? { ...message, read: true } : message
      ));
      STORAGE.saveChats(chats);
    }
    renderSummary();
  }

  function openChatForShipment(id) {
    if (!id) {
      document.getElementById('chatTrackingId').focus();
      return;
    }
    const normalizedId = String(id).trim();
    if (!normalizedId) {
      document.getElementById('chatTrackingId').focus();
      return;
    }
    const chats = STORAGE.getChats();
    if (!chats[normalizedId]) {
      chats[normalizedId] = { messages: [], read: false };
      STORAGE.saveChats(chats);
    }
    activateAdminTab('chats');
    document.getElementById('customerChats').classList.add('chat-conversation-open');
    chatPanel.classList.remove('hidden');
    renderChatPanel(normalizedId);
    document.getElementById('customerChats').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => chatMessages.scrollTop = chatMessages.scrollHeight, 0);
  }
  window.openAdminChat = openChatForShipment;

  async function saveShipment(event) {
    event.preventDefault();
    const shipments = STORAGE.getShipments();
    const id = document.getElementById('editingShipmentId').value;
    const currentStatus = document.getElementById('status').value;
    const currentLocation = document.getElementById('currentLocation').value || document.getElementById('origin').value;
    const note = document.getElementById('trackingHistoryText').value.trim();
    const packageIssueStatus = document.getElementById('packageIssueStatus').value;
    const packageIssueDetails = document.getElementById('packageIssueDetails').value.trim();
    const pin = document.getElementById('shipmentPin').value.trim();

    if (!/^\d{4}$/.test(pin)) {
      alert('The client PIN must contain exactly 4 digits.');
      document.getElementById('shipmentPin').focus();
      return;
    }

    const payload = {
      trackingId: id || STORAGE.generateTrackingId(),
      pin,
      customerName: document.getElementById('customerName').value,
      customerEmail: document.getElementById('customerEmail').value,
      customerPhone: document.getElementById('customerPhone').value,
      origin: document.getElementById('origin').value,
      destination: document.getElementById('destination').value,
      currentLocation,
      packageIssueStatus,
      packageIssueDetails: packageIssueStatus === 'None' ? '' : packageIssueDetails,
      packageDescription: document.getElementById('packageDescription').value,
      weight: document.getElementById('weight').value,
      dimensions: document.getElementById('dimensions').value,
      shippingFee: Number(document.getElementById('shippingFee').value || 0),
      shippingCurrency: document.getElementById('shippingCurrency').value,
      amountPaid: Number(document.getElementById('amountPaid').value || 0),
      amountPaidCurrency: document.getElementById('amountPaidCurrency').value,
      paymentStatus: document.getElementById('paymentStatus').value,
      status: currentStatus,
      progress: Math.max(0, Math.min(100, Number(document.getElementById('shipmentProgress').value || 0))),
      estimatedDelivery: document.getElementById('estimatedDelivery').value,
      createdAt: id ? (shipments.find((item) => item.trackingId === id)?.createdAt || new Date().toISOString()) : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      trackingHistory: id ? (shipments.find((item) => item.trackingId === id)?.trackingHistory || []) : []
    };

    if (note) {
      payload.trackingHistory.push({
        date: new Date().toLocaleDateString('en-GB'),
        description: currentStatus,
        location: currentLocation,
        note: note
      });
    }
    if (packageIssueStatus !== 'None') {
      payload.trackingHistory.push({
        date: new Date().toLocaleDateString('en-GB'),
        description: 'Package issue: ' + packageIssueStatus,
        location: currentLocation,
        note: packageIssueDetails || 'The package requires attention.'
      });
    } else if (!payload.trackingHistory.length) {
      payload.trackingHistory.push({
        date: new Date().toLocaleDateString('en-GB'),
        description: currentStatus,
        location: currentLocation,
        note: 'Shipment status updated.'
      });
    }

    const index = shipments.findIndex((item) => item.trackingId === payload.trackingId);
    if (index >= 0) {
      shipments[index] = { ...shipments[index], ...payload };
    } else {
      shipments.push(payload);
      const chats = STORAGE.getChats();
      chats[payload.trackingId] = { messages: [], read: false };
      STORAGE.saveChats(chats);
    }

    STORAGE.saveShipments(shipments);
    renderSummary();
    renderShipments();
    renderChats();
    let shipmentSavedToCloud = false;
    try {
      await STORAGE.saveShipmentToFirebase(payload);
      shipmentSavedToCloud = true;
      document.getElementById('saveShipmentBtn').textContent =
        id ? 'Saved to cloud - save updates' : 'Saved to cloud';
    } catch (error) {
      document.getElementById('saveShipmentBtn').textContent = 'Save FAILED';
      alert(error.message || 'Shipment could not be saved to D1.');
    }
    if (id) {
      document.getElementById('shipmentFormTitle').textContent = 'Edit shipment: ' + payload.trackingId;
      setTimeout(() => {
        document.getElementById('saveShipmentBtn').textContent = 'Save updates';
      }, 1500);
      document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (shipmentSavedToCloud) {
      resetShipmentForm();
    }
  }

  async function handleShipListClick(event) {
    const target = event.target.closest('button');
    if (!target) return;

    const id = target.getAttribute('data-id');
    const action = target.getAttribute('data-action');
    const shipments = STORAGE.getShipments();

    if (action === 'edit') {
      const shipment = shipments.find((item) => item.trackingId === id);
      if (shipment) {
        populateShipmentForm(shipment);
        activateAdminTab('shipments');
        document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('customerName').focus();
      }
    }

    if (action === 'delete') {
      if (!confirm('Delete this shipment?')) return;
      const filtered = shipments.filter((item) => item.trackingId !== id);
      STORAGE.saveShipments(filtered);
      const chats = STORAGE.getChats();
      delete chats[id];
      STORAGE.saveChats(chats);
      renderSummary();
      renderShipments();
      renderChats();
      try {
        await STORAGE.deleteShipmentFromFirebase(id);
      } catch (error) {
        alert(error.message || 'Shipment could not be deleted from Firestore.');
      }
    }

    if (action === 'update') {
      const shipment = shipments.find((item) => item.trackingId === id);
      if (shipment) {
        populateShipmentForm(shipment);
        activateAdminTab('shipments');
        document.getElementById('shipmentManagement').scrollIntoView({ behavior: 'smooth', block: 'start' });
        document.getElementById('status').focus();
      }
      return;
    }
  }

  function handleChatListClick(event) {
    const chatCard = event.target.closest('button[data-action="chat"]');
    if (!chatCard) return;
    event.preventDefault();
    event.stopPropagation();
    const id = chatCard.getAttribute('data-id');
    if (id) openChatForShipment(id);
  }

  async function handleReply() {
    if (!currentChatId) return;
    const message = document.getElementById('adminMsg').value.trim();
    if (!message && !selectedAdminImage) return;
    const chats = STORAGE.getChats();
    const chat = chats[currentChatId] || { messages: [] };
    chat.messages.push({ sender: 'admin', text: message, image: selectedAdminImage, time: new Date().toISOString(), read: true });
    chat.typing = { ...(chat.typing || {}), admin: false };
    chats[currentChatId] = chat;
    STORAGE.saveChats(chats);
    try {
      await STORAGE.saveChatToFirebase(currentChatId, chat);
    } catch (error) {
      alert(error.message || 'Chat message could not be saved to Firestore.');
    }
    document.getElementById('adminMsg').value = '';
    selectedAdminImage = null;
    adminImageInput.value = '';
    adminImagePreview.innerHTML = '';
    adminImagePreview.classList.add('hidden');
    renderChatPanel(currentChatId);
    renderSummary();
    renderChats();
  }

  function handleDeleteChat() {
    if (!currentChatId) return;
    if (!confirm('Delete this conversation?')) return;
    const deletedId = currentChatId;
    if (STORAGE.permanentlyDeleteChat) {
      STORAGE.permanentlyDeleteChat(deletedId);
    } else {
      const chats = STORAGE.getChats();
      delete chats[deletedId];
      STORAGE.saveChats(chats);
    }
    closeChatPanel();
    renderChats();
    renderSummary();
  }

  function handleDeleteMessage(event) {
    const button = event.target.closest('[data-delete-message-index]');
    if (!button || !currentChatId) return;
    const index = Number(button.dataset.deleteMessageIndex);
    if (!Number.isInteger(index)) return;
    if (!confirm('Delete this message?')) return;

    const chats = STORAGE.getChats();
    const chat = chats[currentChatId];
    if (!chat || !Array.isArray(chat.messages) || !chat.messages[index]) return;
    const deletedId = currentChatId;
    if (STORAGE.permanentlyDeleteChatMessage) {
      STORAGE.permanentlyDeleteChatMessage(deletedId, index);
    } else {
      chat.messages.splice(index, 1);
      chats[deletedId] = chat;
      STORAGE.saveChats(chats);
    }
    renderChatPanel(currentChatId);
    renderChats();
  }

  async function saveWebsiteContent(event) {
    event.preventDefault();
    const saveButton = document.getElementById('saveWebsiteBtn');
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    saveButton.textContent = 'Saving...';
    const content = STORAGE.getContent();
    content.headline = document.getElementById('contentHeadline').value.trim();
    content.phone = document.getElementById('contentPhone').value.trim();
    content.email = document.getElementById('contentEmail').value.trim();
    content.address = document.getElementById('contentAddress').value.trim();
    content.currency = document.getElementById('contentCurrency').value;
    content.aboutText = document.getElementById('contentAbout').value.trim();
    content.footerText = document.getElementById('contentFooter').value.trim();
    STORAGE.setContent(content, false);
    try {
      await STORAGE.saveWebsiteContentToFirebase(content);
      saveButton.textContent = 'Saved and published';
      setTimeout(() => {
        saveButton.textContent = 'Save website content';
      }, 3000);
    } catch (error) {
      saveButton.textContent = 'Save failed';
      document.getElementById('loginError')?.replaceChildren();
      alert(error.message || 'The homepage update could not be published. Check your Firebase login and Firestore rules.');
      setTimeout(() => {
        saveButton.textContent = 'Save website content';
      }, 3000);
    } finally {
      saveButton.disabled = false;
    }
  }

  document.getElementById('logoutBtn').addEventListener('click', () => {
    if (firebaseAuth && firebaseSignOut) {
      firebaseSignOut(firebaseAuth).finally(() => {
        if (STORAGE.disableFirebaseSync) STORAGE.disableFirebaseSync();
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
      });
    } else {
      if (STORAGE.disableFirebaseSync) STORAGE.disableFirebaseSync();
      loginBox.classList.remove('hidden');
      dashboard.classList.add('hidden');
    }
  });

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('pass').value.trim();
    const submitButton = document.getElementById('loginSubmitBtn');
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    submitButton.textContent = 'Signing in...';
    const authReady = await loadFirebaseAuth();

    if (!authReady) {
      document.getElementById('loginError').textContent = 'Use a Firebase Authentication admin account to continue.';
      submitButton.disabled = false;
      submitButton.textContent = 'Login';
      return;
    }

    try {
      const result = await firebaseSignIn(firebaseAuth, email, password);
      if (!(await isCurrentUserAdmin(result.user))) {
        await firebaseSignOut(firebaseAuth);
        document.getElementById('loginError').textContent =
          'This account is not an admin. Create users/<UID> with role "admin" in Firestore.';
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
        return;
      }
      document.getElementById('loginError').textContent = '';
      showAdminDashboard();
      STORAGE.enableFirebaseSync();
    } catch (error) {
      const code = error && error.code ? error.code : '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        document.getElementById('loginError').textContent = 'Invalid Firebase admin email or password.';
      } else if (code === 'auth/too-many-requests') {
        document.getElementById('loginError').textContent = 'Too many attempts. Wait and try again.';
      } else if (code === 'auth/network-request-failed') {
        document.getElementById('loginError').textContent = 'Network error. Check your internet connection.';
      } else {
        document.getElementById('loginError').textContent =
          'Login failed: ' + (error && error.message ? error.message : 'Unknown Firebase error');
      }
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Login';
    }
  });

  document.getElementById('adminMenuToggle').addEventListener('click', () => {
    const nav = document.getElementById('adminNav');
    const expanded = nav.classList.toggle('is-open');
    document.getElementById('adminMenuToggle').setAttribute('aria-expanded', String(expanded));
  });

  document.getElementById('adminNav').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-admin-tab]');
    if (tab) {
      activateAdminTab(tab.dataset.adminTab);
      document.getElementById('adminNav').classList.remove('is-open');
      document.getElementById('adminMenuToggle').setAttribute('aria-expanded', 'false');
    }
  });

  shipmentSearch.addEventListener('input', renderShipments);
  shipmentFilter.addEventListener('change', renderShipments);
  document.getElementById('shipmentProgress').addEventListener('input', (event) => {
    document.getElementById('shipmentProgressValue').textContent = event.target.value + '%';
  });
  document.getElementById('status').addEventListener('change', (event) => {
    const progressByStatus = {
      'Shipment created': 10,
      'Picked up': 25,
      'At transit hub': 40,
      'In Transit': 60,
      'Out for Delivery': 85,
      'Delivered': 100
    };
    const progress = progressByStatus[event.target.value] || 10;
    document.getElementById('shipmentProgress').value = progress;
    document.getElementById('shipmentProgressValue').textContent = progress + '%';
  });
  document.getElementById('resetShipmentForm').addEventListener('click', resetShipmentForm);
  shipList.addEventListener('click', handleShipListClick);
  chatList.addEventListener('click', handleChatListClick);
  document.getElementById('replyBtn').addEventListener('click', handleReply);
  chatMessages.addEventListener('click', handleDeleteMessage);
  document.getElementById('enableNotificationsBtn').addEventListener('click', enableAdminNotifications);
  document.getElementById('adminMsg').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleReply();
    }
  });
  document.getElementById('adminMsg').addEventListener('input', () => {
    if (!currentChatId) return;
    const chats = STORAGE.getChats();
    chats[currentChatId].typing = { ...(chats[currentChatId].typing || {}), admin: Boolean(document.getElementById('adminMsg').value.trim()) };
    STORAGE.saveChats(chats);
  });
  adminImageInput.addEventListener('change', () => {
    const file = adminImageInput.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose an image smaller than 2 MB.');
      adminImageInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      selectedAdminImage = reader.result;
      adminImagePreview.innerHTML = `<img src="${selectedAdminImage}" alt="Selected image"><button type="button" class="btn-light small-btn">Remove</button>`;
      adminImagePreview.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });
  adminImagePreview.addEventListener('click', () => {
    selectedAdminImage = null;
    adminImageInput.value = '';
    adminImagePreview.innerHTML = '';
    adminImagePreview.classList.add('hidden');
  });
  document.getElementById('deleteChatBtn').addEventListener('click', handleDeleteChat);
  document.getElementById('backFromChatBtn').addEventListener('click', closeChatPanel);
  document.getElementById('openChatByTrackingId').addEventListener('click', openChatFromTrackingId);
  document.getElementById('chatTrackingId').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      openChatFromTrackingId();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !chatPanel.classList.contains('hidden')) {
      closeChatPanel();
    }
  });
  window.addEventListener('ekd-tracking-view', (event) => {
    const activity = event.detail;
    renderTrackingActivity(activity);
    if (activity.notify && 'Notification' in window && Notification.permission === 'granted') {
      showAdminNotification(
        'Shipment tracking opened',
        (activity.trackingId || 'A client') + ' checked the tracking portal.',
        './admin.html'
      );
    }
  });
  window.addEventListener('hashchange', () => {
    const chatMatch = window.location.hash.match(/^#chat=([^&]+)/);
    if (chatMatch) {
      activateAdminTab('chats');
      openChatForShipment(decodeURIComponent(chatMatch[1]));
    }
  });
  shipmentForm.addEventListener('submit', saveShipment);
  contentForm.addEventListener('submit', saveWebsiteContent);
  resetShipmentForm();
  window.addEventListener('storage', () => {
    renderSummary();
    renderChats();
    const chats = STORAGE.getChats();
    Object.entries(chats).forEach(([trackingId, chat]) => {
      const unreadMessages = (chat.messages || []).filter((message) =>
        message.sender === 'customer' && !message.read
      );
      unreadMessages.forEach((message) => {
        const messageKey = trackingId + '-' + (message.time || '') + '-' + (message.text || '');
        if (notifiedChatMessages.has(messageKey)) return;
        notifiedChatMessages.add(messageKey);
        showAdminNotification(
          'New customer message',
          trackingId + ': ' + (message.text || 'Sent an image'),
          './admin.html#chat=' + encodeURIComponent(trackingId)
        );
      });
    });
    if (currentChatId && !chatPanel.classList.contains('hidden')) renderChatPanel(currentChatId);
  });
  setInterval(async () => {
    if (!currentChatId) return;
    const chats = STORAGE.getChats();
    chats[currentChatId].presence = chats[currentChatId].presence || {};
    chats[currentChatId].presence.admin = { lastSeen: Date.now() };
    STORAGE.saveChats(chats);
    if (STORAGE.saveChatToFirebase) {
      STORAGE.saveChatToFirebase(currentChatId, chats[currentChatId]).catch(() => {});
    }
    const customerPresence = chats[currentChatId].presence?.customer;
    const customerOnline = customerPresence && Date.now() - customerPresence.lastSeen < 15000;
    document.getElementById('adminPresenceDot').classList.toggle('online', customerOnline);
    document.getElementById('adminPresenceDot').classList.toggle('offline', !customerOnline);
    document.getElementById('adminPresenceText').textContent =
      customerOnline ? 'Customer is online' : 'Customer is offline';
  }, 15000);

  loadFirebaseAuth().then(() => {
    firebaseAuthState(firebaseAuth, async (user) => {
      if (!user) {
        if (STORAGE.disableFirebaseSync) STORAGE.disableFirebaseSync();
        loginBox.classList.remove('hidden');
        dashboard.classList.add('hidden');
        return;
      }
      if (await isCurrentUserAdmin(user)) {
        STORAGE.enableFirebaseSync();
        showAdminDashboard();
      } else {
        await firebaseSignOut(firebaseAuth);
        document.getElementById('loginError').textContent =
          'This account is not an admin. Create users/<UID> with role "admin" in Firestore.';
      }
    });
  });
})();
