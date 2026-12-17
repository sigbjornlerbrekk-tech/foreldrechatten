const { onValueCreated } = require("firebase-functions/v2/database");
const admin = require("firebase-admin");

admin.initializeApp();

const REGION = "europe-west1";
const INSTANCE = "foreldrechatten-default-rtdb";
const ADMIN_EMAIL = "sigbjorn.lerbrekk@lyse.net";
const SITE = "https://sigbjornlerbrekk-tech.github.io/foreldrechatten/";

async function push(uids, title, body, tag) {
  const tokenMap = {};
  for (const uid of uids) {
    const snap = await admin.database().ref(`tokens/${uid}`).get();
    for (const t of Object.keys(snap.val() || {})) tokenMap[t] = uid;
  }
  const tokens = Object.keys(tokenMap);
  if (!tokens.length) return;
  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    data: { tag },
    webpush: {
      fcmOptions: { link: SITE },
      notification: { icon: SITE + "icon-192.png", tag },
    },
  });
  const dead = [];
  res.responses.forEach((r, i) => {
    const c = r.error && r.error.code;
    if (c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token" || c === "messaging/invalid-argument") dead.push(tokens[i]);
  });
  await Promise.all(dead.map(t => admin.database().ref(`tokens/${tokenMap[t]}/${t}`).remove()));
}

exports.onChatMessage = onValueCreated({ ref: "/chat/{id}", region: REGION, instance: INSTANCE }, async event => {
  const m = event.data.val();
  if (!m) return;
  const members = (await admin.database().ref("members").get()).val() || {};
  const uids = Object.keys(members).filter(u => members[u].status === "approved" && u !== m.uid);
  await push(uids, "Foreldrechatten", `${m.name}: ${String(m.text).slice(0, 140)}`, "chat");
});

exports.onNewMember = onValueCreated({ ref: "/members/{uid}", region: REGION, instance: INSTANCE }, async event => {
  const m = event.data.val();
  if (!m || m.status !== "pending") return;
  const members = (await admin.database().ref("members").get()).val() || {};
  const admins = Object.keys(members).filter(u => String(members[u].email).toLowerCase() === ADMIN_EMAIL);
  await push(admins, "Ny forespørsel", `${m.name} (${m.email}) ber om tilgang`, "member");
});
