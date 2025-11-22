const express = require("express");
const dotenv = require("dotenv");
const connectDB = require("./config/db");
const colors = require("colors");
const cors = require("cors");
const userRoutes = require("./routes/userRoutes");
const chatRoutes = require("./routes/chatRoutes");
const messageRoutes = require("./routes/messageRoutes");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");
const uploadRoutes = require("./routes/uploadRoutes");
const Chat = require("./models/chatModel");
const Message = require("./models/messageModel");
const path = require("path");

let mediasoup = null;
try {
  mediasoup = require("mediasoup");
} catch (e) {
  console.warn("mediasoup not installed or failed to load; SFU features disabled");
}

dotenv.config();

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
});

process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION:', err);
});

connectDB();
const app = express();

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(express.json());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

const PORT = process.env.PORT || 5000;

const server = app.listen(
  PORT,
  console.log(`server started on PORT ${PORT}`.yellow.bold)
);

let mediasoupWorker;
const routers = new Map();
const transports = new Map();
const producers = new Map();
const socketTransports = new Map();
const socketProducers = new Map();

if (mediasoup) {
  (async () => {
    try {
      mediasoupWorker = await mediasoup.createWorker({
        rtcMinPort: 10000,
        rtcMaxPort: 10100,
        logLevel: 'warn',
        logTags: ['info','ice','dtls','rtp','srtp','rtcp'],
      });

      mediasoupWorker.on('died', () => {
        console.error('mediasoup worker died — exiting in 2s');
        setTimeout(() => process.exit(1), 2000);
      });

      console.log('mediasoup worker created');
    } catch (err) {
      console.warn('Failed to create mediasoup worker; SFU disabled', err.message);
      mediasoup = null;
    }
  })();
}

async function getOrCreateRouter(roomId) {
  if (!mediasoup || !mediasoupWorker) throw new Error('SFU disabled');
  if (routers.has(roomId)) return routers.get(roomId);

  const mediaCodecs = [
    { kind: "audio", mimeType: "audio/opus", clockRate: 48000, channels: 2 },
    { kind: "video", mimeType: "video/VP8", clockRate: 90000 },
  ];
  const router = await mediasoupWorker.createRouter({ mediaCodecs });
  routers.set(roomId, router);
  return router;
}

const io = require("socket.io")(server, {
  pingTimeout: 60000,
  cors: {
    origin: "*",
    methods: [ "GET", "POST" ]
  },
});

app.use((req, res, next) => {
  req.io = io;
  next();
});

app.use(`/api/user`, userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/message", messageRoutes);
app.use("/api/upload", uploadRoutes);

app.use(notFound);
app.use(errorHandler);

io.on("connection", (socket) => {
  console.log("connected to socket.io");

  socket.on(`setup`, (userData) => {
    socket.join(userData._id);
    socket.emit("connected");
    socket.emit("your-socket-id", socket.id);
  });

  socket.on("join chat", (room) => {
    socket.join(room);
    console.log("User Joined Room" + room);
  });

  socket.on("typing", (room) => socket.in(room).emit("typing"));
  socket.on("stop typing", (room) => socket.in(room).emit("stop typing"));

  socket.on("new message", async (newMessageReceived) => {
    try {
      if (newMessageReceived.isForwarded && newMessageReceived.forwardedFrom) {
        const User = require("./models/userModel");
        const forwardedUserId =
          newMessageReceived.forwardedFrom._id ||
          newMessageReceived.forwardedFrom;
        newMessageReceived.forwardedFrom = await User.findById(
          forwardedUserId
        ).select("name pic");
      }

      if (!newMessageReceived.chat || !newMessageReceived.sender) {
        console.log("Incomplete message received:", newMessageReceived);
        return;
      }

      const chatId = newMessageReceived.chat._id || newMessageReceived.chat;
      const chat = await Chat.findById(chatId).populate(
        "users",
        "_id name pic"
      );

      if (!chat) {
        console.log("Chat not found for chatId:", chatId);
        return;
      }

      if (!chat.users || !Array.isArray(chat.users)) {
        console.log(
          "chat.users not defined or not an array for chatId:",
          chatId
        );
        return;
      }

      chat.users.forEach((user) => {
        if (!user?._id || !newMessageReceived.sender?._id) return;
        if (user._id.toString() === newMessageReceived.sender._id.toString())
          return;

        socket
          .in(user._id.toString())
          .emit("message received", newMessageReceived);
      });
    } catch (err) {
      console.error("Error in new message socket handler:", err);
    }
  });

  socket.on("pin-message", async ({ chatId, messageId }) => {
    try {
      let pinned = null;

      if (messageId) {
        pinned = await Message.findById(messageId)
          .populate("sender", "name pic")
          .populate("chat");
      }

      io.to(chatId).emit("update-pinned", pinned);
    } catch (err) {
      console.error("Error pinning message:", err);
    }
  });

  socket.on("callUser", (data) => {
    io.to(data.userToCall).emit("callUser", {
      signal: data.signalData,
      from: data.from,
      name: data.name,
    });
  });

  socket.on("answerCall", (data) => {
    io.to(data.to).emit("callAccepted", data.signal);
  });

  if (mediasoup && mediasoupWorker) {
    socket.on("sfu-join-room", async ({ roomId }, callback) => {
      try {
        socket.join(roomId);
        const router = await getOrCreateRouter(roomId);
        callback({ rtpCapabilities: router.rtpCapabilities });
      } catch (err) {
        console.error("sfu-join-room error", err);
        callback({ error: err.message });
      }
    });

    socket.on("sfu-create-transport", async ({ roomId }, callback) => {
      try {
        const router = await getOrCreateRouter(roomId);

        const transport = await router.createWebRtcTransport({
          listenIps: [
            { ip: "0.0.0.0", announcedIp: process.env.ANNOUNCED_IP || null },
          ],
          enableUdp: true,
          enableTcp: true,
          preferUdp: true,
          appData: { socketId: socket.id, roomId },
        });

        transports.set(transport.id, transport);
        socketTransports.set(
          socket.id,
          (socketTransports.get(socket.id) || new Set()).add(transport.id)
        );

        const params = {
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
        };
        callback({ transportParams: params });
      } catch (err) {
        console.error("sfu-create-transport failed", err);
        callback({ error: err.message });
      }
    });

    socket.on(
      "sfu-connect-transport",
      async ({ transportId, dtlsParameters }, callback) => {
        try {
          const transport = transports.get(transportId);
          if (!transport) throw new Error("transport not found");
          await transport.connect({ dtlsParameters });
          callback({ connected: true });
        } catch (err) {
          console.error("sfu-connect-transport error", err);
          callback({ error: err.message });
        }
      }
    );

    socket.on(
      "sfu-produce",
      async ({ transportId, kind, rtpParameters, appData }, callback) => {
        try {
          const transport = transports.get(transportId);
          if (!transport) throw new Error("transport not found for produce");

          const producer = await transport.produce({
            kind,
            rtpParameters,
            appData: { ...appData, socketId: socket.id },
          });
          producers.set(producer.id, {
            producer,
            socketId: socket.id,
            roomId: appData.roomId,
          });
          socketProducers.set(
            socket.id,
            (socketProducers.get(socket.id) || new Set()).add(producer.id)
          );

          socket
            .to(appData.roomId)
            .emit("sfu-new-producer", {
              producerId: producer.id,
              socketId: socket.id,
              kind,
            });

          callback({ id: producer.id });
        } catch (err) {
          console.error("sfu-produce error", err);
          callback({ error: err.message });
        }
      }
    );

    socket.on("sfu-get-producers", ({ roomId }, callback) => {
      const list = [];
      for (const [pid, pObj] of producers.entries()) {
        if (pObj.roomId === roomId)
          list.push({
            producerId: pid,
            socketId: pObj.socketId,
            kind: pObj.producer.kind,
          });
      }
      callback({ producers: list });
    });

    socket.on(
      "sfu-consume",
      async ({ transportId, producerId, rtpCapabilities }, callback) => {
        try {
          const transport = transports.get(transportId);
          const producerRecord = producers.get(producerId);
          if (!transport || !producerRecord)
            throw new Error("transport or producer not found");

          const router = await getOrCreateRouter(producerRecord.roomId);

          if (!router.canConsume({ producerId, rtpCapabilities })) {
            return callback({ error: "Cannot consume" });
          }

          const consumer = await transport.consume({
            producerId,
            rtpCapabilities,
            paused: false,
          });

          callback({
            id: consumer.id,
            producerId,
            kind: consumer.kind,
            rtpParameters: consumer.rtpParameters,
          });
        } catch (err) {
          console.error("sfu-consume error", err);
          callback({ error: err.message });
        }
      }
    );

    socket.on("sfu-leave-room", ({ roomId }) => {
      const pset = socketProducers.get(socket.id) || new Set();
      for (const pid of pset) {
        const pObj = producers.get(pid);
        if (pObj) {
          pObj.producer.close();
          producers.delete(pid);
          socket.to(roomId).emit("sfu-producer-closed", { producerId: pid });
        }
      }
      const tset = socketTransports.get(socket.id) || new Set();
      for (const tid of tset) {
        const t = transports.get(tid);
        if (t) {
          try {
            t.close();
          } catch (e) {}
          transports.delete(tid);
        }
      }
      socket.leave(roomId);
    });
  }

  socket.on("disconnect", () => {
    socket.broadcast.emit("callEnded");
    
    if (mediasoup) {
      const pset = socketProducers.get(socket.id) || new Set();
      for (const pid of pset) {
        const pObj = producers.get(pid);
        if (pObj) {
          pObj.producer.close();
          producers.delete(pid);
          socket.to(pObj.roomId).emit("sfu-producer-closed", { producerId: pid });
        }
      }
      const tset = socketTransports.get(socket.id) || new Set();
      for (const tid of tset) {
        const t = transports.get(tid);
        if (t) {
          try {
            t.close();
          } catch (e) {}
          transports.delete(tid);
        }
      }
      socketTransports.delete(socket.id);
      socketProducers.delete(socket.id);
    }
  });
});