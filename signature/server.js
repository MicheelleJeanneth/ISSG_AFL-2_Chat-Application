const http = require("http");
const socketIo = require("socket.io");

const server = http.createServer();
const io = socketIo(server);

// buat database
const users = new Map();

io.on("connection", (socket) => {
  console.log(`Client ${socket.id} connected`);

  // user connect akan dikirimkan pesan ke channel init
  socket.emit("init", Array.from(users.entries()));

  socket.on("registerPublicKey", (data) => {
    const { username, publickey } = data;
    users.set(username, publickey);
    console.log(`${username} registered with public key.`);
    // server broadcast pesan new user ke semua user yang sdng terkoneksi ke server
    io.emit("newUser", { username, publickey });
  })

  socket.on("message", (data) => {
    const { username, message } = data;
    io.emit("message", { username, message });
  })

  socket.on("disconnect", () => {
    console.log(`Client ${socket.id} disconnected`);
  })
});

const port = 3000;
server.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

// lengkapi codingam, publickey harus diganti sm publickey yang digenerate dari client agar nanti jika client impersonate, gimana caranya biar ketahuan kalo impersonate