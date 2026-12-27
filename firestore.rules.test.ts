/**
 * Phase 0 Security Specification Test Suite for firestore.rules
 * Verifies all "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: string;
  title: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_TESTS: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    title: 'Reject unverified admin email spoof on lead read',
    operation: 'get',
    path: '/leads/lead_001',
    auth: {
      uid: 'spoof_uid',
      email: 'yashayocomon@gmail.com',
      email_verified: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    title: 'Reject non-owner authenticated user reading another client profile',
    operation: 'get',
    path: '/client_profiles/victim_uid_01',
    auth: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      email_verified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    title: 'Reject reading guest lead by unrelated verified user',
    operation: 'get',
    path: '/leads/lead_guest_001',
    auth: {
      uid: 'any_verified_uid',
      email: 'user@example.com',
      email_verified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    title: 'Reject shadow ghost field injection on lead creation',
    operation: 'create',
    path: '/leads/lead_shadow_001',
    auth: null,
    payload: {
      clientUid: 'guest',
      visitorSessionId: 'sess_123456',
      pathType: 'direct',
      primaryArea: 'lower-back',
      areas: ['lower-back'],
      format: 'online',
      clientName: 'Alex',
      contactValue: 'alex@example.com',
      location: 'London',
      painType: 'unspecified',
      painTrigger: 'unspecified',
      painDuration: 'unspecified',
      clientNote: 'Tight lower back',
      recommendationSummary: '',
      status: 'new',
      adminNotes: '',
      isVipGhostField: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    title: 'Reject client pre-setting status or adminNotes on creation',
    operation: 'create',
    path: '/leads/lead_tamper_status',
    auth: null,
    payload: {
      clientUid: 'guest',
      visitorSessionId: 'sess_123456',
      pathType: 'direct',
      primaryArea: 'lower-back',
      areas: ['lower-back'],
      format: 'online',
      clientName: 'Alex',
      contactValue: 'alex@example.com',
      location: '',
      painType: 'unspecified',
      painTrigger: 'unspecified',
      painDuration: 'unspecified',
      clientNote: 'Note',
      recommendationSummary: '',
      status: 'scheduled',
      adminNotes: 'Injected admin note',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    title: 'Reject poisoned areas array containing disallowed anatomical key',
    operation: 'create',
    path: '/leads/lead_bad_array',
    auth: null,
    payload: {
      clientUid: 'guest',
      visitorSessionId: 'sess_123456',
      pathType: 'direct',
      primaryArea: 'lower-back',
      areas: ['lower-back', 'malicious_script_tag'],
      format: 'online',
      clientName: 'Alex',
      contactValue: 'alex@example.com',
      location: '',
      painType: 'unspecified',
      painTrigger: 'unspecified',
      painDuration: 'unspecified',
      clientNote: '',
      recommendationSummary: '',
      status: 'new',
      adminNotes: '',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    title: 'Reject forged client-supplied createdAt timestamp on client profile',
    operation: 'create',
    path: '/client_profiles/client_uid_1',
    auth: {
      uid: 'client_uid_1',
      email: 'client@example.com',
      email_verified: true,
    },
    payload: {
      uid: 'client_uid_1',
      email: 'client@example.com',
      displayName: 'Alex',
      primaryConcern: 'lower-back',
      goalNote: 'Improve standing posture',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    title: 'Reject lead owner attempting to self-update workflow status',
    operation: 'update',
    path: '/leads/lead_owned_001',
    auth: {
      uid: 'owner_uid_1',
      email: 'owner@example.com',
      email_verified: true,
    },
    payload: {
      status: 'scheduled',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    title: 'Reject lead owner updating a terminal archived lead',
    operation: 'update',
    path: '/leads/lead_archived_001',
    auth: {
      uid: 'owner_uid_1',
      email: 'owner@example.com',
      email_verified: true,
    },
    payload: {
      clientNote: 'Trying to edit archived case',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    title: 'Reject value-poisoning oversized string on whitelisted goalNote key',
    operation: 'update',
    path: '/client_profiles/owner_uid_1',
    auth: {
      uid: 'owner_uid_1',
      email: 'owner@example.com',
      email_verified: true,
    },
    payload: {
      goalNote: 'X'.repeat(2000),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    title: 'Reject client spoofing authorRole admin on posture progress subcollection',
    operation: 'create',
    path: '/client_profiles/owner_uid_1/progress/prog_spoof_01',
    auth: {
      uid: 'owner_uid_1',
      email: 'owner@example.com',
      email_verified: true,
    },
    payload: {
      clientUid: 'owner_uid_1',
      authorRole: 'admin',
      authorName: 'Fake Eli',
      alignmentScore: 99,
      headOffsetMm: 0,
      shoulderTiltDeg: 0,
      pelvicTiltDeg: 0,
      painLevel: 0,
      phase: 'maintenance',
      summary: 'Spoofed clinical report',
      exercises: [],
      completedExercisesCount: 0,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    title: 'Reject non-admin user self-assigning admin privilege in /admins',
    operation: 'create',
    path: '/admins/attacker_uid',
    auth: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      email_verified: true,
    },
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@example.com',
      role: 'admin',
      addedByUid: 'attacker_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
