// ============================================================================
//  STEP 1 OF DEPLOYMENT: paste your Firebase web-app config here.
//  Firebase Console → Project settings → General → Your apps → Web app → Config
//  While apiKey is empty the portal runs in DEMO MODE (data stays in the browser).
// ============================================================================
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA4wfKEFH-fXm5BeSYWn8EXKy4G9X18CaM',
  authDomain: 'qii-breakeven-analysis.firebaseapp.com',
  projectId: 'qii-breakeven-analysis',
  storageBucket: 'qii-breakeven-analysis.firebasestorage.app',
  messagingSenderId: '878627569872',
  appId: '1:878627569872:web:f659025f2ccf2a64d75ed5',
  measurementId: 'G-LYEQLWQ0MR',
};

// The first login with this e-mail is automatically made SUPERADMIN.
// It must match the e-mail written in firestore.rules (isBootstrap()).
export const SUPERADMIN_EMAIL = 'russell.garcia@tobys.com';

export const APP_NAME = 'QII Breakeven & P&L Portal';
