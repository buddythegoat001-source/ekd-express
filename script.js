document.addEventListener("DOMContentLoaded", function() {

  // ===== 1. HOMEPAGE FORM REDIRECT =====
  const homeTrackForm = document.getElementById("ekdTrackForm");
  
  if(homeTrackForm && (window.location.pathname.includes("index.html") || window.location.pathname === "/")) {
    homeTrackForm.addEventListener("submit", function(e) {
      e.preventDefault();
      
      const packageID = document.getElementById("packageID").value.trim();
      const customerType = document.getElementById("customerType").value;
      const origin = document.getElementById("origin").value.trim();
      const destination = document.getElementById("destination").value.trim();

      if(!packageID || !customerType || !origin || !destination) {
        alert("Please fill all fields before tracking");
        return;
      }

      localStorage.setItem("ekdTrackData", JSON.stringify({
        packageID, customerType, origin, destination
      }));

      window.location.href = "track.html";
    });
  }

  // ===== 2. TRACK.HTML PAGE LOGIC - NOW READS FROM ADMIN =====
  const trackForm = document.getElementById("ekdTrackForm");
  const trackResult = document.getElementById("trackResult");

  if(trackForm && window.location.pathname.includes("track.html")) {
    
    // Auto-fill if user came from homepage
    const savedData = localStorage.getItem("ekdTrackData");
    if(savedData) {
      const data = JSON.parse(savedData);
      document.getElementById("packageID").value = data.packageID;
      localStorage.removeItem("ekdTrackData"); 
      trackForm.dispatchEvent(new Event('submit'));
    }

    trackForm.addEventListener("submit", function(e) {
      e.preventDefault();
      const packageID = document.getElementById("packageID").value.trim().toUpperCase();

      if(!packageID) {
        showResult("Please enter your Tracking Number", "error");
        return;
      }

      showResult("Searching for package...", "loading");
      document.querySelector(".btn-track").disabled = true;

      setTimeout(() => {
        const packageData = getPackageFromAdmin(packageID); // CHANGED THIS
        
        if(packageData) {
          showTrackingTimeline(packageData);
        } else {
          showResult(`Package <b>${packageID}</b> not found. Please check your Tracking Number or contact support.`, "error");
        }
        document.querySelector(".btn-track").disabled = false;

      }, 800);
    });
  }

  // ===== 3. GET DATA FROM ADMIN LOCALSTORAGE =====
  function getPackageFromAdmin(id) {
    let packages = JSON.parse(localStorage.getItem("ekdPackages")) || {};
    return packages[id] || null; // if admin created it, show it
  }

  function showTrackingTimeline(data) { 
    let timelineHTML = `
      <div class="result-card">
        <h3>Tracking: ${data.id}</h3>
        <div class="package-info">
          <p><b>From:</b> ${data.sender || 'N/A'}</p>
          <p><b>To:</b> ${data.receiver || 'N/A'}</p>
          <p class="current-status"><b>Current Status:</b> ${data.status || 'Processing'}</p>
        </div>
        <h4>Tracking History</h4>
        <div class="timeline">
    `;
    
    if(data.history && data.history.length > 0) {
      data.history.forEach((item, index) => {
        const isLast = index === 0 ? "active" : ""; // first item is latest
        timelineHTML += `
          <div class="timeline-item ${isLast}">
            <div class="timeline-dot"></div>
            <div class="timeline-content">
              <p class="timeline-date">${item.date}</p>
              <p class="timeline-location">${item.location}</p>
              <p class="timeline-event">${item.event}</p>
            </div>
          </div>
        `;
      });
    } else {
      timelineHTML += `<p>No updates yet. Package is being processed.</p>`;
    }

    timelineHTML += `</div></div>`;
    showResult(timelineHTML, "success");
  }

  function showResult(message, type) {
    if(trackResult){
      trackResult.innerHTML = message;
      trackResult.className = `result ${type}`;
    }
  }

  // Add timeline CSS
  const style = document.createElement('style');
  style.innerHTML = `
    .result { margin-top: 30px; }
    .result.loading { background: #fff3cd; padding:15px; border-radius:8px; color:#856404; text-align:center; }
    .result.error { background: #f8d7da; padding:15px; border-radius:8px; color:#721c24; text-align:center; }
    .result-card { background: white; padding: 25px; border-radius: 12px; box-shadow: 0 4px 20px rgba(0,0,0,0.08); }
    .package-info { margin: 15px 0; padding-bottom: 15px; border-bottom: 1px solid #eee; }
    .current-status { color: #0b3d91; font-size: 18px; margin-top: 10px; }
    .timeline { position: relative; padding-left: 30px; margin-top: 20px; }
    .timeline::before { content: ''; position: absolute; left: 10px; top: 0; bottom: 0; width: 3px; background: #ddd; }
    .timeline-item { position: relative; margin-bottom: 25px; }
    .timeline-dot { position: absolute; left: -24px; top: 5px; width: 15px; height: 15px; border-radius: 50%; background: #ddd; border: 3px solid white; }
    .timeline-item.active .timeline-dot { background: #ffcc00; border-color: #0b3d91; transform: scale(1.2); }
    .timeline-date { font-size: 12px; color: #777; }
    .timeline-location { font-weight: 700; color: #0b3d91; }
    .timeline-event { margin-top: 3px; }
  `;
  document.head.appendChild(style);

});

// ========== 1. FIREBASE CONFIG ==========
const firebaseConfig = {
   apiKey: "AIzaSyCpAR2hT6FsfIBwqPyzp59oOQrteZn7RDU",
    authDomain: "ekd-logistics-chat.firebaseapp.com",
    projectId: "ekd-logistics-chat",
    storageBucket: "ekd-logistics-chat.firebasestorage.app",
    messagingSenderId: "70781518955",
    appId: "1:70781518955:web:c8271d0de5bd4d60b85d2e",
    measurementId: "G-RZRYW3CC8V"
  };
  
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();


// ========== 2. MAKE DOTS MOVE ==========
function updateProgressBar(currentStatus) {
  var steps = ["picked_up", "in_transit", "delivered"];
  var currentIndex = steps.indexOf(currentStatus);

  document.querySelectorAll('.progress-dot').forEach((dot, index) => {
    if(index <= currentIndex) {
      dot.classList.add('active'); // light up
    } else {
      dot.classList.remove('active'); // grey
    }
  });
}


// ========== 3. LOAD HISTORY ==========
function loadUpdates(id) {
  db.collection("packages").doc(id).collection("updates").orderBy("timestamp", "desc")
  .onSnapshot(function(snapshot){
    var html = "";
    snapshot.forEach(function(doc){
      var data = doc.data();
      html += `<p><b>${data.status}</b> - ${data.note} <br><small>${data.timestamp.toDate().toLocaleString()}</small></p><hr>`;
    });
    document.getElementById('history-list').innerHTML = html || "<p>No updates yet</p>";
  });
}


// ========== 4. MAIN TRACK FUNCTION ==========
function trackPackage() {
  var id = document.getElementById('packageID').value.trim();
  if(!id) return alert('Enter Tracking ID');

  document.getElementById('track-id').innerText = id;

  db.collection("packages").doc(id).get().then(function(snap){
    if(snap.exists){
      var data = snap.data();
      document.getElementById('trackResult').style.display = 'block'; // SHOW RESULT
      updateProgressBar(data.status); // MOVE DOTS
      loadUpdates(id); // LOAD HISTORY
    } else {
      alert('Package not found: ' + id);
      document.getElementById('trackResult').style.display = 'none'; // HIDE RESULT
    }
  }).catch(function(err){
    alert('Error: ' + err.message);
  });
}


// ========== 5. STOP FORM FROM REFRESHING ==========
document.getElementById('ekdTrackForm').addEventListener('submit', function(e){
  e.preventDefault(); // STOP RELOAD
  trackPackage(); // RUN TRACK
});

