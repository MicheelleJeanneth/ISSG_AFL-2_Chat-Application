const io = require("socket.io-client");
const readline = require("readline");

// crypto untuk bisa membuat hash yang digunakan untuk mendeteksi perubahan pesan oleh server 
const crypto = require('crypto');

const socket = io("http://localhost:3000");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> ",
});

let username = "";

// buat hash SHA-256 untuk pesan
function generateHash(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

// masukkan hash ke dalam pesan sebelum dikirim
function attachHash(message) {
  const hashValue = generateHash(message);
  return `${message}||hash:${hashValue}`;
}

// misahin pesan dan hash yang diterima
function extractHash(fullMsg) {
  const regex = /^(.*?)\|\|hash:([a-fA-F0-9]{64})(.*)$/s;
  const match = fullMsg.match(regex);
  if (!match) return null;
  return {
    content: match[1],
    receivedHash: match[2],
    extraText: match[3],
  };
}

socket.on("connect", () => {
  console.log("Connected to the server");

  rl.question("Enter your username: ", (input) => {
    username = input;
    console.log(`Welcome, ${username} to the chat`);
    rl.prompt();

    rl.on("line", (message) => {
        const trimmed = message.trim();
        if (trimmed) {
          // gabungkan pesan + hash
          const messageWithHash = attachHash(trimmed); 
          socket.emit("message", { username, message: messageWithHash });
        }
        rl.prompt();
    });
  });
});

socket.on("message", (data) => {
    const { username: senderUsername, message: senderMessage } = data;

    // agar tidak menampilkan pesan sendiri karena sudah ditampilkan saat dikirim
    if (senderUsername === username) {
      return;
    }
    const parsed = extractHash(String(senderMessage));

    // jika tidak ada hash yang diteruskan oleh server
    if (!parsed) {
      console.log(`${senderUsername}: ${senderMessage}`);
    } 
    else 
    {
      const { content, receivedHash, extraText } = parsed;
      const computedHash = generateHash(content);

      const hashMatches = computedHash === receivedHash.toLowerCase();
      const messageChanged = extraText && extraText.trim().length > 0;

        if (hashMatches && !messageChanged) {
          console.log(`${senderUsername}: ${content} `);
        } else {
          console.log(` ${senderUsername}: ${content}${extraText || ""}`);
          console.log("   Message integrity check failed! ⚠️");
        }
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