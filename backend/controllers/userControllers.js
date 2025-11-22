const asyncHandler = require("express-async-handler");
const User = require("../models/userModel");
const generateToken = require("../config/generateToken");

const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password, pic, confirmpassword } = req.body;
  //console.log(req.body);

  if (!name || !email || !password || !confirmpassword) {
    res.status(400);
    throw new Error("Please Enter all the fields");
  }

  if (password.length < 6) {
    res.status(400);
    throw new Error("Password must be at least 6 characters long");
  }

  if (password !== confirmpassword) {
    res.status(400);
    throw new Error("Passwords do not match");
  }

  const userExists = await User.findOne({ email });

  if (userExists) {
    res.status(400);
    throw new Error("User already exists");
  }

  const user = await User.create({
    name,
    email,
    password,
    pic,
  });

  if (user) {
    res.status(201).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      pic: user.pic,
      token: generateToken(user._id),
    });
  } else {
    res.status(400);
    throw new Error("Failed to create the user");
  }
});

const authUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });

  if (user && (await user.matchPassword(password))) {
    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      pic: user.pic,
      token: generateToken(user._id),
    });
  } else {
    res.status(401);
    throw new Error("Invalid Email or Password");
  }
});

const allUsers = asyncHandler(async (req, res) => {
  const keyword = req.query.search
    ? {
        $or: [
          { name: { $regex: req.query.search, $options: "i" } },
          { email: { $regex: req.query.search, $options: "i" } },
        ],
      }
    : {};

  const users = await User.find(keyword).find({ _id: { $ne: req.user._id } });
  res.send(users);
});

// ================== UPDATE USERNAME ==================
const updateUsername = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name } = req.body;

  console.log("updateUsername called for id:", id, "body:", req.body);

  if (!name || !name.trim()) {
    res.status(400);
    throw new Error("Name is required");
  }

  const user = await User.findById(id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  // Optional: only allow the logged-in user to change their own name
  if (req.user && req.user._id.toString() !== id.toString()) {
    res.status(403);
    throw new Error("Not allowed to update this user");
  }

  user.name = name.trim();
  const updated = await user.save();

  // remove sensitive fields before sending
  const safeUser = updated.toObject();
  delete safeUser.password;

  res.json(safeUser);
});

// ================== UPDATE PROFILE PICTURE ==================
const updateProfilePic = asyncHandler(async (req, res) => {
  const { id } = req.params;

  if (!req.file) {
    res.status(400);
    throw new Error("No file uploaded");
  }

  const user = await User.findById(id);
  if (!user) {
    res.status(404);
    throw new Error("User not found");
  }

  // Optional: only allow the logged-in user to update their own profile pic
  if (req.user && req.user._id.toString() !== id.toString()) {
    res.status(403);
    throw new Error("Not allowed to update this user");
  }

  // Save the file path
  user.pic = `/uploads/${req.file.filename}`;
  const updated = await user.save();

  // remove sensitive fields before sending
  const safeUser = updated.toObject();
  delete safeUser.password;

  res.json(safeUser);
});



module.exports = { registerUser, authUser, allUsers, updateUsername, updateProfilePic };