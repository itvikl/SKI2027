const ERR: Record<string, string> = {
  'auth/invalid-credential': 'אימייל או סיסמה שגויים',
  'auth/wrong-password': 'סיסמה שגויה',
  'auth/user-not-found': 'אין משתמש כזה',
  'auth/email-already-in-use': 'האימייל כבר רשום. נסה "כניסה" או "שכחתי סיסמה"',
  'auth/weak-password': 'הסיסמה חלשה, לפחות 6 תווים',
  'auth/invalid-email': 'אימייל לא תקין',
  'auth/operation-not-allowed': 'הכניסה באימייל לא מופעלת',
  'auth/too-many-requests': 'יותר מדי ניסיונות, נסה שוב עוד כמה דקות',
  'permission-denied': 'אין הרשאה',
}

export const errText = (e: unknown): string => {
  const x = e as {code?: string; message?: string}
  return (x.code && ERR[x.code]) || 'שגיאה: ' + (x.code || x.message)
}

export interface Note {
  text: string
  kind?: 'ok' | 'err'
}
