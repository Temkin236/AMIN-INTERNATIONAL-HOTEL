# Payments

| Method | State | What remains |
|---|---|---|
| Chapa (cards, telebirr, banks, wallets) | Built from Chapa's public documentation, tested against a stand-in | Merchant account, keys, then one real test-mode payment and one refund |
| telebirr direct | Built from Ethio telecom's published guide. **Never run against a real account** | Merchant agreement, keys, and a full trial before guests see it |
| CBE Birr | No public merchant API was found, so the guest sends money and finance checks it | The hotel's short code, in Settings, Bank transfer |
| Bank transfer | Works. Finance approves against the statement | Account details in Settings, Bank transfer |
| International cards | Through Chapa, where Chapa enables them | Ask Chapa to enable USD and foreign cards |
| Cash, card terminal | Works at the desk | Nothing |

A method that is not set up is not shown to guests.

## Turning on Chapa

1. Create the merchant account and finish Chapa's business checks.
2. Put the **test** secret key and a webhook secret in the environment of a test copy of the site.
3. In Chapa, set the webhook to `https://YOUR-SITE/api/v1/payments/webhooks/chapa` with the same webhook secret.
4. Make a booking, pay with Chapa's test details, and check that it turns to Confirmed and appears once under Payments. Also try a declined payment.
5. Request and approve a refund, then check it in Chapa.
6. Swap in the live keys and repeat with a small real amount.

## How a payment is protected

- The amount is worked out on the server from the booking, never taken from the browser.
- A message without a valid signature gets a 401 and changes nothing.
- A valid message only makes the server ask Chapa. Amount and currency must match, otherwise finance is warned and the booking stays unconfirmed.
- If the message never comes, a scheduled job asks about waiting payments for three days.
- Money that arrives after a booking has lapsed is kept on record and finance is told to rebook or refund.
- A refund needs a request and an approval by someone with the payments permission.

## Tax

VAT (15%) and service charge (10%) are settings and must be confirmed by the hotel's accountant. **This is not a certified Ethiopian fiscal system.** Invoices and the VAT figure are working documents. They do not replace a fiscal receipt machine or a filing.
