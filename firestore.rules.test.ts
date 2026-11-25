/**
 * Phase 0: Firestore Security Rules Test Suite (Dirty Dozen Verification)
 * Run against Firebase Firestore Emulator with @firebase/rules-unit-testing.
 */
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

function validProductionPayload(id: string, ownerUid: string) {
  return {
    id,
    ownerUid,
    date: '2026-11-25',
    machine: 'Cast 1',
    shift: 'Diurno 1',
    operator: 'Operador Teste',
    net_weight: 1250.5,
    notes: 'Lote normal',
    updated_at: '2026-11-25T10:00:00.000Z',
    serverUpdatedAt: serverTimestamp(),
    raw_data: { id, date: '2026-11-25', machine: 'Cast 1', netWeight: 1250.5 },
  };
}

export async function runDirtyDozenSuite() {
  testEnv = await initializeTestEnvironment({
    projectId: 'gen-lang-client-0007395511',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });

  try {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedDb = testEnv
      .authenticatedContext('user_unverified', { email: 'user@corp.com', email_verified: false })
      .firestore();
    const user1Db = testEnv
      .authenticatedContext('user_1', { email: 'u1@corp.com', email_verified: true })
      .firestore();
    const user2Db = testEnv
      .authenticatedContext('user_2', { email: 'u2@corp.com', email_verified: true })
      .firestore();

    // Seed baseline valid document for user_1
    await assertSucceeds(
      setDoc(doc(user1Db, 'production_entries', 'prod_ok_1'), validProductionPayload('prod_ok_1', 'user_1'))
    );

    // 1. Unauthenticated read & write denied
    await assertFails(getDoc(doc(unauthDb, 'production_entries', 'prod_ok_1')));
    await assertFails(
      setDoc(doc(unauthDb, 'production_entries', 'prod_unauth'), validProductionPayload('prod_unauth', 'anon'))
    );

    // 2. Unverified email spoof denied
    await assertFails(
      setDoc(
        doc(unverifiedDb, 'production_entries', 'prod_unver'),
        validProductionPayload('prod_unver', 'user_unverified')
      )
    );

    // 3. Identity spoofing on create denied
    await assertFails(
      setDoc(doc(user1Db, 'production_entries', 'prod_spoof'), validProductionPayload('prod_spoof', 'user_2'))
    );

    // 4. Owner hijack on update denied
    await assertFails(
      updateDoc(doc(user1Db, 'production_entries', 'prod_ok_1'), {
        ownerUid: 'user_2',
        serverUpdatedAt: serverTimestamp(),
      })
    );

    // 5. Shadow field injection denied
    await assertFails(
      setDoc(doc(user1Db, 'production_entries', 'prod_shadow'), {
        ...validProductionPayload('prod_shadow', 'user_1'),
        isAdminBypass: true,
      })
    );

    // 6. Path ID poisoning denied
    await assertFails(
      setDoc(
        doc(user1Db, 'production_entries', 'x'.repeat(140)),
        validProductionPayload('x'.repeat(140), 'user_1')
      )
    );

    // 7. Client timestamp forgery denied
    await assertFails(
      setDoc(doc(user1Db, 'production_entries', 'prod_ts'), {
        ...validProductionPayload('prod_ts', 'user_1'),
        serverUpdatedAt: new Date('2020-01-01T00:00:00Z'),
      })
    );

    // 8. Resource exhaustion / value poisoning denied
    await assertFails(
      setDoc(doc(user1Db, 'production_entries', 'prod_poison'), {
        ...validProductionPayload('prod_poison', 'user_1'),
        notes: 'A'.repeat(5000),
      })
    );

    // 9. Cross-tenant PII read on system_users denied
    await assertSucceeds(
      setDoc(doc(user1Db, 'system_users', 'op_1010'), {
        id: 'op_1010',
        ownerUid: 'user_1',
        name: 'Operador 1010',
        role: 'Administrador',
        updated_at: '2026-11-25T10:00:00.000Z',
        serverUpdatedAt: serverTimestamp(),
      })
    );
    await assertFails(getDoc(doc(user2Db, 'system_users', 'op_1010')));

    // 10. Blanket unfiltered list query denied, scoped owner list succeeds
    await assertFails(getDocs(collection(user2Db, 'production_entries')));
    await assertSucceeds(
      getDocs(query(collection(user1Db, 'production_entries'), where('ownerUid', '==', 'user_1')))
    );

    // 11. Privilege escalation on admins collection denied
    await assertFails(setDoc(doc(user1Db, 'admins', 'user_1'), { uid: 'user_1' }));

    // 12. Audit log tampering & terminal maintenance state bypass denied
    await assertSucceeds(
      setDoc(doc(user1Db, 'audit_trail', 'aud_1'), {
        id: 'aud_1',
        ownerUid: 'user_1',
        action: 'CREATE',
        module: 'Produção',
        timestamp: '2026-11-25T10:00:00.000Z',
        updated_at: '2026-11-25T10:00:00.000Z',
        serverUpdatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(doc(user1Db, 'audit_trail', 'aud_1')));

    await assertSucceeds(
      setDoc(doc(user1Db, 'maintenance_requests', 'maint_done_1'), {
        id: 'maint_done_1',
        ownerUid: 'user_1',
        machine: 'Cast 1',
        status: 'Concluído',
        updated_at: '2026-11-25T10:00:00.000Z',
        serverUpdatedAt: serverTimestamp(),
        raw_data: { id: 'maint_done_1', status: 'Concluído' },
      })
    );
    await assertFails(
      updateDoc(doc(user1Db, 'maintenance_requests', 'maint_done_1'), {
        status: 'Pendente',
        updated_at: '2026-11-25T10:05:00.000Z',
        serverUpdatedAt: serverTimestamp(),
      })
    );
  } finally {
    await testEnv.cleanup();
  }
}
