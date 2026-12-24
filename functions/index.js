/* Push notifications for the ski 2027 site.
   - A new group message (trip/notice) goes to every registered device.
   - An SOS (loc/{uid} with sos turning on) goes to everyone except the sender, even on Shabbat.
   Devices register themselves in the `fcm` collection (document id = FCM token). */
const {onDocumentWritten} = require('firebase-functions/v2/firestore')
const {initializeApp} = require('firebase-admin/app')
const {getFirestore} = require('firebase-admin/firestore')
const {getMessaging} = require('firebase-admin/messaging')

initializeApp()
const REGION = 'europe-west1'

// Shabbat of the trip: candle lighting Friday 8 Jan 16:50 Paris, havdalah Saturday 9 Jan 18:00 Paris.
const SHABBAT_FROM = Date.parse('2027-01-08T15:50:00Z')
const SHABBAT_TO = Date.parse('2027-01-09T17:00:00Z')
const isShabbat = (t = Date.now()) => t >= SHABBAT_FROM && t <= SHABBAT_TO

async function send(msg, exceptUid) {
  const db = getFirestore()
  const snap = await db.collection('fcm').get()
  const docs = snap.docs.filter((d) => !exceptUid || d.data().uid !== exceptUid)
  const tokens = docs.map((d) => d.id)
  if (!tokens.length) return {sent: 0}
  let sent = 0
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500)
    const res = await getMessaging().sendEachForMulticast({
      tokens: chunk,
      notification: {title: msg.title, body: msg.body},
      data: {kind: msg.kind, url: msg.url || '/', tag: msg.tag || 'ski2027'},
      android: {priority: 'high', notification: {tag: msg.tag}},
      webpush: {headers: {Urgency: 'high'}},
    })
    sent += res.successCount
    // Remove tokens that no longer exist (app uninstalled, permission revoked).
    await Promise.all(
      res.responses.map((r, j) =>
        !r.success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error?.code || '')
          ? db.collection('fcm').doc(chunk[j]).delete().catch(() => {})
          : null,
      ),
    )
  }
  return {sent}
}

exports.onNotice = onDocumentWritten({document: 'trip/notice', region: REGION}, async (event) => {
  const after = event.data?.after?.data()
  const before = event.data?.before?.data()
  if (!after || !after.t || after.id === before?.id) return
  if (isShabbat()) return // the yellow bar on the site still shows it; no buzzing phones on Shabbat
  await send({title: 'הודעה לקבוצה', body: after.t, kind: 'notice', url: '/', tag: 'notice'})
})

exports.onSos = onDocumentWritten({document: 'loc/{uid}', region: REGION}, async (event) => {
  const after = event.data?.after?.data()
  const before = event.data?.before?.data()
  if (!after || after.sos !== true || before?.sos === true) return
  await send({title: '🆘 SOS מחבר בקבוצה', body: `${after.name || 'חבר'} שלח SOS. פתחו את המפה כדי לראות איפה הוא.`, kind: 'sos', url: '/map', tag: 'sos-' + event.params.uid}, event.params.uid)
})
