# API

Every endpoint the app needs, with its types in [`lib/types.ts`](lib/types.ts). The frontend builds against `lib/mocks.ts` until an endpoint is ready, then switches to it. **Week** is when the endpoint gets built.

Change this file and `lib/types.ts` only when both sides agree.

## Rules for every endpoint

- **Paths** start with `/api`. Bodies are JSON.
- **Sign-in** sets an httpOnly `session` cookie. Every endpoint needs it unless marked *public*.
- **Errors** return `ApiError` (`{ "error": "..." }`) with one of these statuses:

| Status | Meaning |
|---|---|
| 400 | The body or query is invalid |
| 401 | Not signed in, or the session expired |
| 403 | Signed in with the wrong role, or the account is suspended |
| 404 | No such item, or it isn't yours |
| 409 | The action no longer fits the current state, e.g. another driver claimed the ride first |
| 429 | Too many tries; wait a few minutes (sign-in codes and passwords on AWS) |

## Auth and profile

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| POST | `/api/auth/sign-up` | public | `SignUpRequest` | `SignUpResult`, creates a student account. On AWS: `{ confirm: true, email }` and no session until the emailed code is confirmed. Locally: `Me`, signed in at once. 409 if the email is taken | 1 ✅ |
| POST | `/api/auth/sign-in` | public | `SignInRequest` | `Me`. 403 with `code: "unconfirmed"` if the email isn't confirmed yet: open the enter-your-code screen | 1 ✅ |
| POST | `/api/auth/confirm` | public | `ConfirmEmailRequest` | `204`, then sign in. 400 for a wrong or expired code | 6 ✅ |
| POST | `/api/auth/resend-code` | public | `EmailRequest` | `204` whether or not the account exists | 6 ✅ |
| POST | `/api/auth/forgot-password` | public | `EmailRequest` | `204` whether or not the account exists. Emails a 6-digit code (locally it is printed in the server log) | 6 ✅ |
| POST | `/api/auth/reset-password` | public | `ResetPasswordRequest` | `204`, then sign in with the new password. 400 for a wrong or expired code or a short password | 6 ✅ |
| POST | `/api/auth/sign-out` | anyone | — | `204` | 1 ✅ |
| GET | `/api/me` | anyone | — | `Me` | 1 ✅ |
| PATCH | `/api/me` | anyone | `UpdateMeRequest` | `Me` | 5 ✅ |
| GET | `/api/me/penalty-points` | student | — | `PenaltyPoint[]`, approved only, newest first. `requestedBy` is a call sign, "An admin" or "A deleted account", never a staff name | 5 ✅ |

## Stops and service

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| GET | `/api/health` | public | — | `{ "status": "ok" }` | 1 ✅ |
| GET | `/api/stops` | anyone | — | `Stop[]`, active stops by name | 2 ✅ |
| GET | `/api/service-status` | public | — | `ServiceStatus`, including the largest party size a request may have (at most 3) | 2 ✅ |

## Student rides

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| POST | `/api/rides` | student | `CreateRideRequest` | `Ride`. 409 if the student already has an active ride or service is closed | 2 ✅ |
| GET | `/api/rides/active` | student | — | `Ride` or `null`. Poll every 3–5 s while a ride is active | 2 ✅ |
| POST | `/api/rides/:id/cancel` | student | `CancelRideRequest` | `Ride`. 409 once the ride is in progress | 2 ✅ |
| GET | `/api/rides/:id/driver-position` | student | — | `Position` or `null`, while the ride is assigned, en route or arrived and the position is at most 30 s old | 4 ✅ |
| GET | `/api/rides/history?cursor=` | student | — | `HistoryPage`, 20 per page, newest first | 5 ✅ |
| POST | `/api/rides/:id/feedback` | student | `FeedbackRequest` | `Ride`. Completed rides only, once | 5 ✅ |

## Driver

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| GET | `/api/carts` | driver, admin | — | `Cart[]` | 3 ✅ |
| POST | `/api/driver/shift` | driver | `StartShiftRequest` | `Shift`. 409 if the cart is in use | 3 ✅ |
| DELETE | `/api/driver/shift` | driver | — | `204`. 409 while holding a ride | 3 ✅ |
| GET | `/api/driver/queue` | driver | — | `DriverQueue`. Poll every 3–5 s on shift | 3 ✅ |
| POST | `/api/driver/rides/:id/claim` | driver | — | `StaffRide`. 409 if someone else got it first | 3 ✅ |
| POST | `/api/driver/rides/:id/en-route` | driver | — | `StaffRide` | 3 ✅ |
| POST | `/api/driver/rides/:id/arrived` | driver | — | `StaffRide` | 3 ✅ |
| POST | `/api/driver/rides/:id/start` | driver | — | `StaffRide` | 3 ✅ |
| POST | `/api/driver/rides/:id/complete` | driver | — | `StaffRide` | 3 ✅ |
| POST | `/api/driver/rides/:id/no-show` | driver | — | `StaffRide`. 409 until 3 minutes after arriving, with the time left | 3 ✅ |
| POST | `/api/driver/rides/:id/release` | driver | — | `StaffRide`, back to `requested` for another driver. Drivers cannot cancel rides | 3 ✅ |
| POST | `/api/driver/position` | driver | `PositionReport` | `204`. Every 5–10 s on shift. 400 if the fix is over 30 s old or over 10 s in the future; 409 when off shift | 4 ✅ |
| POST | `/api/driver/rides/:id/penalty-point` | driver | `PenaltyPointRequest` | `PenaltyPoint`, pending until an admin decides. Rides this driver holds or drove. 409 if the ride already has a pending or approved point | 5 ✅ |

## Admin

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| PUT | `/api/admin/service` | admin | `SetServiceModeRequest` | `ServiceStatus` | 2 ✅ |
| GET | `/api/admin/board` | admin | — | `AdminBoard`. Poll every 3–5 s | 3 ✅ |
| POST | `/api/admin/rides/:id/assign` | admin | `AssignRequest` | `StaffRide`. Also reassigns | 3 ✅ |
| POST | `/api/admin/rides/:id/unassign` | admin | — | `StaffRide`, back to `requested` | 3 ✅ |
| POST | `/api/admin/rides/:id/cancel` | admin | `CancelRideRequest`, reason required | `StaffRide` | 3 ✅ |
| GET | `/api/admin/driver-positions` | admin | — | `DriverPosition[]`, drivers on shift with a known position, however old | 4 ✅ |
| GET | `/api/admin/service-rules` | admin | — | `ServiceRule[]` | 4 ✅ |
| POST | `/api/admin/service-rules` | admin | `ServiceRuleInput` | `ServiceRule` | 4 ✅ |
| PUT | `/api/admin/service-rules/:id` | admin | `ServiceRuleInput` | `ServiceRule` | 4 ✅ |
| DELETE | `/api/admin/service-rules/:id` | admin | — | `204` | 4 ✅ |
| GET | `/api/admin/users?role=&q=` | admin | — | `User[]`, by name, up to 100 | 5 ✅ |
| PATCH | `/api/admin/users/:id` | admin | `UpdateUserRequest` | `User`. 409 for your own role or suspension, a taken call sign, or someone in a live ride | 5 ✅ |
| DELETE | `/api/admin/users/:id` | admin | — | `204`. Also deletes the rides they asked for and the penalty points they got; rides they drove and points they asked for stay, without them. 409 for your own account or someone in a live ride | 6 ✅ |
| POST | `/api/admin/carts` | admin | `CartInput` | `Cart`. 409 if the number exists | 5 ✅ |
| PATCH | `/api/admin/carts/:id` | admin | `Partial<CartInput>` | `Cart`. 409 if the number exists or the cart is on shift | 5 ✅ |
| GET | `/api/admin/penalty-points?status=pending` | admin | — | `PenaltyPoint[]`, up to 100. Pending oldest first, decided newest first | 5 ✅ |
| POST | `/api/admin/penalty-points` | admin | `PenaltyPointRequest & { studentId: string }` | `PenaltyPoint`, approved at once | 5 ✅ |
| POST | `/api/admin/penalty-points/:id/approve` | admin | — | `PenaltyPoint`. 409 once decided | 5 ✅ |
| POST | `/api/admin/penalty-points/:id/reject` | admin | — | `PenaltyPoint`. 409 once decided | 5 ✅ |

## Notifications

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| GET | `/api/notifications` | anyone | — | `Notification[]`, newest 50 | 5 ✅ |
| POST | `/api/notifications/:id/read` | anyone | — | `204` | 5 ✅ |
| POST | `/api/driver/emergency` | driver | — | `201 { sentTo: number }`. Sends one `emergency` notification to every admin who isn't suspended and every other driver on shift, naming the sender, their cart (if on shift) and the nearest active stop (or `location unknown` without a fresh position). 429 if this driver sent one in the last 60 seconds | 7 ✅ |

New notification types and who gets them:

| Type | Recipients |
|---|---|
| `ride_requested` | Every driver on shift (a driver with a cart) when a student requests a ride. Also when a ride goes back to `requested` (admin unassign, or the driver gives it back), except the driver who held it |
| `emergency` | Every admin who isn't suspended and every other driver on shift, when a driver sends an emergency alert. Admins see only this type |
| `ride_returned` | The student, when their driver gives the ride back |

## Ride status

Every status change goes through one server function, so these are the only moves:

| From | To | By |
|---|---|---|
| `requested` | `assigned` | driver claims, or admin assigns |
| `assigned` | `en_route` | driver |
| `assigned`, `en_route` | `arrived` | driver |
| `arrived` | `in_progress` | driver starts the ride |
| `in_progress` | `completed` | driver |
| `arrived` | `no_show` | driver, at least 3 minutes after arriving (409 before that) |
| `assigned`, `en_route`, `arrived` | `requested` | driver gives the ride back, or admin unassigns |
| `requested`, `assigned`, `en_route`, `arrived` | `canceled` | student or admin |

`completed`, `canceled` and `no_show` are final. Any other move returns 409.

## Push alerts

Every notification is also sent as an alert to the phones and browsers where its owner turned alerts on, within about 2 seconds. Admins get alerts for driver emergencies only, so admins may also subscribe.

| Method | Path | Who | Body | Returns | Week |
|---|---|---|---|---|---|
| GET | `/api/push/key` | anyone | — | `PushKey`. `publicKey` is null when alerts aren't set up on this server (locally): hide the switch | 6 ✅ |
| POST | `/api/push/subscriptions` | student, driver, admin | `PushSubscriptionInput` | `204`. A browser another account used moves to this one | 6 ✅ |
| DELETE | `/api/push/subscriptions` | anyone | `PushUnsubscribe` | `204`. Only your own. Call it before signing out | 6 ✅ |
