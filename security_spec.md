# Security Specification (TDD) for Orders collection

## Data Invariants
1. An Order must always have a valid status (`'pending' | 'accepted' | 'completed' | 'cancelled'`).
2. An Order's `createdAt` must be set to the server request time.
3. Only an authenticated Partner is allowed to change an Order's status from `'pending'` to `'accepted'`, and their UID must match `partnerId` exactly.
4. Partners can only list `'pending'` orders or orders they have personally `'accepted'`.
5. Once an order's status is no longer `'pending'`, other partners cannot modify or accept it.

## The Dirty Dozen Payloads
Below are 12 malicious or invalid payloads targeting the `orders` collection:

1. **Unauthenticated Write**: Creating an order without active Firebase Auth. (Expected: `PERMISSION_DENIED`)
2. **Missing Vital Fields**: Creating an order with no `customerName` or field counts. (Expected: `PERMISSION_DENIED`)
3. **Invalid Status Type**: Attempting to set status to `'unknown_status'`. (Expected: `PERMISSION_DENIED`)
4. **Huge String Injection**: Forcing a 2MB description string. (Expected: `PERMISSION_DENIED`)
5. **No SQL/Poison ID Injection**: Making an ID with special illegal chars. (Expected: `PERMISSION_DENIED`)
6. **State Hijack**: Modifying someone else's order status when you are not the partner. (Expected: `PERMISSION_DENIED`)
7. **Privilege Escalation**: Assigning a job to another partner's user ID instead of your own. (Expected: `PERMISSION_DENIED`)
8. **Immutable Field Mutating**: Modifying the original `createdAt` or `price` during update. (Expected: `PERMISSION_DENIED`)
9. **Fake Client Request Time**: Forcing a customer's local clock for `createdAt` instead of `request.time`. (Expected: `PERMISSION_DENIED`)
10. **Shadow Key Injection**: Injecting an un-blueprint-schema documented property, e.g. `isAdminJob: true`. (Expected: `PERMISSION_DENIED`)
11. **Premature Completion**: Creating an order directly as `'completed'`. (Expected: `PERMISSION_DENIED`)
12. **Malicious Query List**: Non-owner attempts to read lists of exclusive jobs assigned to others. (Expected: `PERMISSION_DENIED`)
