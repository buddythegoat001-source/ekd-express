const isLocalHost = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
window.EKD_API_BASE = isLocalHost
  ? 'https://ekd-api.buddythegoat001.workers.dev'
  : '';
