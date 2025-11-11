const io = require("socket.io-client");
const readline = require("readline");

const crypto = require("crypto");

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> ",
});

// username asli
let registeredUsername = "";
// username saat ini (bisa ganti, sesuai mau nyamar atau tidak)
let username = "";
// replika database server di client
const users = new Map();

// men-generate RSA key pair untuk client
const { publicKey: publicKeyPem, privateKey: privateKeyPem } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

// fungsi untuk menandatangani pesan dengan private key
function signMessage(message) {
  const signer = crypto.createSign("SHA256");
  signer.update(message);
  signer.end();
  const signature = signer.sign(privateKeyPem);
  return signature.toString("hex");
}

// fungsi untuk memverifikasi pesan
function verifyMessage(message, signatureHex, publicKey) {
  const verifier = crypto.createVerify("SHA256");
  verifier.update(message);
  verifier.end();
  const signature = Buffer.from(signatureHex, "hex");
  return verifier.verify(publicKey, signature);
}

socket.on("connect", () => {
  console.log("Connected to the server");

  rl.question("Enter your username: ", (input) => {
    username = input;
    registeredUsername = input;
    console.log(`Welcome, ${username} to the chat`);

    // register public key dengan server
    socket.emit("registerPublicKey", { username, publickey: publicKeyPem });
    rl.prompt();
  });
});

rl.on("line", (message) => {
  const trimmed = message.trim();
  if (!trimmed) {
    rl.prompt();
    return;
  }

  const imp = trimmed.match(/^!impersonate\s+(\w+)$/);
  if (imp) {
    username = imp[1];
    console.log(`Now impersonating as ${username}`);
    rl.prompt();
    return;
  }

  if (trimmed === "!exit") {
    username = registeredUsername;
    console.log(`Now you are ${username}`);
    rl.prompt();
    return;
  }

  // message akan di sign termasuk signature di payload
  const signatureHex = signMessage(trimmed);
  // payload termasuk username, message, signature
  socket.emit("message", { username, message: trimmed, signature: signatureHex });

  // hanya print prompt-style line sesuai request
  process.stdout.write(`> ${trimmed}\n`);
  rl.prompt();
});

// object array diterima dan di loop untuk setiap element dan set masukkan ke database users client
socket.on("init", (keys) => {
  keys.forEach(([user, key]) => users.set(user, key));
  // cek berapa user yang ada
  console.log(`\nThere are currenly ${users.size} users in the chat`);
  rl.prompt();
})

socket.on("newUser", (data) => {
  const { username: newUser, publickey } = data;
  const pk = publickey || data.publicKey || data.publickey;
  users.set(newUser, pk);
  console.log(`${newUser} joined the chat`);
  rl.prompt();
})

socket.on("message", (data) => {
  const { username: senderUsername, message: senderMessage, signature } = data;

  if (senderUsername === registeredUsername) {
    return;
  }

  const pk = users.get(senderUsername);

  if (!pk) {
    console.log(`${senderUsername}: ${senderMessage}`);
    console.log("this user is fake");
    rl.prompt();
    return;
  }

  // kalau tidak ada signature, tidak akan bisa memverifikasi
  if (!signature) {
    console.log(`${senderUsername}: ${senderMessage}`);
    rl.prompt();
    return;
  }

  // verifikasi signature
  const ok = verifyMessage(senderMessage, signature, pk);

  if (ok) {
    console.log(`${senderUsername}: ${senderMessage} `);
  } else {
    // jika signature invalid maka ada kemungkinan impersonation
    console.log(`${senderUsername}: ${senderMessage}`);
    console.log("🚨 WARNING: this user is fake (signature verification failed)!");
  }

  rl.prompt();
});

socket.on("disconnect", () => {
  console.log("Disconnected from server");
  // langsung keluar saat disconnect
  rl.close();
  process.exit(0);
});

rl.on("SIGINT", () => {
    console.log("\nExiting...");
    socket.disconnect();
    rl.close();
    process.exit(0);
});