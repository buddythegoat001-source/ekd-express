const TABLES = [
  "shipments",
  "website_content",
  "chats",
  "quotes",
  "contacts",
  "tracking_views"
];

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const configured = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const allowedOrigin =
    configured.length === 0 ||
    configured.includes(origin) ||
    configured.includes("*")
      ? (configured.includes("*") ? "*" : origin)
      : "";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Max-Age": "86400"
  };
}

function json(request, env, value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders(request, env)
    }
  });
}

function now() {
  return new Date().toISOString();
}

function decodePart(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  return JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(padded), (character) =>
        character.charCodeAt(0)
      )
    )
  );
}

function decodeSignature(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  return Uint8Array.from(
    atob(padded),
    (character) => character.charCodeAt(0)
  );
}

async function verifyAdmin(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!token) throw new Error("Missing Firebase Authorization token");
  if (!env.FIREBASE_PROJECT_ID) {
    throw new Error("FIREBASE_PROJECT_ID is not configured");
  }

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Firebase token");

  const [headerPart, payloadPart, signaturePart] = parts;
  const header = decodePart(headerPart);
  const payload = decodePart(payloadPart);

  if (header.alg !== "RS256") throw new Error("Invalid Firebase token algorithm");
  if (payload.aud !== env.FIREBASE_PROJECT_ID) {
    throw new Error("Invalid Firebase token audience");
  }
  if (payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`) {
    throw new Error("Invalid Firebase token issuer");
  }
  if (!payload.sub) throw new Error("Invalid Firebase subject");
  if (!payload.exp || payload.exp * 1000 <= Date.now()) {
    throw new Error("Firebase token expired");
  }

  const certificatesResponse = await fetch(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  );
  if (!certificatesResponse.ok) {
    throw new Error("Could not load Firebase signing keys");
  }

  const certificates = await certificatesResponse.json();
  const keyData = certificates.keys.find((key) => key.kid === header.kid);
  if (!keyData) throw new Error("Unknown Firebase signing key");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    keyData,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeSignature(signaturePart),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`)
  );

  if (!valid) throw new Error("Invalid Firebase token signature");

  const adminEmails = (env.ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  const adminIds = (env.ADMIN_UIDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  const email = String(payload.email || "").toLowerCase();
  const isAdmin =
    payload.admin === true ||
    payload.role === "admin" ||
    (email && adminEmails.includes(email)) ||
    adminIds.includes(payload.sub);

  if (!isAdmin) throw new Error("Admin access required");

  return payload;
}

async function readJson(request) {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error("JSON request body required");
  }
  return request.json();
}

function parseRow(row) {
  return row ? JSON.parse(row.data) : null;
}

async function getShipment(env, trackingId) {
  const row = await env.DB
    .prepare("SELECT data FROM shipments WHERE tracking_id = ?")
    .bind(trackingId)
    .first();
  return parseRow(row);
}

async function verifyPin(env, trackingId, pin) {
  const shipment = await getShipment(env, trackingId);
  if (!shipment) return null;
  if (String(shipment.pin) !== String(pin)) return null;
  return shipment;
}

export default {
  async fetch(request, env) {
    if (!env.DB) {
      return json(request, env, {
        success: false,
        error: "D1 binding DB is missing"
      }, 500);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env)
      });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method;

    try {
      if (path === "/api/content" && method === "GET") {
        const row = await env.DB
          .prepare("SELECT data FROM website_content WHERE id = 'main'")
          .first();
        return json(request, env, parseRow(row) || {
          brand: "EKD Courier",
          headline: "Reliable courier support for people and businesses.",
          subheadline: "Fast pickups, real tracking, and dependable delivery.",
          phone: "",
          email: "",
          address: "",
          footerText: "",
          currency: "USD",
          services: []
        });
      }

      if (path === "/api/content" && method === "PUT") {
        await verifyAdmin(request, env);
        const content = await readJson(request);
        await env.DB
          .prepare(`
            INSERT INTO website_content (id, data, updated_at)
            VALUES ('main', ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              data = excluded.data,
              updated_at = excluded.updated_at
          `)
          .bind(JSON.stringify(content), now())
          .run();
        return json(request, env, { success: true, content });
      }

      const shipmentMatch = path.match(/^\/api\/shipments\/([^/]+)$/);

      if (shipmentMatch && method === "GET") {
        const trackingId = decodeURIComponent(shipmentMatch[1]);
        const pin = url.searchParams.get("pin") || "";
        const shipment = await verifyPin(env, trackingId, pin);
        if (!shipment) {
          return json(request, env, { error: "Invalid tracking ID or PIN" }, 404);
        }
        return json(request, env, { shipment });
      }

      if (path === "/api/admin/shipments" && method === "GET") {
        await verifyAdmin(request, env);
        const result = await env.DB
          .prepare("SELECT data FROM shipments ORDER BY updated_at DESC")
          .all();
        return json(request, env, {
          shipments: (result.results || []).map(parseRow)
        });
      }

      if (path === "/api/admin/shipments" && method === "POST") {
        await verifyAdmin(request, env);
        const shipment = await readJson(request);
        if (!shipment.trackingId || !/^\d{4}$/.test(String(shipment.pin || ""))) {
          return json(request, env, {
            error: "Tracking ID and 4-digit PIN are required"
          }, 400);
        }
        await env.DB
          .prepare(`
            INSERT INTO shipments (tracking_id, data, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(tracking_id) DO UPDATE SET
              data = excluded.data,
              updated_at = excluded.updated_at
          `)
          .bind(shipment.trackingId, JSON.stringify(shipment), now())
          .run();
        return json(request, env, { success: true, shipment });
      }

      if (shipmentMatch && method === "DELETE") {
        await verifyAdmin(request, env);
        const trackingId = decodeURIComponent(shipmentMatch[1]);
        await env.DB
          .prepare("DELETE FROM shipments WHERE tracking_id = ?")
          .bind(trackingId)
          .run();
        await env.DB
          .prepare("DELETE FROM chats WHERE tracking_id = ?")
          .bind(trackingId)
          .run();
        return json(request, env, { success: true });
      }

      if (path === "/api/tracking-view" && method === "POST") {
        const body = await readJson(request);
        const shipment = await verifyPin(env, body.trackingId, body.pin);
        if (!shipment) {
          return json(request, env, { error: "Invalid tracking ID or PIN" }, 404);
        }
        await env.DB
          .prepare(`
            INSERT INTO tracking_views (id, tracking_id, created_at)
            VALUES (?, ?, ?)
          `)
          .bind(crypto.randomUUID(), body.trackingId, now())
          .run();
        return json(request, env, { success: true });
      }

      if (path === "/api/admin/tracking-views" && method === "GET") {
        await verifyAdmin(request, env);
        const result = await env.DB
          .prepare(`
            SELECT id, tracking_id, created_at
            FROM tracking_views
            ORDER BY created_at DESC
            LIMIT 20
          `)
          .all();
        return json(request, env, { trackingViews: result.results || [] });
      }

      const chatMatch = path.match(/^\/api\/chats\/([^/]+)$/);

      if (chatMatch && (method === "GET" || method === "POST")) {
        const trackingId = decodeURIComponent(chatMatch[1]);
        let isAdmin = false;
        try {
          await verifyAdmin(request, env);
          isAdmin = true;
        } catch {
          isAdmin = false;
        }

        if (method === "GET") {
          if (!isAdmin) {
            const pin = url.searchParams.get("pin") || "";
            if (!await verifyPin(env, trackingId, pin)) {
              return json(request, env, { error: "Invalid tracking ID or PIN" }, 404);
            }
          }
          const row = await env.DB
            .prepare("SELECT data FROM chats WHERE tracking_id = ?")
            .bind(trackingId)
            .first();
          return json(request, env, {
            chat: parseRow(row) || { messages: [], presence: {}, typing: {}, read: false }
          });
        }

        const body = await readJson(request);
        if (!isAdmin) {
          const pin = body.pin || url.searchParams.get("pin") || "";
          if (!await verifyPin(env, trackingId, pin)) {
            return json(request, env, { error: "Invalid tracking ID or PIN" }, 404);
          }
        }

        const row = await env.DB
          .prepare("SELECT data FROM chats WHERE tracking_id = ?")
          .bind(trackingId)
          .first();
        const chat = parseRow(row) || {
          messages: [],
          presence: {},
          typing: {},
          read: false
        };

        if (body.presence) chat.presence = body.presence;
        if (body.typing) chat.typing = body.typing;

        if (body.message) {
          chat.messages = Array.isArray(chat.messages) ? chat.messages : [];
          chat.messages.push({
            sender: isAdmin ? "admin" : "customer",
            text: body.message.text || "",
            image: body.message.image || null,
            time: body.message.time || now(),
            read: isAdmin
          });
        }

        await env.DB
          .prepare(`
            INSERT INTO chats (tracking_id, data, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(tracking_id) DO UPDATE SET
              data = excluded.data,
              updated_at = excluded.updated_at
          `)
          .bind(trackingId, JSON.stringify(chat), now())
          .run();
        return json(request, env, { success: true, chat });
      }

      if (path === "/api/admin/chats" && method === "GET") {
        await verifyAdmin(request, env);
        const result = await env.DB
          .prepare("SELECT tracking_id, data FROM chats ORDER BY updated_at DESC")
          .all();
        return json(request, env, {
          chats: (result.results || []).map((row) => ({
            trackingId: row.tracking_id,
            ...parseRow(row)
          }))
        });
      }

      const adminChatMatch = path.match(/^\/api\/admin\/chats\/([^/]+)$/);
      if (adminChatMatch && method === "DELETE") {
        await verifyAdmin(request, env);
        const trackingId = decodeURIComponent(adminChatMatch[1]);
        await env.DB
          .prepare("DELETE FROM chats WHERE tracking_id = ?")
          .bind(trackingId)
          .run();
        return json(request, env, { success: true });
      }

      const messageMatch =
        path.match(/^\/api\/admin\/chats\/([^/]+)\/messages\/(\d+)$/);
      if (messageMatch && method === "DELETE") {
        await verifyAdmin(request, env);
        const trackingId = decodeURIComponent(messageMatch[1]);
        const messageIndex = Number(messageMatch[2]);
        const row = await env.DB
          .prepare("SELECT data FROM chats WHERE tracking_id = ?")
          .bind(trackingId)
          .first();
        if (!row) {
          return json(request, env, { error: "Chat not found" }, 404);
        }
        const chat = parseRow(row);
        chat.messages = Array.isArray(chat.messages) ? chat.messages : [];
        if (!chat.messages[messageIndex]) {
          return json(request, env, { error: "Message not found" }, 404);
        }
        chat.messages.splice(messageIndex, 1);
        await env.DB
          .prepare("UPDATE chats SET data = ?, updated_at = ? WHERE tracking_id = ?")
          .bind(JSON.stringify(chat), now(), trackingId)
          .run();
        return json(request, env, { success: true, chat });
      }

      if (path === "/api/quotes" && method === "POST") {
        const quote = await readJson(request);
        const id = String(quote.id || crypto.randomUUID());
        await env.DB
          .prepare("INSERT INTO quotes (id, data, created_at) VALUES (?, ?, ?)")
          .bind(id, JSON.stringify(quote), quote.createdAt || now())
          .run();
        return json(request, env, { success: true, quote });
      }

      if (path === "/api/admin/quotes" && method === "GET") {
        await verifyAdmin(request, env);
        const result = await env.DB
          .prepare("SELECT data FROM quotes ORDER BY created_at DESC")
          .all();
        return json(request, env, { quotes: (result.results || []).map(parseRow) });
      }

      if (path === "/api/contacts" && method === "POST") {
        const contact = await readJson(request);
        const id = String(contact.id || crypto.randomUUID());
        await env.DB
          .prepare("INSERT INTO contacts (id, data, created_at) VALUES (?, ?, ?)")
          .bind(id, JSON.stringify(contact), contact.createdAt || now())
          .run();
        return json(request, env, { success: true, contact });
      }

      if (path === "/api/admin/contacts" && method === "GET") {
        await verifyAdmin(request, env);
        const result = await env.DB
          .prepare("SELECT data FROM contacts ORDER BY created_at DESC")
          .all();
        return json(request, env, { contacts: (result.results || []).map(parseRow) });
      }

      return json(request, env, { error: "API route not found" }, 404);
    } catch (error) {
      const unauthorized =
        error.message === "Missing Firebase Authorization token" ||
        error.message === "Admin access required";
      return json(request, env, {
        success: false,
        error: error.message || "Server error"
      }, unauthorized ? 401 : 500);
    }
  }
};
