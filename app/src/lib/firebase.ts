import {getApps, initializeApp} from 'firebase/app'
import {getAuth} from 'firebase/auth'
import {getFirestore} from 'firebase/firestore'

// Public web config (not a secret): access is enforced by firestore.rules.
const config = {
  apiKey: 'AIzaSyBVvU1q6ivDbA1ETe7IegBMuxjpMLc3Vms',
  authDomain: 'ski2027-b048d.firebaseapp.com',
  projectId: 'ski2027-b048d',
  storageBucket: 'ski2027-b048d.firebasestorage.app',
  messagingSenderId: '358795943072',
  appId: '1:358795943072:web:0e559d6a901adf953d3dc5',
}

const app = getApps()[0] ?? initializeApp(config)
export const db = getFirestore(app)
export const auth = getAuth(app)
