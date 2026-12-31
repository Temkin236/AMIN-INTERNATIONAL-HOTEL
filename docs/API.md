# API

Made from the code by `npm run docs:api`. Do not edit by hand. The full field rules are in [openapi.json](openapi.json).

- Every address starts with `/api/v1`. Bodies and answers are JSON.
- Sign-in is a secure cookie set by `POST /auth/login`. There are no API keys.
- Anything that changes data must come from the hotel's own website. Only payment webhooks are exempt, and those must be signed.
- Errors look like `{ "error": "code", "message": "text for people", "fields": { "email": "why" } }`. The codes used are 400, 401, 403, 404, 405, 409 (someone got there first), 422 (a field is wrong), 429 (too many) and 500.
- Money is text with two decimals, such as `"2530.00"`. Dates are `YYYY-MM-DD` in Ethiopian time.
- An asterisk marks a required field.

84 endpoints.

## Accounts

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /auth/login` | Sign in | Anyone | email*, password* |
| `POST /auth/logout` | Sign out | Anyone | none |
| `POST /auth/register` | Create a guest account | Anyone | fullName*, email*, phone, password*, locale |
| `POST /auth/forgot` | Ask for a password reset link | Anyone | email* |
| `POST /auth/reset` | Set a new password from a reset link | Anyone | token*, password* |
| `POST /auth/password` | Change your own password | Anyone | current*, password* |
| `PATCH /account` | Update your guest profile | Signed-in guest | fullName*, phone, nationality, preferences, marketingOptIn, locale |

## Booking

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `GET /availability` | Free rooms and prices for a stay (checkIn, checkOut, adults, children, rooms, promo) | Anyone | none |
| `POST /bookings` | Reserve rooms and hold them while payment completes | Anyone | checkIn*, checkOut*, adults*, children, roomTypeId*, rooms, promo, guest*, paymentMethod*, currency, specialRequests, eta, locale, acceptTerms* |
| `POST /bookings/{ref}/pay` | Start or retry an online payment | Anyone | key, method*, currency |
| `POST /bookings/{ref}/transfer` | Tell the hotel a bank or CBE Birr transfer was sent. Finance checks it before the booking is confirmed | Anyone | key, method*, reference*, amount* |
| `POST /bookings/{ref}/requests` | Ask for a change, cancellation, early check-in, late check-out, pickup and so on | Anyone | key, kind*, details |
| `POST /bookings/{ref}/review` | Review a completed stay | Anyone | key, rating*, title, body |
| `POST /bookings/find` | Open a booking with its reference and the lead guest's email. Sends a fresh private link | Anyone | ref*, email* |

## Guests

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /inquiries` | Contact the hotel | Anyone | name*, email, phone, subject, message*, website |
| `POST /experience-requests` | Ask about a regional experience | Anyone | destinationId, experienceId, name*, email, phone, wantedOn, party, message |
| `POST /event-requests` | Ask about an event or conference | Anyone | title*, name*, email, phone, date*, attendees*, needs |
| `POST /newsletter` | Subscribe to news | Anyone | email*, locale |
| `PATCH /guests/{id}` | Update a guest record | `reservations.manage` | fullName*, email, phone, nationality, isVip*, preferences, notes |

## Payments

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /payments/webhooks/{provider}` | Signed notification from a payment provider | Anyone | none |
| `GET /payments/webhooks/chapa` | Chapa's unsigned callback. It only prompts a check with Chapa; its contents are not trusted | Anyone | none |
| `POST /payments/sandbox/{ref}` | Test page only: choose the outcome of a pretend payment | Anyone | outcome* |
| `POST /payments/{id}/check` | Ask the provider again about a waiting payment | `payments.collect` or `payments.manage` | none |
| `POST /payments/{id}/review` | Approve or decline a transfer after checking the bank statement | `payments.manage` | approve*, note |
| `POST /payments/{id}/refund` | Request a refund | `payments.collect` or `payments.manage` | amount*, reason* |
| `POST /refunds/{id}/decide` | Approve or decline a refund | `payments.manage` | approve* |
| `POST /refunds/{id}/complete` | Mark a refund as paid out | `payments.manage` | none |

## Reservations

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `GET /reservations` | Search reservations (q, status, payment, from, to, page) | `reservations.view` | none |
| `POST /reservations` | Create a walk-in, phone, corporate or group reservation | `reservations.manage` | checkIn*, checkOut*, adults*, children, roomTypeId*, rooms, roomIds, promo, source*, guestId, guest*, paymentMethod, specialRequests, eta, corporateId, groupName, confirm |
| `PATCH /reservations/{id}` | Change dates, category, guests or notes | `reservations.manage` | checkIn, checkOut, adults, children, roomTypeId, specialRequests, internalNotes, eta |
| `POST /reservations/{id}/confirm` | Approve a pending reservation without online payment | `reservations.manage` | none |
| `POST /reservations/{id}/cancel` | Cancel and release the rooms | `reservations.manage` | reason* |
| `POST /reservations/{id}/no-show` | Mark as a no-show | `reservations.manage` | none |
| `GET /reservations/{id}/free-rooms` | Rooms this booking could move to | `reservations.view` | none |
| `POST /reservation-rooms/{id}/assign` | Move to another room | `reservations.manage` or `frontdesk.use` | roomId* |
| `GET /search` | Quick search across bookings, guests and rooms (q) | `reservations.view` | none |

## Front desk

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /reservations/{id}/check-in` | Check a guest in | `frontdesk.use` | idType, idNumber, nationality, idVerified*, note, allowDirty |
| `POST /reservations/{id}/check-out` | Check a guest out and issue the invoice | `frontdesk.use` | note, allowBalance |
| `POST /reservations/{id}/payments` | Record cash, card terminal or a checked transfer | `payments.collect` | method*, amount*, currency, reference |
| `POST /reservations/{id}/charges` | Add a charge to the guest's bill | `frontdesk.use` | kind*, description*, amount* |
| `POST /charges/{id}/void` | Void a charge | `payments.manage` | reason* |
| `POST /reservations/{id}/invoice` | Issue an invoice | `frontdesk.use` or `payments.manage` | none |
| `POST /requests/{id}` | Answer a guest request | `frontdesk.use` | status*, response |

## Housekeeping

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /rooms/{id}/status` | Set a room's housekeeping status | `housekeeping.manage` | status* |
| `POST /housekeeping/tasks` | Create a cleaning task | `housekeeping.manage` | roomId*, kind*, priority, assignedTo, notes |
| `PATCH /housekeeping/tasks/{id}` | Start, finish, inspect or cancel a task | `housekeeping.work` | status*, notes |
| `POST /housekeeping/tasks/{id}/assign` | Assign a task | `housekeeping.manage` | employeeId*, priority |
| `POST /maintenance` | Report a maintenance issue, and optionally close the room | `housekeeping.work` or `maintenance.manage` or `frontdesk.use` | roomId, area, title*, description, priority, scheduledFor, closeRoomDays |
| `PATCH /maintenance/{id}` | Move a maintenance request along | `maintenance.manage` | status*, cost |

## Restaurant

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /orders` | Open an order, or add items to one | `restaurant.order` | orderId, type, tableId, reservationId, note, lines* |
| `PATCH /order-items/{id}` | Move an item through the kitchen | `restaurant.order` | status* |
| `POST /orders/{id}/pay` | Take payment for an order | `restaurant.order` | method* |
| `POST /orders/{id}/charge` | Charge an order to a guest's room | `restaurant.charge` | reservationId* |
| `POST /menu-items/{id}/recipe` | Set the ingredients one portion uses | `restaurant.manage` | lines* |

## Inventory

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /inventory/move` | Record stock in, out, waste or a count correction | `inventory.manage` | itemId*, kind*, qty*, note, expiresOn |
| `POST /purchase-orders` | Create a purchase order | `inventory.manage` | supplierId*, expectedOn, note, lines* |
| `POST /purchase-orders/{id}/receive` | Receive a delivery into stock | `inventory.manage` | none |

## Finance

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /expenses/{id}/void` | Void an expense | `finance.manage` | none |
| `POST /finance/cash-day` | Count and close the cash drawer for a day | `finance.manage` | date*, counted*, note |

## Reports

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `GET /reports/daily` | Daily operations report (date) | `reports.view` | none |
| `GET /reports/performance` | Occupancy, ADR and RevPAR for a period (from, to) | `reports.view` | none |
| `GET /exports/reservations` | Reservations as CSV (from, to) | `reports.view` | none |
| `GET /exports/ledger` | Every money movement as CSV (from, to) | `finance.view` | none |
| `GET /exports/inventory` | Stock list as CSV | `inventory.view` | none |
| `POST /insights/summary` | Written summary from verified figures | `finance.view` | none |

## Staff

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /attendance` | Clock in or out | Any staff login | employeeId |
| `POST /users` | Create a staff login with a one-time password | `users.manage` | email*, fullName*, role*, employeeId |
| `PATCH /users/{id}` | Change a login's role, disable it or reset its password | `users.manage` | role, isActive, resetPassword |
| `PATCH /roles/{key}` | Set what a role may do | `users.manage` | permissions* |

## Marketing

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `POST /media` | Upload a photo, video or PDF (multipart: file, title, origin) | `marketing.manage` or `content.manage` or `rooms.manage` | none |
| `DELETE /media/{id}` | Remove a file from the library | `marketing.manage` or `content.manage` | none |
| `POST /marketing/posts` | Draft or schedule a post | `marketing.manage` | title*, caption, platforms*, campaignId, mediaId, scheduledAt, status |
| `PATCH /marketing/posts/{id}` | Edit a post, or mark it as posted by hand | `marketing.manage` | title*, caption, platforms*, campaignId, mediaId, scheduledAt, status |
| `DELETE /marketing/posts/{id}` | Delete a post | `marketing.manage` | none |
| `POST /marketing/publish-due` | Publish anything whose time has come | `marketing.manage` | none |

## Settings

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `PATCH /settings/{key}` | Change a group of hotel settings | `settings.manage` | none |
| `PATCH /templates` | Edit a guest message | `settings.manage` | key*, channel*, locale*, subject, body*, isReviewed |
| `POST /jobs/{name}` | Run a scheduled job now | `settings.manage` | none |

## Notifications

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `GET /notifications` | Your notifications | Any staff login | none |
| `POST /notifications/read` | Mark all as read | Any staff login | none |

## Managed lists

| Endpoint | What it does | Who | Fields |
|---|---|---|---|
| `GET /manage/{resource}` | List records. Resources: room-types, rooms, room-amenities, seasonal-rates, corporate-accounts, employees, departments, shifts, leave-requests, performance-reviews, menu-categories, menu-items, restaurant-tables, suppliers, inventory-items, expenses, other-income, fx-rates, coupons, promotions, campaigns, post-templates, social-accounts, destinations, tour-operators, experiences, inquiries, experience-requests, event-spaces, event-bookings, reviews, lost-and-found | Any staff login | none |
| `POST /manage/{resource}` | Add a record | Any staff login | none |
| `PATCH /manage/{resource}/{rowId}` | Edit a record | Any staff login | none |
| `DELETE /manage/{resource}/{rowId}` | Delete a record that nothing else depends on | Any staff login | none |
