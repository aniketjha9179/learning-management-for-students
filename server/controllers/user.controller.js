import {User} from "../models/user.model.js";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/generateToken.js";
import { deleteMediaFromCloudinary, uploadMedia } from "../utils/cloudinary.js";

export const register = async (req,res) => {
    try {
        const {name, email, password} = req.body;
        
        // Input validation
        if(!name || !email || !password){
            return res.status(400).json({
                success: false,
                message: "All fields are required."
            });
        }

        // Email format validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        // Check if user already exists
        const existingUser = await User.findOne({email: email.toLowerCase()});
        if(existingUser){
            return res.status(400).json({
                success: false,
                message: "User already exists with this email."
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 12);
        
        // Create new user
        const newUser = await User.create({
            name: name.trim(),
            email: email.toLowerCase(),
            password: hashedPassword
        });

        console.log("User registered successfully:", newUser.email);

        return res.status(201).json({
            success: true,
            message: "Account created successfully."
        });

    } catch (error) {
        console.error("Registration error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to register user"
        });
    }
}

export const login = async (req,res) => {
    try {
        const {email, password} = req.body;
        
        // Input validation
        if(!email || !password){
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        console.log("Login attempt for email:", email);

        // Find user by email (case-insensitive)
        const user = await User.findOne({email: email.toLowerCase()});
        if(!user){
            console.log("User not found with email:", email);
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        console.log("User found:", user.email);
        console.log("Stored password hash:", user.password);

        // Check password
        const isPasswordMatch = await bcrypt.compare(password, user.password);
        console.log("Password match result:", isPasswordMatch);

        if(!isPasswordMatch){
            console.log("Password mismatch for user:", email);
            return res.status(401).json({
                success: false,
                message: "Invalid email or password"
            });
        }

        // Generate token and send response
        await generateToken(res, user, `Welcome back ${user.name}`);

    } catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to login"
        });
    }
}

export const logout = async (req, res) => {
    try {
        return res.status(200)
            .cookie("token", "", {
                maxAge: 0,
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: "strict"
            })
            .json({
                success: true,
                message: "Logged out successfully."
            });
    } catch (error) {
        console.error("Logout error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to logout"
        });
    }
}

export const getUserProfile = async (req,res) => {
    try {
        const userId = req.id;
        
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access"
            });
        }

        const user = await User.findById(userId).select("-password").populate("enrolledCourses");
        if(!user){
            return res.status(404).json({
                success: false,
                message: "Profile not found"
            });
        }

        return res.status(200).json({
            success: true,
            user
        });
    } catch (error) {
        console.error("Get profile error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load user profile"
        });
    }
}

export const updateProfile = async (req,res) => {
    try {
        const userId = req.id;
        const {name} = req.body;
        const profilePhoto = req.file;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access"
            });
        }

        const user = await User.findById(userId);
        if(!user){
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        let photoUrl = user.photoUrl; // Keep existing photo URL if no new photo

        // Handle photo upload if provided
        if (profilePhoto) {
            // Delete old image if exists
            if(user.photoUrl){
                try {
                    const publicId = user.photoUrl.split("/").pop().split(".")[0];
                    await deleteMediaFromCloudinary(publicId);
                } catch (deleteError) {
                    console.warn("Failed to delete old image:", deleteError);
                }
            }

            // Upload new photo
            const cloudResponse = await uploadMedia(profilePhoto.path);
            photoUrl = cloudResponse.secure_url;
        }

        // Prepare update data
        const updatedData = {};
        if (name && name.trim()) updatedData.name = name.trim();
        if (photoUrl) updatedData.photoUrl = photoUrl;

        // Update user
        const updatedUser = await User.findByIdAndUpdate(
            userId, 
            updatedData, 
            {new: true, runValidators: true}
        ).select("-password");

        return res.status(200).json({
            success: true,
            user: updatedUser,
            message: "Profile updated successfully."
        });

    } catch (error) {
        console.error("Update profile error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update profile"
        });
    }
}