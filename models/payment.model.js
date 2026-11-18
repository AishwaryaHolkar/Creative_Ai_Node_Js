import db from "../config/db.js";

export const insertSuccessPayment = async (payload) => {

    return db.query(`
        INSERT INTO subscription_payments
        (subscription_id, cycle_number, amount, currency, status,
         gateway_payment_id, cf_payment_id, cf_txn_id, cf_subscription_id,
         payment_method, card_network, card_type, card_country, card_bank_name, failure_reason, card_number )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          status = 'SUCCESS',
          cycle_number = VALUES(cycle_number),
          failure_reason = NULL
      `, [
        payload.subscriptionId,
        payload.currentCycle || 1,
        payload.amount,
        payload.currency,
        "SUCCESS",
        payload.gatewayPaymentId,
        payload.cfPaymentId,
        payload.cfTxnId,
        payload.cfSubscriptionId,
        payload.paymentMethod,
        payload.card?.card_network || null,
        payload.card?.card_type || null,
        payload.card?.card_country || null,
        payload.card?.card_bank_name || null,
        null,
        payload.card?.card_number
      ]);
  };