import jwt from "jsonwebtoken";
import { fetchUsersById } from "../models/user.model.js";

import initChatV2 from "./chatv2/index.js";
import
initCustomizeChatbot
    from "./customize-chatbot/index.js";


const JWT_SECRET =
    process.env.AUTH_SECRETKEY;


/*
 * ---------------------------------------------------------
 * AUTH
 * ---------------------------------------------------------
 */

function getHandshakeToken(socket) {

    const authToken =
        socket?.handshake?.auth?.token;

    if (
        typeof authToken === "string" &&
        authToken.trim()
    ) {
        return authToken.trim();
    }

    const authorization =
        socket?.handshake?.headers?.authorization;

    if (
        typeof authorization === "string" &&
        authorization.startsWith("Bearer ")
    ) {
        return authorization
            .slice(7)
            .trim();
    }

    return null;
}


function parseUserId(decodedToken) {

    const rawUserId =
        decodedToken?.data?.id ??
        decodedToken?.id;

    const userId =
        Number.parseInt(
            rawUserId,
            10
        );

    return Number.isInteger(userId)
        ? userId
        : null;
}


function attachSocketUser(socket) {

    socket.data =
        socket.data || {};

    socket.data.userId =
        null;

    socket.data.user =
        null;


    const token =
        getHandshakeToken(socket);

    if (
        !token ||
        !JWT_SECRET
    ) {
        return;
    }


    try {

        const decoded =
            jwt.verify(
                token,
                JWT_SECRET
            );


        const userId =
            parseUserId(decoded);

        console.log("userID", userId);


        if (!userId) {
            return;
        }


        // JWT already contains the authenticated user ID.
        // No database lookup required.
        socket.data.userId =
            userId;

    } catch (error) {

        console.error(
            "[Socket] Authentication failed:",
            error.message || error
        );
    }
}


/*
 * ---------------------------------------------------------
 * SOCKET INITIALIZER
 * ---------------------------------------------------------
 */

export default function initSocket(io) {

    io.on(
        "connection",
        async (socket) => {


            try {

                const socketType =
                    socket.handshake?.auth?.socketType;

                 attachSocketUser(
                    socket
                );

                if (socketType === "chat-v2") {

                    await initChatV2(socket);
                }

                if (socketType === "customize") {
                    await initCustomizeChatbot(socket);
                }
                                /*
                 * Common authentication
                 */
                


                


            } catch (error) {

                console.error(
                    "[Socket] Initialization failed:",
                    error
                );


                socket.emit(
                    "socketError",
                    {
                        message:
                            "Failed to initialize socket."
                    }
                );
            }


            /*
             * Common disconnect
             */
            socket.on(
                "disconnect",
                () => {

                    console.log(
                        "[Socket] Disconnected:",
                        socket.id
                    );

                }
            );

        }
    );
}