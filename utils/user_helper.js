import crypto from 'crypto';
import base64url from 'base64url';
import bcrypt from 'bcrypt';
import Msg from '../utils/message.js';
import { handleError, handleSuccess } from '../utils/responseHandler.js';
import jwt from 'jsonwebtoken';
import twilio from "twilio";

const twilioClient = twilio(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_AUTH_TOKEN
);

export const capitalizeFirstLetterOfWords = (str) => {
    return str.replace(/\b\w/g, (char) => char.toUpperCase());
};

export const randomStringAsBase64Url = (size) => {
    return base64url(crypto.randomBytes(size));
};

export const generateToken = (user) => {
    
    return jwt.sign(
        {
            data: {
                id: user.id,
            },
        },
        process.env.AUTH_SECRETKEY
    );
};

// Function to authenticate user and return token
export const authenticateUser = (res, email, password, userData) => {
    if (!userData || userData.length === 0) {
        return handleError(res, 400, Msg.accountNotFound, []);
    }
    const user = userData[0];
    if (email !== user.email) {
        return handleError(res, 400, Msg.accountNotFound, []);
    }
    const match = bcrypt.compareSync(password, user.password);
    if (!match) {
        return handleError(res, 400, Msg.invalidPassword, []);
    }
    const jwt_token = generateToken(user);
    return handleSuccess(res, 200, Msg.loginSuccess, {token:jwt_token ,users:userData});
};

export const authenticateUserBoth = (res, emailOrPhone, password, userData) => {
    if (!userData || userData.length === 0) {
        return handleError(res, 400, Msg.accountNotFound, []);
    }

    const user = userData[0];

    // Check password
    if(user.password === null){
        return handleError(res, 400, 'No password found', []);
    }
    const match = bcrypt.compareSync(password, user.password);
    console.log(match);
    if (!match) {
        return handleError(res, 400, Msg.invalidPassword, []);
    }

    // If not verified, block login
    if (user.verified === 0) {
        return handleError(res, 400, "Please verify your account before login", []);
    }

    // Generate JWT
    const jwt_token = generateToken(user);
    return handleSuccess(res, 200, Msg.loginSuccess, { token: jwt_token, user });
};

// Function to hash a password
export const hashPassword = async (password) => {
    try {
        const saltRounds = 12;
        return await bcrypt.hash(password, saltRounds);
    } catch (error) {
        console.error("Error hashing password:", error);
        throw new Error("Password hashing failed");
    }
};

// Function to compare passwords
export const comparePassword = async (password, hashedPassword) => {
    try {
        return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
        console.error("Error comparing passwords:", error);
        throw new Error("Password comparison failed");
    }
};

export const sendHtmlResponse = (res, statusCode, message) => {
    res.status(statusCode).send(`
        <div style="text-align: center; padding: 20px;">
            <h3>${message}</h3>
        </div>
    `);
};


export const handlePaymentSuccess = async (userId, amount) => {
    const payment_status = 1;
    await amountAdd(amount, payment_status, userId);
    // optionally notify user
};

export const handlePaymentCancelled = async (userId, amount) => {
    const newAmount = Number(amount);
    const userData = { user_id: userId, total_amount: newAmount, status: 0 };

    const getPayment = await getPaymentHistory(userId);
    if (getPayment.length > 0) {
        const remainingAmount = getPayment[0].amount;
        const totalAmount = Number(remainingAmount) + newAmount;
        await amountAdd(totalAmount, 0, userId);
    } else {
        await amountAddedInWallet(userData);
    }
};
export const sendOtp = async (phoneNumber, country_code, otp) => {
    const formattedPhoneNumber = (phoneNumber.toString().startsWith('+')) ? phoneNumber : `${country_code}${phoneNumber}`; 
   
    const verification = await twilioClient.messages.create({
        body: `${otp} is your OTP for Creative AI login verification. Enter this code to verify your login. Valid only for 10 minutes. Ensure its confidentiality, Please do not share. - Creative AI`,
        from: "+15802603193", // Your Twilio number
        to: formattedPhoneNumber

    });
};
