//chatname
// isgroupchat
// users
//latestmessage
//groupadmin
const mongoose = require ("mongoose");

const ChatModel = mongoose.Schema(
  {
    chatName: { type: String, trim: true },
    isGroupChat: { type: Boolean, default: false },
    users: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    latestMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
    },

    pinnedMessage: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Message",
      default: null,
    }, // 🔹 only one pinned message

    groupAdmin: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Owner
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }], // additional admins,
  },
  {
    timestamps: true,
  }
);

const Chat = mongoose.model("Chat", ChatModel);

module.exports = Chat;