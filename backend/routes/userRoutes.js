const express = require("express");
const { registerUser, authUser, allUsers,} = require("../controllers/userControllers");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// router.route("/").post(registerUser).get(protect, allUsers);
router.post("/", registerUser);
router.get("/", protect, allUsers);

//router.post("/register", registerUser);
router.post("/login", authUser);



// router.get('/logout', logoutUser)
module.exports = router;
