import dotenv from "dotenv";
dotenv.config();

const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID || "";
const PAYPAL_SECRET = process.env.PAYPAL_SECRET || "";
const PAYPAL_MODE = process.env.PAYPAL_MODE || "sandbox"; // 'sandbox' or 'live'
const PAYPAL_WEBHOOK_ID = process.env.PAYPAL_WEBHOOK_ID || "";

const getPayPalBaseUrl = () => {
  return PAYPAL_MODE === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
};

// Get OAuth2 Access Token
export const getAccessToken = async () => {
  if (!PAYPAL_CLIENT_ID || !PAYPAL_SECRET) {
    throw new Error("PayPal Client ID or Secret is missing in environment variables.");
  }

  const auth = Buffer.from(`${PAYPAL_CLIENT_ID}:${PAYPAL_SECRET}`).toString("base64");
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error_description || "Failed to generate PayPal access token");
  }

  return data.access_token;
};

// Fetch Subscription Details
export const getPayPalSubscription = async (subscriptionId) => {
  const token = await getAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v1/billing/subscriptions/${subscriptionId}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Failed to fetch PayPal subscription ${subscriptionId}`);
  }

  return data;
};

// Verify Webhook Signature via PayPal API
export const verifyPayPalWebhookSignature = async (headers, rawBody, webhookId = null) => {
  try {
    const targetWebhookId = webhookId || PAYPAL_WEBHOOK_ID;
    if (!targetWebhookId) {
      console.warn("PayPal Webhook ID is missing; signature validation bypassed.");
      return true;
    }

    const token = await getAccessToken();
    
    // Extract PayPal transmission headers case-insensitively
    const transmissionId = headers["paypal-transmission-id"] || headers["Paypal-Transmission-Id"];
    const transmissionTime = headers["paypal-transmission-time"] || headers["Paypal-Transmission-Time"];
    const transmissionSig = headers["paypal-transmission-sig"] || headers["Paypal-Transmission-Sig"];
    const certUrl = headers["paypal-cert-url"] || headers["Paypal-Cert-Url"];
    const authAlgo = headers["paypal-auth-algo"] || headers["Paypal-Auth-Algo"];

    if (!transmissionId || !transmissionTime || !transmissionSig || !certUrl || !authAlgo) {
      console.error("PayPal webhook verification headers missing.");
      return false;
    }

    const payload = {
      transmission_id: transmissionId,
      transmission_time: transmissionTime,
      transmission_sig: transmissionSig,
      cert_url: certUrl,
      auth_algo: authAlgo,
      webhook_id: targetWebhookId,
      webhook_event: typeof rawBody === "string" ? JSON.parse(rawBody) : rawBody,
    };

    const response = await fetch(`${getPayPalBaseUrl()}/v1/notifications/verify-webhook-signature`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    return response.ok && data.verification_status === "SUCCESS";
  } catch (error) {
    console.error("Error verifying PayPal webhook signature:", error.message || error);
    return false;
  }
};

// Create a new PayPal Subscription draft
export const createPayPalSubscription = async ({ planId, userId, returnUrl, cancelUrl }) => {
  const token = await getAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v1/billing/subscriptions`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Accept": "application/json",
      "Prefer": "return=representation"
    },
    body: JSON.stringify({
      plan_id: planId,
      custom_id: String(userId),
      application_context: {
        return_url: returnUrl,
        cancel_url: cancelUrl,
        user_action: "SUBSCRIBE_NOW",
        brand_name: "Creative AI",
        locale: "en-US",
        shipping_preference: "NO_SHIPPING"
      }
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to create PayPal subscription");
  }
  return data;
};

// Cancel an active PayPal Subscription
export const cancelPayPalSubscription = async (subscriptionId, reason = "Cancelled by user request") => {
  const token = await getAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v1/billing/subscriptions/${subscriptionId}/cancel`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      reason: reason
    })
  });

  if (response.status !== 204 && !response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.message || `Failed to cancel PayPal subscription ${subscriptionId}`);
  }
  return true;
};

// Create a new PayPal checkout order for one-time payments
export const createPayPalOrder = async ({ amount, currency, returnUrl, cancelUrl, userId, description }) => {
  const token = await getAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: String(userId),
          description: description || "Credits Top-Up Payment",
          amount: {
            currency_code: String(currency || "USD").toUpperCase(),
            value: String(Number(amount).toFixed(2))
          }
        }
      ],
      application_context: {
        return_url: returnUrl,
        cancel_url: cancelUrl,
        user_action: "PAY_NOW",
        brand_name: "Creative AI",
        shipping_preference: "NO_SHIPPING"
      }
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Failed to create PayPal checkout order");
  }
  return data;
};

// Capture a pending PayPal checkout order payment
export const capturePayPalOrder = async (orderId) => {
  const token = await getAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders/${orderId}/capture`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Content-Type": "application/json",
      "Accept": "application/json"
    }
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || `Failed to capture PayPal order ${orderId}`);
  }
  return data;
};
