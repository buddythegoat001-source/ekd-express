(function () {
  const trackID = document.getElementById('trackID');
  const trackPIN = document.getElementById('trackPIN');
  const error = document.getElementById('error');
  const resultBox = document.getElementById('resultBox');
  const progressFill = document.getElementById('progressFill');
  const progressText = document.getElementById('progressText');
  const timeline = document.getElementById('timeline');
  const chatBtn = document.getElementById('chatBtn');

  function formatCurrency(value, currencyOverride) {
    const currency = currencyOverride || window.currentShipmentCurrency || window.ekdStorage.getContent().currency || 'USD';
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));
  }

  function renderTimeline(history) {
    if (!history || !history.length) {
      timeline.innerHTML = '<div class="timeline-item"><strong>No tracking updates yet.</strong></div>';
      return;
    }

    timeline.innerHTML = history.map((entry) => `
      <div class="timeline-item">
        <strong>${entry.description}</strong>
        <p>${entry.location}</p>
        <p>${entry.date}${entry.note ? ' • ' + entry.note : ''}</p>
      </div>
    `).join('');
  }

  function renderShipment(shipment) {
    if (!shipment) {
      error.textContent = 'Invalid tracking ID or PIN.';
      return;
    }

    resultBox.classList.remove('hidden');
    window.currentShipmentCurrency = shipment.shippingCurrency || window.ekdStorage.getContent().currency || 'USD';
    document.getElementById('trackingIdValue').textContent = shipment.trackingId;
    const statusAliases = { 'In Transit': 'In transit', 'Out for Delivery': 'Out for delivery' };
    const normalizedStatus = statusAliases[shipment.status] || shipment.status;
    document.getElementById('statusPill').textContent = normalizedStatus;
    document.getElementById('customerName').textContent = shipment.customerName;
    document.getElementById('originText').textContent = shipment.origin;
    document.getElementById('destinationText').textContent = shipment.destination;
    document.getElementById('currentLocationText').textContent = shipment.currentLocation || shipment.origin;
    document.getElementById('packageText').textContent = shipment.packageDescription || 'N/A';
    document.getElementById('etaText').textContent = shipment.estimatedDelivery || 'Pending';
    document.getElementById('paymentText').textContent = shipment.paymentStatus || 'Pending';
    document.getElementById('feeText').textContent = formatCurrency(shipment.shippingFee || 0);
    document.getElementById('amountPaidText').textContent =
      formatCurrency(shipment.amountPaid || 0, shipment.amountPaidCurrency || window.currentShipmentCurrency);

    const issueAlert = document.getElementById('packageIssueAlert');
    const hasIssue = shipment.packageIssueStatus && shipment.packageIssueStatus !== 'None';
    issueAlert.classList.toggle('hidden', !hasIssue);
    if (hasIssue) {
      document.getElementById('packageIssueTitle').textContent =
        'Package update: ' + shipment.packageIssueStatus;
      document.getElementById('packageIssueDetails').textContent =
        (shipment.packageIssueDetails || 'The package requires attention.') +
        ' Current location: ' + (shipment.currentLocation || shipment.origin || 'Pending');
    }

    const progressValue = Math.max(0, Math.min(100, Number(shipment.progress || 0)));
    progressFill.style.width = '0%';
    requestAnimationFrame(() => {
      progressFill.style.width = progressValue + '%';
    });
    progressText.textContent = progressValue + '%';
    document.querySelectorAll('[data-progress-stage]').forEach((stage) => {
      stage.classList.toggle('is-complete', Number(stage.dataset.progressStage) <= progressValue);
      stage.classList.toggle('is-current', stage.textContent.toLowerCase().includes(normalizedStatus.toLowerCase().split(' ')[0]));
    });

    renderTimeline(shipment.trackingHistory || []);
    window.ekdStorage.reportTrackingView(shipment);
    chatBtn.disabled = false;
    chatBtn.setAttribute('data-id', shipment.trackingId);
    chatBtn.setAttribute('data-pin', shipment.pin);
    error.textContent = '';
  }

  async function checkShipment() {
    const id = trackID.value.trim();
    const pin = trackPIN.value.trim();

    if (!id || !pin) {
      error.textContent = 'Please enter both tracking ID and PIN.';
      resultBox.classList.add('hidden');
      return;
    }

    let shipment = null;
    try {
      const result = await window.ekdStorage.apiRequest(
        `/api/shipments/${encodeURIComponent(id)}?pin=${encodeURIComponent(pin)}`
      );
      shipment = result.shipment;
    } catch (apiError) {
      shipment = window.ekdStorage.getShipments().find(
        (item) => item.trackingId === id && item.pin === pin
      );
    }
    if (!shipment) {
      error.textContent = 'Invalid tracking ID or PIN.';
      resultBox.classList.add('hidden');
      return;
    }

    renderShipment(shipment);
  }

  document.getElementById('trackBtn').addEventListener('click', function () {
    const id = trackID.value.trim();
    if (id) window.ekdStorage.enablePublicShipmentSync(id, trackPIN.value);
    checkShipment();
  });
  chatBtn.addEventListener('click', function () {
    const id = chatBtn.getAttribute('data-id');
    const pin = chatBtn.getAttribute('data-pin');
    if (!id || !pin) return;
    window.location.href = 'chat.html?id=' + encodeURIComponent(id) + '&pin=' + encodeURIComponent(pin);
  });

  const params = new URLSearchParams(window.location.search);
  window.addEventListener('storage', () => {
    if (params.get('id')) {
      trackID.value = params.get('id');
      trackPIN.value = params.get('pin') || trackPIN.value;
      checkShipment();
    }
  });

  if (params.get('id')) {
    trackID.value = params.get('id');
    window.ekdStorage.enablePublicShipmentSync(params.get('id'), params.get('pin') || '');
    trackPIN.value = params.get('pin') || '';
    checkShipment();
  }
})();
