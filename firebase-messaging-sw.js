importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAGn-PetntoSVEW8XptM6JvXYQFssDM_YY",
  authDomain: "foreldrechatten.firebaseapp.com",
  databaseURL: "https://foreldrechatten-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "foreldrechatten",
  messagingSenderId: "49389244443",
  appId: "1:49389244443:web:451b30e1aecd3aa2b6a8be"
});

// Varsler med notification-felt vises automatisk av nettleseren
firebase.messaging();
