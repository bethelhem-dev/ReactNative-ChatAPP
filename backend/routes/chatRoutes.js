const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { accessChat, fetchChats, createGroupChat, renameGroup, addToGroup, removeFromGroup, addAdmin, removeAdmin } = require("../controllers/chatControllers");

const router = express.Router();

// router.pose('/', protect, acessChat);

router.post(`/`, protect, accessChat);
router.get(`/`, protect, fetchChats);
router.post(`/group`, protect, createGroupChat);
router.put(`/rename`, protect, renameGroup);
router.put(`/groupadd`, protect, addToGroup);
router.put(`/groupremove`, protect, removeFromGroup);
router.post(`/addAdmin`, protect, addAdmin);
router.put("/removeAdmin", protect, removeAdmin);



module.exports= router;
