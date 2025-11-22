const express = require("express");
const { registerUser, authUser, allUsers, updateUsername} = require("../controllers/userControllers");
const { protect } = require("../middleware/authMiddleware");
const multer = require("multer");
const path = require("path");
const { updateProfilePic } = require("../controllers/userControllers");

const router = express.Router();

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const safeName = Date.now() + "-" + file.originalname.replace(/\s+/g, "_");
    cb(null, safeName);
  },
});

const upload = multer({ storage });


// router.route("/").post(registerUser).get(protect, allUsers);
router.post("/", registerUser);
router.get("/", protect, allUsers);

//router.post("/register", registerUser);
router.post("/login", authUser);
router.put('/:id', protect, updateUsername); // PUT /api/user/:id -> update username
router.put(
  "/:id/profile-pic",
  protect,
  upload.single("profilePic"),
  updateProfilePic
);


// router.get('/logout', logoutUser)
module.exports = router;
