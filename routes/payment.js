import express from "express";
import controller from "../controllers/index.js";
import { authenticateUser } from "../middleware/userAuth.js";

const app = express();

// Cashfree order and verification
app.post("/create-order", authenticateUser, controller.paymentController.createCashFreeOrder);
app.get("/order-status/:orderId", authenticateUser, controller.paymentController.getOrderStatusCash);
app.post("/verifyCashFreePayment", authenticateUser, controller.paymentController.verifyCashFreePayment);
app.get("/getPaymentDetails", authenticateUser, controller.paymentController.getPaymentDetails);
app.post("/webhook", controller.paymentController.cashfreeOrderWebhook);
app.post("/topup-webhook", controller.paymentController.cashfreeTopupWebhook);
app.get("/topup-packs", authenticateUser, controller.paymentController.getTopupPacks);
app.post("/create-topup-order", authenticateUser, controller.paymentController.createTopupOrder);
app.post("/verify-topup-order", authenticateUser, controller.paymentController.verifyTopupOrder);
app.post(
  "/run-monthly-credit-grant",
  authenticateUser,
  controller.paymentController.triggerMonthlyCreditGrantScheduler,
);

// Cashfree subscriptions
app.post("/create-subscription", authenticateUser, controller.paymentController.createCashfreeSubscription);
app.post("/upgrade-subscription", authenticateUser, controller.paymentController.upgradeCashfreeSubscription);
app.post("/cancel-subscription", authenticateUser, controller.paymentController.cancelCashfreeSubscription);
app.post("/create-plan", authenticateUser, controller.paymentController.createCashfreePlan);
app.post("/subscription-webhook", controller.paymentController.cashfreeSubscriptionWebhook);
app.get("/return", controller.paymentController.getSuccessPage);
app.post("/return", controller.paymentController.getSuccessPage);

// PayPal subscriptions
app.post(
  "/paypal/create-subscription",
  authenticateUser,
  controller.paymentController.createPaypalSubscription,
);
app.post(
  "/paypal/upgrade-subscription",
  authenticateUser,
  controller.paymentController.upgradePaypalSubscription,
);
app.get(
  "/paypal/return",
  controller.paymentController.paypalReturn,
);
app.get(
  "/paypal/cancel",
  controller.paymentController.paypalCancel,
);
app.post(
  "/paypal/cancel-subscription",
  authenticateUser,
  controller.paymentController.cancelPaypalSubscription,
);
app.post(
  "/paypal/webhook",
  controller.paymentController.paypalSubscriptionWebhook,
);

// PayPal top-up payments
app.post(
  "/paypal/create-topup-order",
  authenticateUser,
  controller.paymentController.createPaypalTopupOrder,
);
app.get(
  "/paypal/topup-return",
  controller.paymentController.paypalTopupReturn,
);
app.get(
  "/paypal/topup-cancel",
  controller.paymentController.paypalTopupCancel,
);
app.post(
  "/paypal/topup-webhook",
  controller.paymentController.paypalTopupWebhook,
);

export default app;
