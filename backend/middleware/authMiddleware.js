const jwt = require("jsonwebtoken");
const User = require("../models/userModel.js");
const asyncHandler = require("express-async-handler");

const protect = asyncHandler(async (req, res, next) => {
    let token;

    // 1. Check if the request has an Authorization header with "Bearer"
    if (
        req.headers.authorization && 
        req.headers.authorization.startsWith("Bearer")
    ) {
        try {
            // 2. Extract the token from the header
            token = req.headers.authorization.split(" ")[1];

            // 3. Verify token using the secret key
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // 4. Attach the logged-in user's data (except password) to req.user
            /*
            Fetch the user from the database
            - Finds the user by ID in MongoDB.
            - Attaches the user data (without password) to req.user.
             */
            req.user = await User.findById(decoded.id).select("-password");

            // 5. Continue to the next middleware/route handler
            next();

        } catch (error) {
            // If token is invalid or verification fails
            res.status(401);
            throw new Error("Not authorized, token failed");
        }
    }

    // 6. If no token at all
    if (!token) {
        res.status(401);
        throw new Error("Not authorized, no token");
    }
});


module.exports = { protect };