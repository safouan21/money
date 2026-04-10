import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Helper to check if config is valid
const isValidConfig = firebaseConfig && firebaseConfig.projectId && firebaseConfig.projectId !== 'TODO_PROJECT_ID';

let app;
if (isValidConfig) {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
}

export const db = app ? getFirestore(app, firebaseConfig.firestoreDatabaseId) : null;
export const auth = app ? getAuth(app) : null;
export const isFirebaseEnabled = !!app;
