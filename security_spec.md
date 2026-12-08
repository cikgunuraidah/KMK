# KMK Battle Arena Security Specification

## 1. Data Invariants
1. **Teacher Profile Isolation**: `/teachers/{teacherId}` contains PII (`email`) and may only be read or written by the verified Firebase user whose `request.auth.uid == teacherId` and `request.auth.token.email_verified == true`.
2. **Answer Key Protection**: `/questions/{questionId}` stores `correctAnswer`, `answerScheme`, and `explanation`. Only the owning teacher (`ownerUid == request.auth.uid`) may read, list, create, update, or delete their questions. Students never query Firestore directly for questions; live sanitized questions are served by the Express battle server.
3. **Match & Analytics Ownership**: `/matches/{matchId}` belongs strictly to `teacherUid == request.auth.uid`. Once a match reaches terminal state `status == 'finished'`, status and analytics fields cannot be mutated except deletion by the owning teacher.
4. **Master Gate on Subcollections**: `/matches/{matchId}/reflections/{reflectionId}` requires `exists()` and `get()` on `/matches/{matchId}` confirming `teacherUid == request.auth.uid`.
5. **Temporal Integrity & Immutable Identity**: `createdAt` must equal `request.time` on creation and never change on update; `updatedAt` must equal `request.time` on both create and update; `ownerUid` / `teacherUid` / `uid` are immutable.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/questions/{id}` -> PERMISSION_DENIED
2. Unauthenticated list on `/matches` -> PERMISSION_DENIED
3. Teacher A reading Teacher B's `/teachers/{teacherB}` PII -> PERMISSION_DENIED
4. Teacher A reading Teacher B's `/questions/{qB}` -> PERMISSION_DENIED
5. Spoofed `ownerUid` on question creation -> PERMISSION_DENIED
6. Shadow field `isAdmin: true` injected into `/teachers/{uid}` -> PERMISSION_DENIED
7. Unverified email (`email_verified: false`) writing `/questions/{id}` -> PERMISSION_DENIED
8. Oversized ID (>128 chars or invalid regex) on `/questions/{badId}` -> PERMISSION_DENIED
9. Spoofed client timestamp (`createdAt != request.time`) -> PERMISSION_DENIED
10. Mutating `ownerUid` or `createdAt` during question update -> PERMISSION_DENIED
11. Mutating a finished match (`status == 'finished'`) back to `'active'` -> PERMISSION_DENIED
12. Creating reflection under another teacher's match -> PERMISSION_DENIED
