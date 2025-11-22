const asyncHandler = require("express-async-handler");
const Message = require("../models/messageModel");
const User = require("../models/userModel");
const Chat = require("../models/chatModel");

const sendMessage = asyncHandler(async (req, res) => {
  const { content, chatId, replyTo, image, audio } = req.body;

  if ((!content && !image && !audio) || !chatId) {
    console.log("Invalid data passed into request");
    return res.sendStatus(400);
  }

  const newMessage = {
    sender: req.user._id,
    content: content,
    image: image,
    audio: audio,
    chat: chatId,
    replyTo: replyTo || null,
  };

  try {
    let message = await Message.create(newMessage);

    message = await message.populate("sender", "name pic");
    message = await message.populate("chat");
    message = await User.populate(message, {
      path: "chat.users",
      select: "name pic email",
    });

    if (message.replyTo) {
      message = await Message.populate(message, {
        path: "replyTo",
        populate: { path: "sender", select: "name pic" },
      });
    }

    await Chat.findByIdAndUpdate(req.body.chatId, {
      latestMessage: message,
    });

    // Emit to Socket.IO for real-time updates
    if (req.io) {
      // Emit to the chat room (users join chat rooms via "join chat" event)
      req.io.to(req.body.chatId.toString()).emit("message received", message);
      
      // Also emit to individual user rooms as fallback
      const chat = await Chat.findById(req.body.chatId).populate("users", "_id name pic");
      if (chat && chat.users) {
        chat.users.forEach((user) => {
          if (user._id.toString() !== req.user._id.toString()) {
            req.io.in(user._id.toString()).emit("message received", message);
          }
        });
      }
    }

    res.json(message);
  } catch (error) {
    res.status(400);
    throw new Error(error.message);
  }
});

const allMessages = asyncHandler(async (req, res) => {
  try {
    const messages = await Message.find({ chat: req.params.chatId })
      .populate("sender", "name pic email")
      .populate({
        path: "replyTo",
        populate: { path: "sender", select: "name pic" },
      })
      .populate("chat");

    res.json(messages);
  } catch (error) {
    res.status(400);
    throw new Error(error.message);
  }
});

const editMessage = asyncHandler(async (req, res) => {
  const { messageId, newContent } = req.body;

  const message = await Message.findById(messageId);

  if (!message) {
    return res.status(404).json({ error: "Message not found" });
  }

  if (message.sender.toString() !== req.user._id.toString()) {
    return res.status(403).json({ error: "Not authorized" });
  }

  message.content = newContent;
  message.isEdited = true;
  await message.save();

  if (req.io) {
    req.io.to(message.chat.toString()).emit("messageEdited", message);
  }

  res.json(message);
});

const deleteMessage = asyncHandler(async (req, res) => {
  const { messageId } = req.body;

  const message = await Message.findById(messageId);

  if (!message) {
    return res.status(404).json({ error: "Message not found" });
  }

  if (message.sender.toString() !== req.user._id.toString()) {
    return res.status(403).json({ error: "Not authorized" });
  }

  await message.deleteOne();

  if (req.io) {
    req.io.to(message.chat.toString()).emit("messageDeleted", messageId);
  }

  res.json({ success: true });
});

const forwardMessage = asyncHandler(async (req, res) => {
  const { messageId, targetChatId } = req.body;

  const original = await Message.findById(messageId)
    .populate("sender", "name pic")
    .populate("chat")
    .populate({
      path: "replyTo",
      populate: { path: "sender", select: "name pic" },
    });

  if (!original) {
    return res.status(404).json({ error: "Message not found" });
  }

  const newMessage = {
    sender: req.user._id,
    content: original.content,
    chat: targetChatId,
    replyTo: original.replyTo ? original.replyTo._id : null,
    isForwarded: true,
    forwardedFrom: original.sender._id,
  };

  let forwarded = await Message.create(newMessage);

  forwarded = await forwarded.populate("sender", "name pic");
  forwarded = await forwarded.populate("chat");
  forwarded = await forwarded.populate("forwardedFrom", "name pic");
  if (forwarded.replyTo) {
    forwarded = await forwarded.populate({
      path: "replyTo",
      populate: { path: "sender", select: "name pic" },
    });
  }

  await Chat.findByIdAndUpdate(targetChatId, { latestMessage: forwarded });

  if (req.io) {
    req.io.to(targetChatId).emit("message received", forwarded);
  }

  res.json(forwarded);
});

module.exports = { sendMessage, allMessages, editMessage, deleteMessage, forwardMessage };