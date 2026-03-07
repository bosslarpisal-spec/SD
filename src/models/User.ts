// model/User.ts // 
import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String }, // hashed, null for Google OAuth users
    provider: { type: String, default: "credentials" }, // "credentials" | "google"
    image:    { type: String, default: "" }, // profile image URL
    penaltyUntil:     { type: Date,   default: null }, // booking penalty expiry (null = no penalty)
    resetToken:       { type: String, default: null },
    resetTokenExpiry: { type: Date,   default: null },
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model("User", UserSchema);